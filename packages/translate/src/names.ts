/** Name mangling: TS identifiers → collision-free Lean identifiers.
 *
 * Escaping policy: identifiers that collide with Lean keywords or contain
 * non-identifier characters are wrapped in guillemets (`«name»`). This is
 * reversible (strip `«` and `»`) and doesn't introduce phantom names
 * (unlike a `_` suffix, which can itself collide).
 *
 * Type/value namespace policy (ADR-EL-013): TSIR keeps `t:` and `v:` ids
 * apart. In Lean, a type keeps the plain name `Foo`; a value with the same
 * TS name is emitted as `Foo.value` inside the type's namespace. */

import { LEAN_IDENT_TOKENS } from "./lean-tokens.ts"

/* Lean's identifier alphabet, as its tokenizer reads it (Lean `isIdFirst`,
 * `isIdRest`, `isLetterLike`, `isSubScriptAlnum`, Init/Meta): ASCII letters
 * and `_` start a name; digits, `'`, `!`, `?` and the subscripts may
 * follow; the letter-like ranges are Greek (without `λ`, `Π`, `Σ`), Coptic,
 * Greek extended, letterlike symbols and mathematical alphanumerics. Any other
 * letter a TypeScript name may hold (Cyrillic, fullwidth, CJK…) is not one. */
const isLetterLike = (u: number): boolean =>
  (0x3b1 <= u && u <= 0x3c9 && u !== 0x3bb) || (0x391 <= u && u <= 0x3a9 && u !== 0x3a0 && u !== 0x3a3) ||
  (0x3ca <= u && u <= 0x3fb) || (0x1f00 <= u && u <= 0x1ffe) || (0x2100 <= u && u <= 0x214f) || (0x1d49c <= u && u <= 0x1d59f)
const isSubScriptAlnum = (u: number): boolean => (0x2080 <= u && u <= 0x2089) || (0x2090 <= u && u <= 0x209c) || (0x1d62 <= u && u <= 0x1d6a)
const isAsciiLetter = (u: number): boolean => (0x41 <= u && u <= 0x5a) || (0x61 <= u && u <= 0x7a)
const isIdFirst = (u: number): boolean => isAsciiLetter(u) || u === 0x5f || isLetterLike(u)
const isIdRest = (u: number): boolean => isIdFirst(u) || (0x30 <= u && u <= 0x39) || u === 0x27 || u === 0x21 || u === 0x3f || isSubScriptAlnum(u)

/** Whether Lean (with the corpus header, `open TsLean`) reads `name` as one
 * plain identifier naming itself: every character is in Lean's identifier
 * alphabet, it is not `_` (the hole), and it is not a token of the pinned
 * toolchain (`LEAN_IDENT_TOKENS`, generated from its token table: a token
 * at least as long as the identifier wins, T-P2-46), nor a word its parsers
 * read as syntax where a name is written (`let rec`; the same table, T-P6-276). */
export function isPlainLeanIdent(name: string): boolean {
  if (name === "_" || LEAN_IDENT_TOKENS.has(name)) return false
  const cps = Array.from(name, (c) => c.codePointAt(0) ?? 0)
  if (cps.length === 0 || !isIdFirst(cps[0]!)) return false
  // A lone surrogate is its own "code point" in 0xD800–0xDFFF: not in the alphabet.
  return cps.every(isIdRest)
}

/** The characters a guillemet-quoted name cannot carry as themselves: the
 * quotes, a lone surrogate (a file cannot hold it; UTF-8 would write
 * U+FFFD, merging distinct names), C0 controls and DEL, and the escape's
 * own opener. Each is written `⟪XXXX⟫` (its UTF-16 unit in hex). Because
 * `⟪` itself is escaped, the spelling is injective: two distinct names
 * never spell the same Lean name. */
function quotedBody(name: string): string {
  let out = ""
  for (let i = 0; i < name.length; i++) {
    const u = name.charCodeAt(i)
    const high = u >= 0xd800 && u <= 0xdbff
    const low = (v: number): boolean => v >= 0xdc00 && v <= 0xdfff
    if (high && i + 1 < name.length && low(name.charCodeAt(i + 1))) {
      out += name.slice(i, i + 2)
      i++
    } else if (high || low(u) || u < 0x20 || u === 0x7f || u === 0xab || u === 0xbb || u === 0x27ea) {
      out += `⟪${u.toString(16).toUpperCase().padStart(4, "0")}⟫`
    } else {
      out += name[i]!
    }
  }
  return out
}

/** Whether a name needs guillemet escaping to be a valid Lean identifier. */
export function needsEscaping(name: string): boolean {
  return !isPlainLeanIdent(name)
}

/** THE spelling of a source name in Lean (T-P2-46): the name itself when
 * Lean reads it as one plain identifier, otherwise `«…»` around it (with
 * the characters a quoted name cannot carry spelled `⟪XXXX⟫`). Every
 * emitted source name — locals, parameters, module functions and constants,
 * types, fields (by {@link projName}), constructors — goes through here or
 * through `print.ts`, which calls it. */
export function mangleIdent(name: string): string {
  return isPlainLeanIdent(name) ? name : `«${quotedBody(name)}»`
}

/** The one-component names Lean 4.34 declares under every inductive or structure `U` besides its constructors and
 * projections (measured by listing the environment, T-P2-93 and T-P6-254): the recursors and no-confusion principles of any
 * of them; `ctorElim` for one of several constructors; `below`/`brecOn` for a recursive one; `rec_<n>`, `below_<n>`,
 * `brecOn_<n>` per nested occurrence (`List U`, `Option U`); `_sizeOf_<n>`, `_sizeOf_<n>_eq` and `_sizeOf_inst` for its
 * `SizeOf` instance. A constructor or a field spelling one of them is `already declared` (or a kernel type mismatch for
 * `ctorIdx`), so a tag that spells one names its constructor apart (`unions.ts#unionSpelling`), and so does a field
 * ({@link projName}). Two-component names (`U.c.inj`, `U.c.elim`, `U.brecOn.go`) sit under a constructor or one of these,
 * never beside it. */
const LEAN_DERIVED = new Set(["rec", "recOn", "casesOn", "noConfusion", "noConfusionType", "ctorIdx", "ctorElim", "ctorElimType", "below", "brecOn", "_sizeOf_inst"])
const LEAN_DERIVED_NUMBERED = /^(?:(?:rec|below|brecOn)_[1-9][0-9]*|_sizeOf_[1-9][0-9]*(?:_eq)?)$/
/** Whether Lean declares `U.<name>` for an inductive or a structure `U` on its own (see {@link LEAN_DERIVED}). */
export const isLeanDerivedName = (name: string): boolean => LEAN_DERIVED.has(name) || LEAN_DERIVED_NUMBERED.test(name)

/** Whether a field of a structure cannot have the name `name`: Lean declares it with the structure, its constructor `mk`
 * included, or it is `_root_`, which would capture the prefix of every global name in the types of the fields after it
 * (T-P6-242). */
const isTakenInStructure = (name: string): boolean => isLeanDerivedName(name) || name === "mk" || name === "_root_"

/** THE spelling of a field of a record (T-P6-254), wherever one is written: its declaration, a projection, a structure
 * value or update, a codec, an oracle entry. It depends on the name alone, because a place that reads a field knows its
 * name and not always its record. A name a structure cannot give a field gets a trailing `'`, and so does such a name that
 * ends in `'` already (`rec` is `rec'`, and a field `"rec'"` is `rec''`): two fields never get one spelling. */
export function projName(name: string): string {
  return mangleIdent(isTakenInStructure(name.replace(/'+$/, "")) ? `${name}'` : name)
}

/** Type namespace: a type `Foo` keeps the plain name `Foo`.
 * A value `Foo` (same TS name) is emitted as `Foo.value` inside the
 * type's namespace (recorded in the source map, T-P2-01). */
export function typeNs(base: string): string {
  return mangleIdent(base)
}

/** Value namespace for a named type's companion value: `Foo.value`. */
export function valueNs(base: string): string {
  return `${mangleIdent(base)}.value`
}

/** Collision detection after mangling: two distinct TS ids mangling to the
 * same Lean name produce a TSL-E5xx refusal (never silent renaming). */
export class ManglingCollision extends Error {
  readonly name1: string
  readonly name2: string
  readonly mangled: string

  constructor(name1: string, name2: string, mangled: string) {
    super(`name collision: "${name1}" and "${name2}" both mangle to "${mangled}"`)
    this.name = "ManglingCollision"
    this.name1 = name1
    this.name2 = name2
    this.mangled = mangled
  }
}

/** Detect a mangled-name collision between two distinct TS identifiers. */
export function checkCollision(a: string, b: string, mangled: string): void {
  if (a !== b && mangleIdent(a) === mangleIdent(b)) {
    throw new ManglingCollision(a, b, mangled)
  }
}
