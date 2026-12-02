import { typeofTagOfMember, unaliased } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl, TypeofTag } from "@ts-lean/tsir"
import type { LeanNames } from "./lean-names.ts"
import { docCommentText, jsStringTerm } from "./print.ts"
import { leanType } from "./types.ts"
import type { TypeDecls } from "./types.ts"

/* Unions of primitive members as Lean inductives (T-P6-08, `tsir/0.7`).
 *
 * A TSIR `typeofUnion` declaration (`string | number`, `string | boolean`) is a sum discriminated by `typeof` at run
 * time: one constructor per member, named by the member's `typeof` tag (`.string`, `.number`, `.bigint`, `.boolean`),
 * carrying the member's own Lean carrier. Like a tagged union it is NOMINAL in Lean (a value crossing to another
 * declaration of other members is rebuilt by the conversion catalogue, `convert.ts`), and two helpers are emitted next
 * to the inductive so that expression emission never pattern-matches inline:
 *
 *   `Sum_X.tsTypeof : Sum_X → JsString`              `typeof x` (one of the member tags)
 *   `Sum_X.tsAs_<tag> : Sum_X → Option <carrier>`    the narrowing to the member of `<tag>`
 *
 * and the constructor `Sum_X.<tag> (v : <carrier>)` builds a value. */

export type TypeofUnionDecl = Extract<TsirTypeDecl, { readonly k: "typeofUnion" }>

/** The `typeofUnion` declaration a type names (through aliases), or `undefined`. */
export function typeofUnionOf(type: TsirType, decls: TypeDecls | undefined): TypeofUnionDecl | undefined {
  if (decls === undefined) return undefined
  const resolved = unaliased(type, decls)
  if (resolved.k !== "ref") return undefined
  const decl = decls.get(resolved.decl)
  return decl?.k === "typeofUnion" ? decl : undefined
}

/** The `typeof` tag of a member type (through aliases): `str`, `num`, `bigint`, `bool`, a literal, a string enum. */
export function memberTagOf(type: TsirType, decls: TypeDecls): TypeofTag | undefined {
  return typeofTagOfMember(unaliased(type, decls), (id) => decls.get(id)?.k === "enum")
}

/** The member of `union` whose tag is `tag`. */
export function memberOfTag(union: TypeofUnionDecl, tag: TypeofTag, decls: TypeDecls): TsirType | undefined {
  return union.members.find((m) => memberTagOf(m, decls) === tag)
}

/** The tags of a union's members, in member order. */
export function memberTags(union: TypeofUnionDecl, decls: TypeDecls): readonly TypeofTag[] {
  return union.members.map((m) => {
    const tag = memberTagOf(m, decls)
    if (tag === undefined) throw new Error(`ts-lean internal error: typeofUnion ${union.id} has a member without a typeof tag (the TSIR decoder refuses it)`)
    return tag
  })
}

const unionName = (names: LeanNames, union: TypeofUnionDecl): string => names.site(union.id, "typeofUnion")
const unionRef = (names: LeanNames, union: TypeofUnionDecl): string => names.ref(union.id, "typeofUnion")

/** The constructor of the member of `tag` (a reference). */
export const typeofCtorName = (names: LeanNames, union: TypeofUnionDecl, tag: TypeofTag): string => `${unionRef(names, union)}.${tag}`
/** The `typeof` function of the union (a reference). */
export const typeofFnName = (names: LeanNames, union: TypeofUnionDecl): string => `${unionRef(names, union)}.tsTypeof`
/** The narrowing function to the member of `tag` (a reference). */
export const typeofAsFnName = (names: LeanNames, union: TypeofUnionDecl, tag: TypeofTag): string => `${unionRef(names, union)}.tsAs_${tag}`

/** The line of {@link typeofUnionLines} that declares the inductive (after its doc comment). */
export const TYPEOF_UNION_SITE_LINE = 1

/** The `inductive` declaration and its helpers. The members are primitives and string enums, so the inductive is never
 * part of a recursive group, and every member carrier derives `Repr` and `BEq` (a record holding the union derives them
 * too, `shapes.ts` `derivable`). */
export function typeofUnionLines(names: LeanNames, union: TypeofUnionDecl, decls: TypeDecls): readonly string[] {
  const tags = memberTags(union, decls)
  const carrier = (member: TsirType): string => leanType(member, { decls, names })
  const name = unionName(names, union)
  const ref = unionRef(names, union)
  const lines: string[] = [
    `/-- \`${docCommentText(union.name)}\`: a union of primitive members (${tags.join(" | ")}), discriminated by \`typeof\`; one constructor per member, named by its tag (T-P6-08). -/`,
    `inductive ${name} where`,
    ...union.members.map((m, i) => `  | ${tags[i]} (v : ${carrier(m)})`),
    "  deriving Repr, BEq",
    `def ${name}.tsTypeof : ${ref} → TsLean.JsString`,
    ...tags.map((tag) => `  | .${tag} _ => ${jsStringTerm(tag)}`),
  ]
  for (const [i, tag] of tags.entries()) {
    lines.push(
      `def ${name}.tsAs_${tag} : ${ref} → Option ${carrier(union.members[i]!)}`,
      `  | .${tag} v => some v`,
      "  | _ => none",
    )
  }
  return lines
}
