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

const LEAN_KEYWORDS = new Set([
  "theorem", "example", "inductive", "structure", "class", "instance",
  "axiom", "constant", "partial", "unsafe", "private", "protected",
  "def", "abbrev", "variable", "universe", "universe_variables",
  "import", "open", "export", "module", "end", "section", "namespace",
  "prelude", "init", "main", "class_inductive",
  "fun", "let", "in", "have", "show", "assume", "suffices", "from",
  "match", "with", "if", "then", "else", "do", "return", "mutual",
  "where", "rec", "deriving", "pattern", "set_option", "macro_rules",
  "syntax", "elab", "macro", "infix", "infixl", "infixr", "prefix",
  "postfix", "notation", "mixfix", "attribute", "instance", "generalizing",
  "begin", "end", "by", "at", "forall", "exists", "funext", "calc",
  "obtain", "rcases", "refine", "exact", "apply", "intro", "intros",
  "constructor", "cases", "rcases", "split", "simp", "omega", "decide",
])

/** Whether a name needs guillemet escaping to be a valid Lean identifier. */
export function needsEscaping(name: string): boolean {
  if (LEAN_KEYWORDS.has(name)) return true
  // Lean identifiers allow letters (incl. unicode subscripts/Greek),
  // digits (not leading), `_`, and `'`.
  return !/^[a-zA-Z_\u0080-\uFFFF][a-zA-Z0-9_'\u0080-\uFFFF]*$/.test(name)
}

/** Mangle a TS identifier into a valid Lean identifier.
 * Uses `«name»` guillemets when the name is a Lean keyword or contains
 * characters outside Lean's identifier alphabet. */
export function mangleIdent(name: string): string {
  if (needsEscaping(name)) return `«${name}»`
  return name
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
