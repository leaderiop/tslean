import { isDateMember, typeofTagOfMember, unaliased } from "@ts-lean/tsir"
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
 * and the constructor `Sum_X.<tag> (v : <carrier>)` builds a value.
 *
 * `tsir/0.16` (T-P6-22): a member may be an array of strings (`string | string[]`), of tag `object` (its `typeof`):
 * the constructor `.object` carries the array's Lean list, `tsTypeof` answers `"object"` for it, and `Array.isArray` of
 * the union is the test of that constructor (`expr.ts`).
 *
 * `tsir/0.17` (T-P6-57): the member of tag `object` may instead be a `Date` (`string | Date`): `.object` carries its cell
 * `TsLean.JsDate.Cell`, and `x instanceof Date` is the test of that constructor (realm assumption 7). */

export type TypeofUnionDecl = Extract<TsirTypeDecl, { readonly k: "typeofUnion" }>

/** The `typeofUnion` declaration a type names (through aliases), or `undefined`. */
export function typeofUnionOf(type: TsirType, decls: TypeDecls | undefined): TypeofUnionDecl | undefined {
  if (decls === undefined) return undefined
  const resolved = unaliased(type, decls)
  if (resolved.k !== "ref") return undefined
  const decl = decls.get(resolved.decl)
  return decl?.k === "typeofUnion" ? decl : undefined
}

/** The `typeof` tag of a member type (through aliases): `str`, `num`, `bigint`, `bool`, a literal, a string enum, or an
 * array of strings or a `Date` (`object`, T-P6-22, T-P6-57). */
export function memberTagOf(type: TsirType, decls: TypeDecls): TypeofTag | undefined {
  return typeofTagOfMember(unaliased(type, decls), (id) => decls.get(id)?.k === "enum")
}

/** The member of `union` whose tag is `tag`. */
export function memberOfTag(union: TypeofUnionDecl, tag: TypeofTag, decls: TypeDecls): TsirType | undefined {
  return union.members.find((m) => memberTagOf(m, decls) === tag)
}

/** Is the member of tag `object` of `union` a `Date` (T-P6-57)? The other one is an array of strings (T-P6-22). */
export function hasDateMember(union: TypeofUnionDecl, decls: TypeDecls): boolean {
  return union.members.some((m) => isDateMember(unaliased(m, decls)))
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

/** The `inductive` declaration and its helpers. The members are primitives, string enums and an array of strings
 * (T-P6-22) or a `Date` (T-P6-57), so the inductive is never part of a recursive group, and every member carrier derives `Repr` and `BEq` (a
 * record holding the union derives them too, `shapes.ts` `derivable`). */
export function typeofUnionLines(names: LeanNames, union: TypeofUnionDecl, decls: TypeDecls): readonly string[] {
  const tags = memberTags(union, decls)
  const carrier = (member: TsirType): string => leanType(member, { decls, names })
  const name = unionName(names, union)
  const ref = unionRef(names, union)
  const [and, test, task] = !tags.includes("object") ? ["", "", ""]
    : hasDateMember(union, decls) ? [" and a `Date`", " and `instanceof Date`", ", T-P6-57"]
    : [" and an array of strings", " and `Array.isArray`", ", T-P6-22"]
  const lines: string[] = [
    `/-- \`${docCommentText(union.name)}\`: a union of primitive members${and} (${tags.join(" | ")}), discriminated by \`typeof\`${test}; one constructor per member, named by its tag (T-P6-08${task}). -/`,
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

/** The narrowing of a value of a `typeofUnion` (`from`, through aliases) to `to`, a type the checker narrowed it to by
 * `typeof` (`x` inside `if (typeof x === "string")`, an equality with a literal, a sub-union under `!==`) or that a cast
 * asserts (`x as string`): a function term from the union to `Option` of `to`, applied and bound through `getDM` by the
 * caller, so a narrowing the checker proved never fails and a wrong one is a model failure, never a wrong value.
 *
 * - `to` of one kind: the member of that kind, `Sum_X.tsAs_<tag>`. A member and a type of the same `typeof` kind have
 *   one Lean carrier (`JsString` for `str`, a string literal and a string enum; `JsNum`, `Int`, `Bool`), so the member's
 *   value IS a value of `to`: no conversion follows, and none is emitted here (the conversion point is `convert.ts`).
 * - `to` another `typeofUnion` whose kinds are a subset: a `match` rebuilding each kept member with the target's
 *   constructor of the same kind, `none` for the others.
 *
 * `undefined` when `from` is no `typeofUnion`, `to` is the same declaration, or `to` is not one of its kinds. An array of
 * strings and a `Date` have one tag (`object`) and two carriers, so one is never a narrowing to the other (T-P6-57). */
export function typeofNarrowing(from: TsirType, to: TsirType, decls: TypeDecls, names: LeanNames): string | undefined {
  const union = typeofUnionOf(from, decls)
  if (union === undefined) return undefined
  const sub = typeofUnionOf(to, decls)
  if (sub !== undefined) {
    if (sub.id === union.id) return undefined
    const tags = memberTags(union, decls)
    const kept = memberTags(sub, decls)
    if (!kept.every((tag) => tags.includes(tag))) return undefined
    if (kept.includes("object") && hasDateMember(union, decls) !== hasDateMember(sub, decls)) return undefined
    const arms = kept.map((tag) => `| ${typeofCtorName(names, union, tag)} v => some (${typeofCtorName(names, sub, tag)} v)`)
    // A wildcard arm only for the kinds the target lacks: Lean rejects a redundant alternative.
    const rest = kept.length < tags.length ? " | _ => none" : ""
    return `(fun (o : ${unionRef(names, union)}) => match o with ${arms.join(" ")}${rest})`
  }
  const tag = memberTagOf(to, decls)
  if (tag === undefined || memberOfTag(union, tag, decls) === undefined) return undefined
  if (tag === "object" && hasDateMember(union, decls) !== isDateMember(unaliased(to, decls))) return undefined
  return typeofAsFnName(names, union, tag)
}
