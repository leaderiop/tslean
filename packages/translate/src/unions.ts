import type { TsirTag, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { variantName } from "@ts-lean/tsir"
import type { LeanNames } from "./lean-names.ts"
import { mangleIdent } from "./names.ts"
import { docCommentText, jsStringTerm } from "./print.ts"
import type { TypeDecls } from "./types.ts"

/* Discriminated unions as Lean inductives (T-P0-29).
 *
 * A TSIR `union` declaration is a genuine sum: one constructor per variant,
 * carrying the variant's record (which does NOT contain the tag field; the
 * tag is the constructor). Before T-P0-29 a union was `abbrev … := TslValue`,
 * uninterpreted, and no function over a union was ever extracted. A union is
 * NOMINAL in Lean (never a shared `Shape_*`): `Union_X` is a new inductive
 * type, and a record that mentions it stays a per-module structure.
 *
 * Three helpers are emitted next to each inductive so that expression
 * emission never pattern-matches inline:
 *
 *   `Union_X.tsTag  : Union_X → JsString`            the tag (`x._tag`); `Bool` for a
 *                                                    boolean discriminant (`success`, T-P6-14)
 *   `Union_X.tsAs_V : Union_X → Option Record_V`     the narrowing to variant `V`
 *
 * and the constructor `Union_X.V (v : Record_V)` builds a value. A variant's
 * constructor is named by its tag (`variantName`: `true`/`false` for a boolean
 * tag). A tag that spells a name Lean declares with the inductive, and a helper
 * that a constructor spells, are spelled apart (`unionSpelling`, T-P2-93). */

type UnionDecl = Extract<TsirTypeDecl, { readonly k: "union" }>

export function unionOf(type: TsirType, decls: TypeDecls | undefined): UnionDecl | undefined {
  if (type.k !== "ref") return undefined
  const decl = decls?.get(type.decl)
  return decl?.k === "union" ? decl : undefined
}

/** The union and variant a record type is the variant record of. */
export function variantOf(
  type: TsirType,
  decls: TypeDecls | undefined,
): { readonly union: UnionDecl; readonly tag: TsirTag } | undefined {
  if (type.k !== "ref" || decls === undefined) return undefined
  for (const decl of decls.values()) {
    if (decl.k !== "union") continue
    const variant = decl.variants.find((v) => v.record === type.decl)
    if (variant !== undefined) return { union: decl, tag: variant.tag }
  }
  return undefined
}

/** The name the union's `inductive` DECLARES (inside its module's namespace). */
const unionName = (names: LeanNames, union: UnionDecl): string => names.site(union.id, "union")
/** A REFERENCE to the union: qualified by its module (`LeanNames.ref`, T-P2-55). */
const unionRef = (names: LeanNames, union: UnionDecl): string => names.ref(union.id, "union")

const tsTagSuffix = "tsTag"

/** The one-component names Lean 4.34 declares under every inductive `U` besides its constructors (measured over a
 * plain, a recursive and a nested-recursive `inductive` by listing the environment, T-P2-93): the recursors and
 * no-confusion principles of any inductive; `below`/`brecOn` for a recursive one; `rec_<n>`, `below_<n>`, `brecOn_<n>`
 * per nested occurrence (`List U`, `Option U`); `_sizeOf_<n>`, `_sizeOf_<n>_eq` and `_sizeOf_inst` for its `SizeOf`
 * instance. A constructor spelling one of them is `already declared` (or a kernel type mismatch for `ctorIdx`), so a
 * tag that spells one names its constructor apart ({@link unionSpelling}). Two-component names (`U.c.inj`, `U.c.elim`,
 * `U.brecOn.go`) sit under a constructor or one of these, never beside a constructor. */
const LEAN_DERIVED = new Set(["rec", "recOn", "casesOn", "noConfusion", "noConfusionType", "ctorIdx", "ctorElim", "ctorElimType", "below", "brecOn", "_sizeOf_inst"])
const LEAN_DERIVED_NUMBERED = /^(?:(?:rec|below|brecOn)_[1-9][0-9]*|_sizeOf_[1-9][0-9]*(?:_eq)?)$/
/** Whether Lean declares `U.<name>` for an inductive `U` on its own (see {@link LEAN_DERIVED}). */
export const isLeanDerivedName = (name: string): boolean => LEAN_DERIVED.has(name) || LEAN_DERIVED_NUMBERED.test(name)

/** How one union spells the declarations under its name, unmangled: each variant's constructor, the tag function and
 * each variant's narrowing. */
interface UnionSpelling {
  readonly ctors: ReadonlyMap<TsirTag, string>
  readonly tagFn: string
  readonly asFns: ReadonlyMap<TsirTag, string>
}

const spellings = new WeakMap<UnionDecl, UnionSpelling>()

/** The declarations under a union's name, pairwise distinct (T-P2-93). A constructor is its tag, unless the tag spells
 * a name Lean declares with the inductive ({@link isLeanDerivedName}); the tag function is `tsTag` and the narrowing to
 * `V` is `tsAs_V`, unless a constructor spells it. A name spelled apart takes the first of `n'`, `n''`, … that no tag,
 * no constructor and no other helper spells (nor Lean, for a constructor). A union none of whose tags spells such a
 * name keeps the text it had, since its tags are distinct and `tsTag` is no `tsAs_V`. */
function unionSpelling(union: UnionDecl): UnionSpelling {
  const known = spellings.get(union)
  if (known !== undefined) return known
  const tags = union.variants.map((v) => variantName(v.tag))
  const taken = new Set(tags)
  const fresh = (base: string, avoid: (name: string) => boolean): string => {
    let name = `${base}'`
    while (taken.has(name) || avoid(name)) name += "'"
    taken.add(name)
    return name
  }
  const ctorList = tags.map((tag) => (isLeanDerivedName(tag) ? fresh(tag, isLeanDerivedName) : tag))
  const ctorSet = new Set(ctorList)
  const natural = [tsTagSuffix, ...tags.map((tag) => `tsAs_${tag}`)]
  for (const name of natural) taken.add(name)
  const helper = (name: string): string => (ctorSet.has(name) ? fresh(name, () => false) : name)
  const spelling: UnionSpelling = {
    ctors: new Map(union.variants.map((v, i) => [v.tag, ctorList[i]!])),
    tagFn: helper(tsTagSuffix),
    asFns: new Map(union.variants.map((v, i) => [v.tag, helper(natural[i + 1]!)])),
  }
  spellings.set(union, spelling)
  return spelling
}

const tagFnIdent = (union: UnionDecl): string => mangleIdent(unionSpelling(union).tagFn)
const spelled = (names: ReadonlyMap<TsirTag, string>, union: UnionDecl, tag: TsirTag): string => {
  const name = names.get(tag)
  if (name === undefined) throw new Error(`ts-lean internal error: ${String(tag)} is not a tag of the union ${union.name}`)
  return mangleIdent(name)
}
const asSuffix = (union: UnionDecl, tag: TsirTag): string => spelled(unionSpelling(union).asFns, union, tag)
/** The constructor of variant `tag`, unqualified (the codec's matches and decoder name it too). */
export const ctorIdent = (union: UnionDecl, tag: TsirTag): string => spelled(unionSpelling(union).ctors, union, tag)

/** A tag as a Lean term of the union's tag type: a `JsString`, or a `Bool` (`_root_`-qualified: inside the union's own
 * namespace `true` would also name its constructor). */
export const tagTerm = (tag: TsirTag): string => (typeof tag === "string" ? jsStringTerm(tag) : `_root_.Bool.${tag}`)
/** The Lean type of a union's tags (the result of `tsTag`): its tags are all strings or all booleans (EL-COMP-005 §3). */
const tagType = (union: UnionDecl): string => (typeof union.variants[0]?.tag === "boolean" ? "Bool" : "TsLean.JsString")

/** The constructor of variant `tag`: `<Root>.<M>.Union_X.V` (a reference). */
export const ctorName = (names: LeanNames, union: UnionDecl, tag: TsirTag): string => `${unionRef(names, union)}.${ctorIdent(union, tag)}`
/** The tag function of the union (a reference). */
export const tagFnName = (names: LeanNames, union: UnionDecl): string => `${unionRef(names, union)}.${tagFnIdent(union)}`
/** The narrowing function to variant `tag` (a reference). */
export const asFnName = (names: LeanNames, union: UnionDecl, tag: TsirTag): string => `${unionRef(names, union)}.${asSuffix(union, tag)}`

/** The line of {@link unionInductiveLines} that declares the union (after its doc comment). */
export const UNION_SITE_LINE = 1

/** The `inductive` declaration lines (no `mutual` wrapper). `indent` prefixes
 * every line, so the same text serves inside a `mutual` block. */
export function unionInductiveLines(names: LeanNames, union: UnionDecl, indent = ""): readonly string[] {
  return [
    `${indent}/-- \`${docCommentText(union.name)}\`: tagged union (tag \`${docCommentText(union.tagField)}\`), one constructor per variant (T-P0-29). -/`,
    `${indent}inductive ${unionName(names, union)} where`,
    ...union.variants.map((v) => `${indent}  | ${ctorIdent(union, v.tag)} (v : ${names.ref(v.record, "record")})`),
  ]
}

/** How the helpers spell the one-component names they mention inside the union's own namespace (T-P2-79). `def
 * Union_X.f` opens the namespace `Union_X`, where a bare identifier that is one of the union's constructors resolves to
 * that constructor: a variant tagged `v` turned the binder of `| .v v => some v` into the constructor (`Not enough
 * arguments to 'v'`), and tags `Option`, `some` and `none` captured the type and the arms. `binder` is the first of
 * `v`, `v'`, `v''`, … that no constructor spells; the others are `_root_`-qualified exactly when a constructor spells
 * them, so a union whose constructors shadow nothing keeps its text. A dotted name (`TsLean.JsString`, a reference
 * under the Lean root) still resolves to the global declaration when its head is a constructor: the test pins it. */
function helperScope(union: UnionDecl): { readonly binder: string; readonly option: string; readonly some: string; readonly none: string } {
  const ctors = new Set(unionSpelling(union).ctors.values())
  let binder = "v"
  while (ctors.has(binder)) binder += "'"
  const rooted = (name: string, root: string): string => (ctors.has(name) ? root : name)
  return { binder, option: rooted("Option", "_root_.Option"), some: rooted("some", "_root_.Option.some"), none: rooted("none", "_root_.Option.none") }
}

/** The helper definitions that follow the inductive (or its `mutual` block):
 * declared under the union's own name, every type they mention qualified. */
export function unionHelperLines(names: LeanNames, union: UnionDecl): readonly string[] {
  const name = unionRef(names, union)
  const { binder, option, some, none } = helperScope(union)
  const lines: string[] = [
    `def ${unionName(names, union)}.${tagFnIdent(union)} : ${name} → ${tagType(union)}`,
    ...union.variants.map((v) => `  | .${ctorIdent(union, v.tag)} _ => ${tagTerm(v.tag)}`),
  ]
  for (const v of union.variants) {
    lines.push(
      `def ${unionName(names, union)}.${asSuffix(union, v.tag)} : ${name} → ${option} ${names.ref(v.record, "record")}`,
      `  | .${ctorIdent(union, v.tag)} ${binder} => ${some} ${binder}`,
      ...(union.variants.length > 1 ? [`  | _ => ${none}`] : []),
    )
  }
  return lines
}
