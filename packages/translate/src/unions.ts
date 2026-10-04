import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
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
 *   `Union_X.tsTag  : Union_X → JsString`            the tag (`x._tag`)
 *   `Union_X.tsAs_V : Union_X → Option Record_V`     the narrowing to variant `V`
 *
 * and the constructor `Union_X.V (v : Record_V)` builds a value. */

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
): { readonly union: UnionDecl; readonly tag: string } | undefined {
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
const asSuffix = (tag: string): string => mangleIdent(`tsAs_${tag}`)

/** The constructor of variant `tag`: `<Root>.<M>.Union_X.V` (a reference). */
export const ctorName = (names: LeanNames, union: UnionDecl, tag: string): string => `${unionRef(names, union)}.${mangleIdent(tag)}`
/** The tag function of the union (a reference). */
export const tagFnName = (names: LeanNames, union: UnionDecl): string => `${unionRef(names, union)}.${tsTagSuffix}`
/** The narrowing function to variant `tag` (a reference). */
export const asFnName = (names: LeanNames, union: UnionDecl, tag: string): string => `${unionRef(names, union)}.${asSuffix(tag)}`

const jsString = jsStringTerm

/** The line of {@link unionInductiveLines} that declares the union (after its doc comment). */
export const UNION_SITE_LINE = 1

/** The `inductive` declaration lines (no `mutual` wrapper). `indent` prefixes
 * every line, so the same text serves inside a `mutual` block. */
export function unionInductiveLines(names: LeanNames, union: UnionDecl, indent = ""): readonly string[] {
  return [
    `${indent}/-- \`${docCommentText(union.name)}\`: tagged union (tag \`${docCommentText(union.tagField)}\`), one constructor per variant (T-P0-29). -/`,
    `${indent}inductive ${unionName(names, union)} where`,
    ...union.variants.map((v) => `${indent}  | ${mangleIdent(v.tag)} (v : ${names.ref(v.record, "record")})`),
  ]
}

/** The helper definitions that follow the inductive (or its `mutual` block):
 * declared under the union's own name, every type they mention qualified. */
export function unionHelperLines(names: LeanNames, union: UnionDecl): readonly string[] {
  const name = unionRef(names, union)
  const lines: string[] = [
    `def ${unionName(names, union)}.${tsTagSuffix} : ${name} → TsLean.JsString`,
    ...union.variants.map((v) => `  | .${mangleIdent(v.tag)} _ => ${jsString(v.tag)}`),
  ]
  for (const v of union.variants) {
    lines.push(
      `def ${unionName(names, union)}.${asSuffix(v.tag)} : ${name} → Option ${names.ref(v.record, "record")}`,
      `  | .${mangleIdent(v.tag)} v => some v`,
      ...(union.variants.length > 1 ? ["  | _ => none"] : []),
    )
  }
  return lines
}
