import { indexedElementOf, recordOf, recordsOf } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import { declsOf } from "../emission.ts"
import { keepsFields, valueBranches } from "../held-types.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { typeofNarrowing, typeofUnionOf } from "../typeof-unions.ts"
import { isNilType } from "../types.ts"
import { fieldNames, fieldTypeOf, hasProperty, localType, ofPresent, presentType, receiverTuple, recordMember, typeName } from "./declared-types.ts"
import { claimsAnotherKind, sameHeldType, sameLeanType, sameTypeText } from "./type-relations.ts"

/* What the place an expression reads holds, whatever type the checker gives the read. */

/** The declared type of the place `expr` reads: a local or a module constant, a record field (through an optional chain
 * too), a tuple member at a literal index, an array element, a string's unit; `undefined` for any other expression. */
export function storedType(expr: TsirExpr, ctx: DeclarationScope): TsirType | undefined {
  if (expr.k === "var") return localType(String(expr.ref), ctx)
  if (expr.k === "field") {
    const holder = storedReceiver(expr, ctx).obj.type
    return fieldTypeOf(holder.k === "option" ? holder.some : holder, expr.name, ctx)
  }
  if (expr.k !== "index") return undefined
  const tuple = receiverTuple(expr.arr.type, ctx)
  if (tuple !== undefined) return expr.index.k === "lit" && typeof expr.index.value === "number" ? tuple.elems[expr.index.value] : undefined
  return indexedElementOf(expr.arr.type, declsOf(ctx))
}

/** The declared type of the present value of the read `expr`: the type of its place (an element or a tuple member, for an
 * index read), without its nils; `undefined` when no type is declared for it ({@link storedType}). */
export function presentStored(expr: TsirExpr, ctx: DeclarationScope): TsirType | undefined {
  const stored = storedType(expr, ctx)
  if (stored === undefined) return undefined
  const at = declResolver(declsOf(ctx)).resolve(stored)
  return at.k === "option" ? at.some : at
}

/** The declared type of the present value of the place `expr` reads ({@link presentStored}): of a place that holds a union of kinds
 * (`x: boolean | B`) and is read at a record (`typeof x !== "boolean" && isExtra(x)`), the record member,
 * which is what the claim is made of (T-P6-223). */
export function storedValue(expr: TsirExpr, ctx: DeclarationScope): TsirType | undefined {
  const stored = presentStored(expr, ctx)
  return stored === undefined ? undefined : recordMember(stored, expr.type, ctx) ?? stored
}

/** The field read `expr` on the record its receiver is stored as, where a type predicate claims it is another (`b.v` with
 * `b: Box` claimed `{ v: null }`, T-P6-197): the field is then read, and narrowed, from the type it is declared at, and a false
 * claim about it is a model failure as for any place. `expr` itself for any other receiver. An optional chain (`b?.v`) on a record
 * claimed to have another type at a field reads the record as claimed, checked whole ({@link claimedContainer}): the `null` a field is
 * declared to hold would be the `undefined` of the chain. A field the stored record does not declare is refused, however the receiver
 * is claimed to have it (T-P6-223). */
export function storedReceiver(expr: Extract<TsirExpr, { readonly k: "field" }>, ctx: DeclarationScope): Extract<TsirExpr, { readonly k: "field" }> {
  const stored = storedValue(expr.obj, ctx)
  const decls = declsOf(ctx)
  const claimed = declResolver(decls).resolve(expr.obj.type)
  const present = presentType(claimed, ctx)
  if (stored === undefined) {
    const held = valueBranches(expr.obj) === undefined ? undefined : heldRecord(expr.obj, ctx)
    // The type of a value may leave out a field that is read of it too: that of an open record a predicate adds one to (T-P6-160).
    const record = held ?? (recordOf(present, decls) === undefined ? undefined : present)
    if (record !== undefined && !fieldNames(record, ctx).has(expr.name)) refuseField(expr.name, record, ctx)
    // The tag a variant, or a union, is claimed to have is no field of its Lean record: the one of the record held is read.
    if (held === undefined || fieldTypeOf(present, expr.name, ctx) !== undefined) return expr
    return { ...expr, obj: { ...expr.obj, type: ofPresent(claimed, held, ctx) } }
  }
  if (recordOf(stored, decls) === undefined || recordsOf(present, decls).length === 0) return expr
  if (!fieldNames(stored, ctx).has(expr.name)) return refuseField(expr.name, stored, ctx)
  if (claimed.k === "option") return claimedRecord(stored, present, ctx) === undefined ? expr : { ...expr, obj: { ...expr.obj, type: { ...claimed, some: stored } } }
  return sameHeldType(stored, claimed, ctx) ? expr : { ...expr, obj: { ...expr.obj, type: stored } }
}

/** `stored`, the declared type of a place, when it is a record and `claimed`, the type the place is read at, is another with every
 * field they share as it is, or a tagged union ({@link heldRecord}). */
function claimedRecord(stored: TsirType | undefined, claimed: TsirType, ctx: DeclarationScope): TsirType | undefined {
  if (stored === undefined || recordOf(stored, declsOf(ctx)) === undefined) return undefined
  if (recordOf(claimed, declsOf(ctx)) !== undefined && !keepsFields(stored, claimed, declsOf(ctx), (own, read) => sameHeldType(own, read, ctx))) return undefined
  return sameHeldType(stored, claimed, ctx) ? undefined : stored
}

/** The record the place `expr` is stored as where a type predicate claims it is another, whatever its fields are: what a read of one of
 * its fields reads ({@link storedReceiver}). */
export function claimedPlace(expr: TsirExpr, ctx: DeclarationScope): TsirType | undefined {
  const stored = storedValue(expr, ctx)
  if (stored === undefined || recordOf(stored, declsOf(ctx)) === undefined || recordsOf(presentType(expr.type, ctx), declsOf(ctx)).length === 0) return undefined
  return sameHeldType(stored, presentType(expr.type, ctx), ctx) ? undefined : stored
}

/** The record the Lean value is where a type predicate claims the present value is more (T-P6-223): `B` for `b: B` after
 * `b is B & { z: number }`, or after `b is U` with a tagged union `U` of records. The predicate adds a field to the type and none to
 * the value, and a value that does own it had none at its declared type either. So one rule decides every use: a field the record
 * does not declare is not there ({@link requireField}), a value that lands where one is declared has no emission
 * ({@link checkHeldRecord}), and a name given to the value holds this record ({@link namedType}).
 *
 * A place holds the record its declared type names. A conditional, `&&`, `||`, `??` and a cast hold what their branches hold
 * ({@link valueBranches}), which is then one record: refused otherwise. `undefined` for a value that is the record its type names, and for one whose claim changes a field
 * it does have, which is checked where it is read ({@link claimedContainer}). */
export function heldRecord(expr: TsirExpr, ctx: DeclarationScope): TsirType | undefined {
  const claimed = presentType(expr.type, ctx)
  if (recordsOf(claimed, declsOf(ctx)).length === 0) return undefined
  const branches = valueBranches(expr)
  if (branches === undefined) return claimedRecord(storedValue(expr, ctx), claimed, ctx)
  // A branch of another type is converted to this one, so it is the record.
  const claims = branches.filter((b) => !isNilType(b.type)).map((b) => (sameLeanType(presentType(b.type, ctx), claimed, ctx) ? { record: heldRecord(b, ctx), own: presentType(b.type, ctx) } : { record: undefined, own: claimed }))
  const record = claims.find((c) => c.record !== undefined)?.record
  if (record === undefined) return undefined
  // The one that says no tag another branch does not hold.
  const held = claims.map((c) => c.record ?? c.own)
  const common = held.find((h) => held.every((other) => sameHeldType(other, h, ctx)))
  if (common !== undefined) return common
  return refuse("TSL-E500", `a value that is a \`${recordOf(record, declsOf(ctx))!.name}\` in one branch and another record in the other has no emission: a type predicate claims that the first has the fields of the second`)
}

/** The record the value of `expr`, which a spread copies, is stored as, whatever a type predicate or a cast claims it is. */
export const storedRecord = (expr: TsirExpr, ctx: DeclarationScope): TsirType => heldRecord(expr, ctx) ?? presentType(expr.type, ctx)

/** Is `claimed` another union of kinds than `held`, one `held` has no narrowing to (its record member is another record)? */
function claimsUnion(held: TsirType, claimed: TsirType, ctx: DeclarationScope): boolean {
  const decls = declsOf(ctx)
  const [from, to] = [typeofUnionOf(held, decls), typeofUnionOf(presentType(claimed, ctx), decls)]
  return from !== undefined && to !== undefined && from.id !== to.id && typeofNarrowing(held, { k: "ref", decl: to.id }, decls, ctx.lean) === undefined
}

/** What the present value of `expr`, of a union of kinds, is stored as where a type predicate claims it is another union of kinds
 * ({@link claimsUnion}); `undefined` for any other value. */
export function heldKinds(expr: TsirExpr, ctx: DeclarationScope): TsirType | undefined {
  const stored = presentStored(expr, ctx)
  return stored !== undefined && claimsUnion(stored, expr.type, ctx) ? stored : undefined
}

/** The read `expr` of a place that holds a union of kinds, where a type predicate claims its record is another one (T-P6-223): at the
 * record member ({@link recordMember}), which is extracted as after a `typeof` test, and the claim is about it; at the union it holds
 * for a union claimed (`x: string | boolean | B` read at `string | Extra`), and at the type it is stored at for another kind of value
 * claimed ({@link claimsAnotherKind}), each later test of a kind being about the value held.
 * `expr` itself otherwise. */
export function ofHeldKind(expr: TsirExpr, ctx: DeclarationScope): TsirExpr {
  const stored = (expr as { readonly type?: TsirType }).type === undefined ? undefined : presentStored(expr, ctx)
  if (stored === undefined) return expr
  const kind = recordMember(stored, expr.type, ctx) ?? (claimsUnion(stored, expr.type, ctx) || claimsAnotherKind(stored, presentType(expr.type, ctx), ctx) ? stored : undefined)
  if (kind === undefined) return expr
  return { ...expr, type: ofPresent(expr.type, kind, ctx) }
}

/** `type`, the type of the value `expr`, with the record the value is in place of the one a type predicate claims ({@link heldRecord});
 * `type` itself for any other value. */
export function heldAs(expr: TsirExpr, type: TsirType, ctx: DeclarationScope): TsirType {
  if (typeofUnionOf(presentType(expr.type, ctx), declsOf(ctx)) !== undefined) return sameLeanType(expr.type, type, ctx) ? ofHeldKind(expr, ctx).type : type
  const held = sameLeanType(presentType(expr.type, ctx), presentType(type, ctx), ctx) ? heldRecord(expr, ctx) : undefined
  if (held === undefined) return type
  return ofPresent(type, held, ctx)
}

/** The type at which the Lean value of the read `expr` is held (T-P6-92). It is `expr.type`, except for a read of an
 * option of a union of primitive members (or with a `Date`) whose payload the checker narrowed (`x: string | Date | null`
 * after `if (x instanceof Date) return`, read at `string | null`): Lean does not follow the narrowing and the read keeps
 * the option of the DECLARED union (`narrow` extracts a member only from a present value), so the payload is tested as
 * that union, one arm per member. ToBoolean is a function of the value alone (ECMA-262 §7.1.2), so the answer is the
 * narrowed read's. Which nils the option holds is still the read's (`narrow` has already removed a nil the checker did). */
export function heldType(expr: TsirExpr, ctx: DeclarationScope): TsirType {
  // No place is read: a node the translator synthesises, which carries no recorded type, included.
  const stored = storedType(expr, ctx)
  if (stored === undefined) return expr.type
  const types = declResolver(declsOf(ctx))
  const place = ofHeldKind(expr, ctx)
  const read = types.resolve(place.type)
  if (read.k !== "option") return place.type
  const at = types.resolve(stored)
  const payload = at.k === "option" ? at.some : at
  return typeofNarrowing(payload, read.some, declsOf(ctx), ctx.lean) === undefined ? place.type : { ...read, some: payload }
}

/** Is an operand of the tested `&&` / `||` `expr` (at any depth) an option held at a wider union than it is read at
 * ({@link heldType})? */
export function testsHeldUnion(expr: TsirExpr, ctx: DeclarationScope): boolean {
  if (expr.k === "logic") return testsHeldUnion(expr.l, ctx) || testsHeldUnion(expr.r, ctx)
  return heldType(expr, ctx) !== expr.type
}

/** Does a read narrowed to a nil land at the very option its place holds (`return y` at `number | null`, an operand of
 * `y ?? y ?? 0`)? The value held is then the value that lands: it is passed as it is, with nothing to check (T-P6-133). */
export function heldNilLands(expr: TsirExpr, to: TsirType, ctx: DeclarationScope): boolean {
  const types = declResolver(declsOf(ctx))
  const read = types.resolve(expr.type)
  const stored = read.k === "null" || read.k === "undef" ? storedType(expr, ctx) : undefined
  return stored !== undefined && types.resolve(stored).k === "option" && sameTypeText(stored, to, ctx)
}

/** The type a value assigned to the local `id` lands at: the one the local holds, where it names a value stored as a record with fewer
 * fields than its type ({@link namedType}). `undefined` for any other local. */
export function assignedType(id: string, declared: TsirType | undefined, ctx: DeclarationScope): TsirType | undefined {
  const holds = localType(id, ctx)
  if (holds === undefined || declared === undefined) return undefined
  const held = presentType(holds, ctx)
  return claimedRecord(held, presentType(declared, ctx), ctx) !== undefined || claimsUnion(held, declared, ctx) ? holds : undefined
}

/** Refuses the read of the property `name` of a value of the present type `held` that has none in the model ({@link hasProperty}). */
export function requireProperty(held: TsirType, name: string, ctx: DeclarationScope): void {
  if (hasProperty(held, name, ctx)) return
  refuse("TSL-E500", `the field \`.${name}\` has no emission here: the value is a \`${typeName(held, ctx)}\`, which has no such field in the model (a type predicate or an intersection claims it)`)
}

/** Refuses the read of the field `name`, which the record `held`, or the one that it may be, does not declare. */
export function refuseField(name: string, held: TsirType, ctx: DeclarationScope): never {
  return refuse("TSL-E500", `the field \`.${name}\` has no emission here: the value is a \`${recordOf(presentType(held, ctx), declsOf(ctx))!.name}\` where it is stored, and that record declares no \`${name}\` (a type predicate or an intersection claims it)`)
}

/** Refuses the read of the field `name` of `obj` when the record `obj` is stored as does not declare it ({@link heldRecord}). */
export function requireField(obj: TsirExpr, name: string, ctx: DeclarationScope): void {
  const held = heldRecord(obj, ctx)
  if (held !== undefined && !fieldNames(held, ctx).has(name)) refuseField(name, held, ctx)
}
