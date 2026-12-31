import { canDouble, deeper, fieldValueType, isUnknownType, recordOf, recordsOf, typeKey, walked } from "@ts-lean/tsir"
import type { FunctionType, TsirTag, TsirType, TypeId, Walk } from "@ts-lean/tsir"
import { declsOf, sameText, tyOf } from "../emission.ts"
import { functionType } from "../held-types.ts"
import { leanKey } from "../lean-key.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { sameCalls } from "../same-calls.ts"
import { shapeOfRecord } from "../shapes.ts"
import { typeofNarrowing, typeofUnionOf } from "../typeof-unions.ts"
import { isNilType } from "../types.ts"
import type { TypeDecls } from "../types.ts"
import { constantsOf, tagsOfRecord, unionOf } from "../unions.ts"
import { presentType, typeName } from "./declared-types.ts"

/* Whether two types are one Lean type, and what a type says of a value that its Lean type does not: its tags, its kind, its calls. */

/** {@link sameLeanType} by the text of the types. */
export function sameTypeText(a: TsirType, b: TsirType, ctx: DeclarationScope): boolean {
  return sameText(a, b, ctx) && sameCalls(a, b, ctx)
}

/** Is a Lean value of the one type a value of the other, called in the same way ({@link sameCalls})? */
export function sameLeanType(a: TsirType, b: TsirType, ctx: DeclarationScope): boolean {
  return leanKey(a, ctx) === leanKey(b, ctx) && sameCalls(a, b, ctx)
}

/** Have the two types one Lean type, whatever else tells them apart? Lean compares no two values of two types. */
export function oneCarrier(a: TsirType, b: TsirType, ctx: DeclarationScope): boolean {
  return leanKey(a, ctx) === leanKey(b, ctx)
}

/** The tag literal (string or boolean) the record type `type` holds in its required field `tagField`, if any. */
export function heldTag(type: TsirType, tagField: string, decls: TypeDecls): TsirTag | undefined {
  const record = type.k === "ref" ? decls.get(type.decl) : undefined
  const held = record?.k === "record" ? record.fields.find((f) => f.name === tagField && !f.optional)?.type : undefined
  return held?.k === "lit" && (typeof held.value === "string" || typeof held.value === "boolean") ? held.value : undefined
}

/** The tags the type of a record says: its constants, which its Lean record leaves out (EL-COMP-018), and each required field of one string
 * or boolean, which a record that is made of it leaves out in its turn. By field name. The type alone decides them: a check of the value
 * given for one is the same whatever unions the program has. */
export function recordTags(type: TsirType, ctx: Pick<DeclarationScope, "program">): ReadonlyMap<string, TsirTag> {
  const decls = declsOf(ctx)
  const record = recordOf(type, decls)
  if (record === undefined) return new Map()
  const ref: TsirType = { k: "ref", decl: record.id }
  return new Map([...constantsOf(ref, decls), ...record.fields.flatMap((f): [string, TsirTag][] => {
    const tag = heldTag(ref, f.name, decls)
    return tag === undefined ? [] : [[f.name, tag]]
  })])
}

/** Do two records say different tags in one field? No value is of both. */
export function tagsApart(a: TsirType, b: TsirType, ctx: Pick<DeclarationScope, "program">): boolean {
  const tags = recordTags(b, ctx)
  return [...recordTags(a, ctx)].some(([name, tag]) => tags.has(name) && tags.get(name) !== tag)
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
 * its own that must say no more. `met` holds the pairs of records and of types that can double compared, in the order they are compared: the first tag found ends the
 * search, so one met again is recursive, or has none (compared again on every path to it, a pair takes a time exponential in the depth
 * of the records). */
export const claimsTag = (held: TsirType, claimed: TsirType, ctx: DeclarationScope): boolean => walked(claimsTagOf(held, claimed, ctx, new Set()))

function* claimsTagOf(held: TsirType, claimed: TsirType, ctx: DeclarationScope, met: Set<string>): Walk<boolean> {
  if (held === claimed) return false
  const [a, b] = [presentType(held, ctx), presentType(claimed, ctx)]
  const inside = function* (pairs: Iterable<readonly [TsirType | undefined, TsirType | undefined]>): Walk<boolean> {
    for (const [x, y] of pairs) if (x !== undefined && y !== undefined && (yield* deeper(claimsTagOf(x, y, ctx, met)))) return true
    return false
  }
  if (a.k === "array" && b.k === "array") return yield* inside([[a.elem, b.elem]])
  if (a.k === "map" && b.k === "map") return yield* inside([[a.value, b.value]])
  if (a.k === b.k && canDouble(a)) {
    const pair = `${typeKey(a)} ${typeKey(b)}`
    if (met.has(pair)) return false
    met.add(pair)
  }
  if (a.k === "tuple" && b.k === "tuple") return yield* inside(a.elems.map((elem, i) => [elem, b.elems[i]]))
  if (a.k === "lib" && b.k === "lib") return yield* inside(a.args.map((arg, i) => [arg, b.args[i]]))
  if (a.k === "fn" && b.k === "fn") return yield* inside([[a.result, b.result], ...Array.from({ length: Math.max(a.params.length, b.params.length) }, (_, i) => [parameterAt(b, i, ctx), parameterAt(a, i, ctx)] as const)])
  const [from, into] = [landingRecords(a, ctx), landingRecords(b, ctx)]
  // One variant taken out of a union (`s as Circle`) is a step that fails for the others (`convert.ts#projection`).
  // A union of kinds that holds a tagged union would pass here with one member that fits, and nothing would check the others. The front end
  // refuses each such type (TSL-E103, TSL-E117); who admits one asks here for each of its members.
  const takenOut = unionOf(b, declsOf(ctx)) === undefined && from.some((x) => into.some((y) => !tagsApart(x, y, ctx)))
  for (const x of from) {
    // Two variants of another tag are no pair: a value of the one never lands as the other. One that is apart from them all lands nowhere,
    // and what claims that it lands is false of it.
    const near = into.filter((y) => !tagsApart(x, y, ctx))
    if (near.length === 0 && into.length > 0 && !takenOut) return true
    // A tag typed as several literals is no claim: the conversion into the union goes by its value (`convert.ts`, T-P6-338).
    const union = unionOf(b, declsOf(ctx))
    const decided = union !== undefined && tagsOfRecord(recordOf(x, declsOf(ctx))!, union, declsOf(ctx)) !== undefined ? union.tagField : undefined
    for (const y of near) if (yield* claimsRecordTag(x, y, decided, ctx, met)) return true
  }
  return false
}

/** {@link claimsTag} of two records: a tag of the record itself, but not the one `decided` by its value, or one inside a field both have. */
function* claimsRecordTag(held: TsirType, claimed: TsirType, decided: string | undefined, ctx: DeclarationScope, met: Set<string>): Walk<boolean> {
  const [from, into] = [recordOf(held, declsOf(ctx))!, recordOf(claimed, declsOf(ctx))!]
  const pair = `${from.id} ${into.id}`
  if (from.id === into.id || met.has(pair)) return false
  met.add(pair)
  if ([...claimedTags(held, claimed, ctx).keys()].some((name) => name !== decided)) return true
  for (const f of into.fields) {
    const own = from.fields.find((g) => g.name === f.name)
    if (own !== undefined && (yield* deeper(claimsTagOf(fieldValueType(own), fieldValueType(f), ctx, met)))) return true
  }
  return false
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

/** The type of the function of the module `id` names, as it is declared. */
export function moduleFunction(id: string, ctx: DeclarationScope): FunctionType | undefined {
  const declared = ctx.program.declaration(id)
  return declared?.kind === "function" ? functionType(declared.node) : undefined
}

/** Refuses a read, at `claimed`, of a value stored at `held` ({@link claimsAnotherKind}). */
export function refuseKind(held: TsirType, claimed: TsirType, ctx: DeclarationScope): never {
  return refuse("TSL-E500", `a value stored as a \`${typeName(held, ctx)}\` that a type predicate or a test takes to a type the model has no narrowing to (\`${typeName(claimed, ctx)}\`) has no emission: it is still the value that is stored`)
}
