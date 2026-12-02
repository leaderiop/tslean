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
 * tag). */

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
const asSuffix = (tag: TsirTag): string => mangleIdent(`tsAs_${variantName(tag)}`)
/** The constructor of variant `tag`, unqualified. */
const ctorIdent = (tag: TsirTag): string => mangleIdent(variantName(tag))

/** A tag as a Lean term of the union's tag type: a `JsString`, or a `Bool` (`_root_`-qualified: inside the union's own
 * namespace `true` would also name its constructor). */
export const tagTerm = (tag: TsirTag): string => (typeof tag === "string" ? jsStringTerm(tag) : `_root_.Bool.${tag}`)
/** The Lean type of a union's tags (the result of `tsTag`): its tags are all strings or all booleans (EL-COMP-005 §3). */
const tagType = (union: UnionDecl): string => (typeof union.variants[0]?.tag === "boolean" ? "Bool" : "TsLean.JsString")

/** The constructor of variant `tag`: `<Root>.<M>.Union_X.V` (a reference). */
export const ctorName = (names: LeanNames, union: UnionDecl, tag: TsirTag): string => `${unionRef(names, union)}.${ctorIdent(tag)}`
/** The tag function of the union (a reference). */
export const tagFnName = (names: LeanNames, union: UnionDecl): string => `${unionRef(names, union)}.${tsTagSuffix}`
/** The narrowing function to variant `tag` (a reference). */
export const asFnName = (names: LeanNames, union: UnionDecl, tag: TsirTag): string => `${unionRef(names, union)}.${asSuffix(tag)}`

/** The line of {@link unionInductiveLines} that declares the union (after its doc comment). */
export const UNION_SITE_LINE = 1

/** The `inductive` declaration lines (no `mutual` wrapper). `indent` prefixes
 * every line, so the same text serves inside a `mutual` block. */
export function unionInductiveLines(names: LeanNames, union: UnionDecl, indent = ""): readonly string[] {
  return [
    `${indent}/-- \`${docCommentText(union.name)}\`: tagged union (tag \`${docCommentText(union.tagField)}\`), one constructor per variant (T-P0-29). -/`,
    `${indent}inductive ${unionName(names, union)} where`,
    ...union.variants.map((v) => `${indent}  | ${ctorIdent(v.tag)} (v : ${names.ref(v.record, "record")})`),
  ]
}

/** The first component of a Lean name as written (`«…»` quoted or plain), unquoted. */
const headComponent = (name: string): string => (name.startsWith("«") ? name.slice(1, name.indexOf("»")) : name.split(".")[0]!)

/** How the helpers spell names inside the union's own namespace (T-P2-79). `def Union_X.f` opens the namespace
 * `Union_X`, where a bare identifier whose first component is one of the union's constructors resolves to that
 * constructor: a variant tagged `v` turned the binder of `| .v v => some v` into the constructor, and tags `some`,
 * `none`, `Option`, `TsLean` or the Lean root captured the names the helpers mention. `binder` is the first of `v`,
 * `v'`, `v''`, … that no constructor spells; `rooted` prefixes `_root_.` exactly when the name's head is shadowed, so a
 * union whose constructors shadow nothing keeps its text. */
function helperScope(union: UnionDecl): { readonly binder: string; readonly rooted: (name: string) => string } {
  const ctors = new Set(union.variants.map((v) => variantName(v.tag)))
  let binder = "v"
  while (ctors.has(binder)) binder += "'"
  return { binder, rooted: (name) => (ctors.has(headComponent(name)) ? `_root_.${name}` : name) }
}

/** The helper definitions that follow the inductive (or its `mutual` block):
 * declared under the union's own name, every type they mention qualified. */
export function unionHelperLines(names: LeanNames, union: UnionDecl): readonly string[] {
  const { binder, rooted } = helperScope(union)
  const name = rooted(unionRef(names, union))
  // A string tag's term is `(TsLean.JsString.…)`; a boolean tag's is already `_root_`-qualified.
  const tsTagTerm = (tag: TsirTag): string => (typeof tag === "string" ? `(${rooted(tagTerm(tag).slice(1))}` : tagTerm(tag))
  const option = rooted("Option")
  const some = rooted("some") === "some" ? "some" : "_root_.Option.some"
  const none = rooted("none") === "none" ? "none" : "_root_.Option.none"
  const lines: string[] = [
    `def ${unionName(names, union)}.${tsTagSuffix} : ${name} → ${rooted(tagType(union))}`,
    ...union.variants.map((v) => `  | .${ctorIdent(v.tag)} _ => ${tsTagTerm(v.tag)}`),
  ]
  for (const v of union.variants) {
    lines.push(
      `def ${unionName(names, union)}.${asSuffix(v.tag)} : ${name} → ${option} ${rooted(names.ref(v.record, "record"))}`,
      `  | .${ctorIdent(v.tag)} ${binder} => ${some} ${binder}`,
      ...(union.variants.length > 1 ? [`  | _ => ${none}`] : []),
    )
  }
  return lines
}
