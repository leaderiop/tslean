import { fieldValueType, isUnknownType, recordOf, recordsOf } from "@ts-lean/tsir"
import type { TsirExpr, TsirTag, TsirType, TypeId } from "@ts-lean/tsir"
import { restMarks } from "../convert.ts"
import { declsOf, tyOf } from "../emission.ts"
import { functionType } from "../held-types.ts"
import { leanKey } from "../lean-key.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { shapeOfRecord } from "../shapes.ts"
import { typeofNarrowing, typeofUnionOf } from "../typeof-unions.ts"
import { isNilType } from "../types.ts"
import type { TypeDecls } from "../types.ts"
import { variantOf } from "../unions.ts"
import { presentType, typeName } from "./declared-types.ts"

/* Whether two types are one Lean type, and what a type says of a value that its Lean type does not: its tags, its kind, its calls. */

/** Are the functions inside two types of one Lean type called in the same way (T-P6-255)? One that takes a rest list and one that takes a
 * list have the same Lean type, and the callers of the one hand it their arguments one by one, those of the other in one list. */
function sameCalls(a: TsirType, b: TsirType, ctx: DeclarationScope): boolean {
  return restMarks(a, ctx) === restMarks(b, ctx)
}

/** {@link sameLeanType} by the text of the types. */
export function sameTypeText(a: TsirType, b: TsirType, ctx: DeclarationScope): boolean {
  return tyOf(a, ctx) === tyOf(b, ctx) && sameCalls(a, b, ctx)
}

/** Is a Lean value of the one type a value of the other, called in the same way ({@link sameCalls})? */
export function sameLeanType(a: TsirType, b: TsirType, ctx: DeclarationScope): boolean {
  const key = leanKey(a, ctx)
  return key !== undefined && key === leanKey(b, ctx) && sameCalls(a, b, ctx)
}

/** The tag literal (string or boolean) the record type `type` holds in its required field `tagField`, if any. */
export function heldTag(type: TsirType, tagField: string, decls: TypeDecls): TsirTag | undefined {
  const record = type.k === "ref" ? decls.get(type.decl) : undefined
  const held = record?.k === "record" ? record.fields.find((f) => f.name === tagField && !f.optional)?.type : undefined
  return held?.k === "lit" && (typeof held.value === "string" || typeof held.value === "boolean") ? held.value : undefined
}

/** The tags the type of a record says and a reader takes from it, not from the Lean value: the one of a variant, which its Lean
 * record leaves out, and a literal field some union is told apart by, which decides the constructor the record takes there
 * (`convert.ts#tagOfRecord`). By field name. */
export function recordTags(type: TsirType, ctx: Pick<DeclarationScope, "program">): ReadonlyMap<string, TsirTag> {
  const decls = declsOf(ctx)
  const record = recordOf(type, decls)
  const own = record === undefined ? undefined : variantOf({ k: "ref", decl: record.id }, decls)
  const tags = new Map<string, TsirTag>(own === undefined ? [] : [[own.union.tagField, own.tag]])
  for (const f of record?.fields ?? []) {
    const tag = heldTag({ k: "ref", decl: record!.id }, f.name, decls)
    if (tag !== undefined && [...decls.values()].some((d) => d.k === "union" && d.tagField === f.name && d.variants.some((v) => v.tag === tag))) tags.set(f.name, tag)
  }
  return tags
}

/** The {@link recordTags} of the record `claimed` that the record `held` does not say: a type predicate claims them. */
export function claimedTags(held: TsirType, claimed: TsirType, ctx: DeclarationScope): ReadonlyMap<string, TsirTag> {
  const own = recordTags(held, ctx)
  return new Map([...recordTags(claimed, ctx)].filter(([name, tag]) => own.get(name) !== tag))
}

/** The records a record that lands at the present type `at` can become: itself, a variant of a tagged union, or a member of a union
 * of kinds (`boolean | B`). */
export function landingRecords(at: TsirType, ctx: DeclarationScope): readonly TsirType[] {
  const members = typeofUnionOf(at, declsOf(ctx))?.members ?? [at]
  return members.flatMap((m) => recordsOf(presentType(m, ctx), declsOf(ctx)).map((r): TsirType => ({ k: "ref", decl: r.id })))
}

/** The type of the argument `i` of a call of the function type `fn`: an element of its rest list from there on. */
function parameterAt(fn: Extract<TsirType, { readonly k: "fn" }>, i: number, ctx: DeclarationScope): TsirType | undefined {
  if (fn.rest !== true || i < fn.params.length - 1) return fn.params[i]
  const list = presentType(fn.params.at(-1)!, ctx)
  return list.k === "array" ? list.elem : undefined
}

/** Does `claimed` say a tag of a record, at any depth, that `held` does not (T-P6-223)? The Lean value cannot tell the two apart, and a
 * reader of `claimed` answers with the tag: `{ v }[]` claimed to be a list of a variant `{ _tag: "A", v }`. A type stands for the
 * records its value can be ({@link landingRecords}): the variants of a tagged union, the record member of a union of kinds
 * (`boolean | { _tag: "A", v }`). A function is given its arguments at the parameters claimed and reads them at its own, so there it is
 * its own that must say no more. `met` holds the pairs of records compared, in the order they are compared: the first tag found ends the
 * search, so one met again is recursive, or has none (compared again on every path to it, a pair takes a time exponential in the depth
 * of the records). */
export function claimsTag(held: TsirType, claimed: TsirType, ctx: DeclarationScope, met: Set<string> = new Set()): boolean {
  if (held === claimed) return false
  const [a, b] = [presentType(held, ctx), presentType(claimed, ctx)]
  const inside = (x: TsirType | undefined, y: TsirType | undefined): boolean => x !== undefined && y !== undefined && claimsTag(x, y, ctx, met)
  if (a.k === "array" && b.k === "array") return inside(a.elem, b.elem)
  if (a.k === "map" && b.k === "map") return inside(a.value, b.value)
  if (a.k === "tuple" && b.k === "tuple") return a.elems.some((elem, i) => inside(elem, b.elems[i]))
  if (a.k === "lib" && b.k === "lib") return a.args.some((arg, i) => inside(arg, b.args[i]))
  if (a.k === "fn" && b.k === "fn") return inside(a.result, b.result) || Array.from({ length: Math.max(a.params.length, b.params.length) }).some((_, i) => inside(parameterAt(b, i, ctx), parameterAt(a, i, ctx)))
  const [from, into] = [landingRecords(a, ctx), landingRecords(b, ctx)]
  // Two variants of another tag are no pair: a value of the one never lands as the other.
  const apart = (x: TsirType, y: TsirType): boolean => {
    const tags = recordTags(y, ctx)
    return [...recordTags(x, ctx)].some(([name, tag]) => tags.has(name) && tags.get(name) !== tag)
  }
  return from.some((x) => into.some((y) => !apart(x, y) && claimsRecordTag(x, y, ctx, met)))
}

/** {@link claimsTag} of two records: a tag of the record itself, or one inside a field both have. */
function claimsRecordTag(held: TsirType, claimed: TsirType, ctx: DeclarationScope, met: Set<string>): boolean {
  const [from, into] = [recordOf(held, declsOf(ctx))!, recordOf(claimed, declsOf(ctx))!]
  const pair = `${from.id} ${into.id}`
  if (from.id === into.id || met.has(pair)) return false
  met.add(pair)
  return claimedTags(held, claimed, ctx).size > 0 || into.fields.some((f) => {
    const own = from.fields.find((g) => g.name === f.name)
    return own !== undefined && claimsTag(fieldValueType(own), fieldValueType(f), ctx, met)
  })
}

/** Is a Lean value of `held` one of `claimed` as it is: the same Lean type, and no tag that only `claimed` says ({@link claimsTag})? */
export function sameHeldType(held: TsirType, claimed: TsirType, ctx: DeclarationScope): boolean {
  return sameLeanType(held, claimed, ctx) && !claimsTag(held, claimed, ctx)
}

/** Whether two record declarations are one Lean type: both have a canonical shape, the same one. */
export function sameShape(a: string, b: string | undefined, ctx: DeclarationScope): boolean {
  const decls = declsOf(ctx)
  const shape = (id: string | undefined): string | undefined => {
    const decl = id === undefined ? undefined : decls.get(id)
    return decl?.k === "record" ? shapeOfRecord(decl, decls, ctx.lean)?.qualified : undefined
  }
  const left = shape(a)
  const [x, y] = [{ k: "ref", decl: a as TypeId }, { k: "ref", decl: b as TypeId }] as const
  return left !== undefined && left === shape(b) && sameCalls(x, y, ctx) && !claimsTag(x, y, ctx)
}

/** The Lean type of a value the model does not see into: `{}`, and a value of a library that has no carrier of its own. */
const UNINTERPRETED = "TsLean.TslValue"

/** The kind of a value whose type a claim can take to another kind ({@link claimsAnotherKind}): a container of the model; a record, the one
 * of a tagged union included; and a value of a library type or an opaque one, by its carrier. That is the one of its own model (a `Date`,
 * an `Effect`, whatever its type arguments), or the one all others share, `{}` included: a guard that narrows between two of those leaves
 * the value as it is. `undefined` for a type of any other value: a primitive, a union of kinds, and the carrier of `unknown`, which is
 * inspected at run time. */
function valueKind(type: TsirType, ctx: DeclarationScope): string | undefined {
  if (type.k === "array" || type.k === "tuple" || type.k === "set" || type.k === "map" || type.k === "fn") return type.k
  if (type.k === "lib" || (type.k === "opaque" && !isUnknownType(type))) return tyOf(type, ctx) === UNINTERPRETED ? UNINTERPRETED : typeName(type, ctx)
  return recordsOf(type, declsOf(ctx)).length > 0 ? "record" : undefined
}

/** Is `claimed` another kind of value than the one a place holds at the present type `held` (T-P6-251)? A type predicate asks only that the
 * type it claims is assignable to the one of its parameter, and `{ length: number }` takes a text, a list and a function. The Lean value
 * is still the one that is stored, and the model has no narrowing to another kind: a read of the value is refused
 * ({@link claimedContainer}), and a test of its kind (`typeof`, `Array.isArray`, its truthiness) answers for the value that is there
 * ({@link ofHeldKind}). A nil is no kind of its own ({@link narrowedNil}). What is claimed of a record or a variant is another record
 * ({@link heldRecord}), and a union of kinds is narrowed to a kind it has, or claimed to be another union ({@link claimsUnion}). */
export function claimsAnotherKind(held: TsirType, claimed: TsirType, ctx: DeclarationScope): boolean {
  if (isNilType(claimed)) return false
  const decls = declsOf(ctx)
  if (typeofUnionOf(held, decls) !== undefined) return typeofUnionOf(claimed, decls) === undefined && typeofNarrowing(held, claimed, decls, ctx.lean) === undefined
  const kind = valueKind(held, ctx)
  return kind !== undefined && kind !== valueKind(claimed, ctx)
}

/** The type the function of the module that `expr` names is declared with, where it is read at one called in another way: a type
 * predicate claims it, or the constant the function initialises has a type of its own (`const f: (...xs: number[]) => number = (x) => …`).
 * `undefined` for any other expression. */
export function claimedFunction(expr: TsirExpr, ctx: DeclarationScope): TsirType | undefined {
  const declared = expr.k === "var" ? ctx.program.declaration(String(expr.ref)) : undefined
  if (declared?.kind !== "function") return undefined
  const type = functionType(declared.node)
  return sameCalls(type, expr.type, ctx) ? undefined : type
}

/** Refuses a read, at `claimed`, of a value stored at `held` ({@link claimsAnotherKind}). */
export function refuseKind(held: TsirType, claimed: TsirType, ctx: DeclarationScope): never {
  return refuse("TSL-E500", `a value stored as a \`${typeName(held, ctx)}\` that a type predicate or a test takes to a type the model has no narrowing to (\`${typeName(claimed, ctx)}\`) has no emission: it is still the value that is stored`)
}
