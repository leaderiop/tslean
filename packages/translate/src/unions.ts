import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { declName, leanName } from "./types.ts"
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

const unionName = (union: UnionDecl): string => declName(union.id, "union")

/** The constructor of variant `tag`: `Union_X.V`. */
export const ctorName = (union: UnionDecl, tag: string): string => `${unionName(union)}.${leanName(tag)}`
/** The tag function of the union. */
export const tagFnName = (union: UnionDecl): string => `${unionName(union)}.tsTag`
/** The narrowing function to variant `tag`. */
export const asFnName = (union: UnionDecl, tag: string): string => `${unionName(union)}.${leanName(`tsAs_${tag}`)}`

const jsString = jsStringTerm

/** The `inductive` declaration lines (no `mutual` wrapper). `indent` prefixes
 * every line, so the same text serves inside a `mutual` block. */
export function unionInductiveLines(union: UnionDecl, indent = ""): readonly string[] {
  return [
    `${indent}/-- \`${docCommentText(union.name)}\`: tagged union (tag \`${docCommentText(union.tagField)}\`), one constructor per variant (T-P0-29). -/`,
    `${indent}inductive ${unionName(union)} where`,
    ...union.variants.map((v) => `${indent}  | ${leanName(v.tag)} (v : ${declName(v.record, "record")})`),
  ]
}

/** The helper definitions that follow the inductive (or its `mutual` block). */
export function unionHelperLines(union: UnionDecl): readonly string[] {
  const name = unionName(union)
  const lines: string[] = [
    `def ${tagFnName(union)} : ${name} → TsLean.JsString`,
    ...union.variants.map((v) => `  | .${leanName(v.tag)} _ => ${jsString(v.tag)}`),
  ]
  for (const v of union.variants) {
    lines.push(
      `def ${asFnName(union, v.tag)} : ${name} → Option ${declName(v.record, "record")}`,
      `  | .${leanName(v.tag)} v => some v`,
      ...(union.variants.length > 1 ? ["  | _ => none"] : []),
    )
  }
  return lines
}
