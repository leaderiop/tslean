import { isDateMember, memberKindOf, typeofOfKind, unaliased } from "@ts-lean/tsir"
import type { MemberKind, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { DERIVING_CLAUSE } from "./lean-names.ts"
import type { LeanNames } from "./lean-names.ts"
import { docCommentText, jsStringTerm } from "./print.ts"
import { leanType } from "./types.ts"
import type { TypeDecls, UnionPlace } from "./types.ts"

/* Unions of primitive members as Lean inductives (T-P6-08, `tsir/0.7`).
 *
 * A TSIR `typeofUnion` declaration (`string | number`, `string | boolean`) is a sum discriminated by `typeof` at run
 * time: one constructor per member, named by the member's `typeof` tag (`.string`, `.number`, `.bigint`, `.boolean`),
 * carrying the member's own Lean carrier. Like a tagged union it is one inductive of the program (`shapes.ts`,
 * T-P6-295; a value crossing to a union of other members is rebuilt by the conversion catalogue, `convert.ts`), and two
 * helpers are emitted next to the inductive so that expression emission never pattern-matches inline:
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
 * `TsLean.JsDate.Cell`, and `x instanceof Date` is the test of that constructor (realm assumption 7).
 *
 * `tsir/0.18` (T-P6-108): one member may be a record (`string | Options`, `string | Date | Options`, `Date | Options`): the
 * constructor `.record` carries the record's structure. `tsTypeof` answers `"object"` for it, as for the `Date`, and
 * `x instanceof Date` is false of it (spec 007 §6, *The record member of a union*). A record that holds such a union makes a
 * recursive family, emitted in one `mutual` block (`type-decls.ts`). */

export type TypeofUnionDecl = Extract<TsirTypeDecl, { readonly k: "typeofUnion" }>

/** The `typeofUnion` declaration a type names (through aliases), or `undefined`. */
export function typeofUnionOf(type: TsirType, decls: TypeDecls | undefined): TypeofUnionDecl | undefined {
  if (decls === undefined) return undefined
  const resolved = unaliased(type, decls)
  if (resolved.k !== "ref") return undefined
  const decl = decls.get(resolved.decl)
  return decl?.k === "typeofUnion" ? decl : undefined
}

/** The kind of a member type (through aliases), which names its constructor: the `typeof` tag of `str`, `num`, `bigint`,
 * `bool`, a literal, a string enum, or an array of strings or a `Date` (`object`, T-P6-22, T-P6-57), and `record` for a
 * record (T-P6-108). */
export function memberTagOf(type: TsirType, decls: TypeDecls): MemberKind | undefined {
  return memberKindOf(unaliased(type, decls), (id) => decls.get(id)?.k)
}

/** The member of `union` whose kind is `tag`. */
export function memberOfTag(union: TypeofUnionDecl, tag: MemberKind, decls: TypeDecls): TsirType | undefined {
  return union.members.find((m) => memberTagOf(m, decls) === tag)
}

/** Is the member of tag `object` of `union` a `Date` (T-P6-57)? The other one is an array of strings (T-P6-22). */
export function hasDateMember(union: TypeofUnionDecl, decls: TypeDecls): boolean {
  return union.members.some((m) => isDateMember(unaliased(m, decls)))
}

/** Is a member of `union` a record (T-P6-108)? Then no member is an array of strings (the decoder refuses the pair). */
export function hasRecordMember(union: TypeofUnionDecl, decls: TypeDecls): boolean {
  return memberOfTag(union, "record", decls) !== undefined
}

/** The kinds of a union's members, in member order. */
export function memberTags(union: TypeofUnionDecl, decls: TypeDecls): readonly MemberKind[] {
  return union.members.map((m) => {
    const tag = memberTagOf(m, decls)
    if (tag === undefined) throw new Error(`ts-lean internal error: typeofUnion ${union.id} has a member without a typeof tag (the TSIR decoder refuses it)`)
    return tag
  })
}

const unionRef = (names: LeanNames, union: TypeofUnionDecl): string => names.ref(union.id, "typeofUnion")

/** The constructor of the member of `tag` (a reference). */
export const typeofCtorName = (names: LeanNames, union: TypeofUnionDecl, tag: MemberKind): string => `${unionRef(names, union)}.${tag}`
/** The `typeof` function of the union (a reference). */
export const typeofFnName = (names: LeanNames, union: TypeofUnionDecl): string => `${unionRef(names, union)}.tsTypeof`
/** The narrowing function to the member of `tag` (a reference). */
export const typeofAsFnName = (names: LeanNames, union: TypeofUnionDecl, tag: MemberKind): string => `${unionRef(names, union)}.tsAs_${tag}`

/** Every name declared under the union's own that the emission writes: its constructors, `tsTypeof` and the narrowings. */
export function typeofUnionMemberIdents(union: TypeofUnionDecl, decls: TypeDecls): readonly string[] {
  const tags = memberTags(union, decls)
  return [...tags, "tsTypeof", ...tags.map((tag) => `tsAs_${tag}`)]
}

/** The place of a union that is an inductive of its module. */
const modulePlace = (names: LeanNames, union: TypeofUnionDecl, decls: TypeDecls): UnionPlace => ({ name: names.site(union.id, "typeofUnion"), ref: unionRef(names, union), typeOf: (type) => leanType(type, { decls, names }), derive: false })

/** The line of {@link typeofUnionInductiveLines} that declares the inductive (after its doc comment). */
export const TYPEOF_UNION_SITE_LINE = 1

/** The `inductive` declaration, each line after `indent`. The carrier of a primitive, a string enum, an array of strings
 * (T-P6-22) and a `Date` (T-P6-57) derives `Repr` and `BEq`; the record member's may not (a field typed as a function), and
 * nothing of a recursive group does: `shapes.ts#derivable` answers, as for a record holding the union. */
export function typeofUnionInductiveLines(names: LeanNames, union: TypeofUnionDecl, decls: TypeDecls, indent = "", place = modulePlace(names, union, decls)): readonly string[] {
  const tags = memberTags(union, decls)
  const object = !tags.includes("object") ? [] : hasDateMember(union, decls) ? [["a `Date`", "`instanceof Date`", "T-P6-57"]] : [["an array of strings", "`Array.isArray`", "T-P6-22"]]
  const extra = [...object, ...(tags.includes("record") ? [["a record", "", "T-P6-108"]] : [])]
  const listed = (at: number): string => extra.map((e) => e[at]!).filter((text) => text !== "").map((text) => ` and ${text}`).join("")
  const lines = [
    `/-- \`${docCommentText(union.name)}\`: a union of primitive members${listed(0)} (${tags.join(" | ")}), discriminated by \`typeof\`${listed(1)}; one constructor per member, named by its tag (T-P6-08${extra.map((e) => `, ${e[2]!}`).join("")}). -/`,
    `inductive ${place.name} where`,
    ...union.members.map((m, i) => `  | ${tags[i]} (v : ${place.typeOf(m)})`),
    ...(place.derive ? [`  ${DERIVING_CLAUSE}`] : []),
  ]
  return lines.map((line) => `${indent}${line}`)
}

/** The helpers of the inductive: `tsTypeof` and one `tsAs_<tag>` per member. */
export function typeofUnionHelperLines(names: LeanNames, union: TypeofUnionDecl, decls: TypeDecls, place = modulePlace(names, union, decls)): readonly string[] {
  const tags = memberTags(union, decls)
  const { name, ref, typeOf } = place
  const lines: string[] = [
    `def ${name}.tsTypeof : ${ref} → TsLean.JsString`,
    ...tags.map((tag) => `  | .${tag} _ => ${jsStringTerm(typeofOfKind(tag))}`),
  ]
  for (const [i, tag] of tags.entries()) {
    lines.push(
      `def ${name}.tsAs_${tag} : ${ref} → Option ${typeOf(union.members[i]!)}`,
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
 * strings and a `Date` have one tag (`object`) and two carriers, so one is never a narrowing to the other (T-P6-57), and the
 * record member is narrowed to its own record only (T-P6-108): another record has another carrier. */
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
    if (kept.includes("record") && !sameRecord(union, memberOfTag(sub, "record", decls)!, decls)) return undefined
    const arms = kept.map((tag) => `| ${typeofCtorName(names, union, tag)} v => some (${typeofCtorName(names, sub, tag)} v)`)
    // A wildcard arm only for the kinds the target lacks: Lean rejects a redundant alternative.
    const rest = kept.length < tags.length ? " | _ => none" : ""
    return `(fun (o : ${unionRef(names, union)}) => match o with ${arms.join(" ")}${rest})`
  }
  const tag = memberTagOf(to, decls)
  if (tag === undefined || memberOfTag(union, tag, decls) === undefined) return undefined
  if (tag === "object" && hasDateMember(union, decls) !== isDateMember(unaliased(to, decls))) return undefined
  if (tag === "record" && !sameRecord(union, to, decls)) return undefined
  return typeofAsFnName(names, union, tag)
}

/** Is `type` the record of the record member of `union` (through aliases)? */
function sameRecord(union: TypeofUnionDecl, type: TsirType, decls: TypeDecls): boolean {
  const record = (t: TsirType | undefined): string | undefined => {
    const resolved = t === undefined ? undefined : unaliased(t, decls)
    return resolved?.k === "ref" ? resolved.decl : undefined
  }
  return record(memberOfTag(union, "record", decls)) === record(type)
}
