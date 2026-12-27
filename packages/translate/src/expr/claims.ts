import { recordOf } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import { arg, bindMonadic, declsOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { claimedType, keepsFields, lackedField } from "../held-types.ts"
import { ident } from "../leandoc.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { typeofUnionOf } from "../typeof-unions.ts"
import { unionOf } from "../unions.ts"
import { isContainer, localType, presentType } from "./declared-types.ts"
import { elementNarrowing } from "./element-narrowing.ts"
import type { NarrowingStep } from "./element-narrowing.ts"
import { heldAs, heldKinds, heldRecord, refuseField, storedValue } from "./held.ts"
import { optionOfNarrowed } from "./narrowing.ts"
import { claimedFunction, claimsAnotherKind, claimsTag, landingRecords, refuseKind, sameHeldType, sameLeanType } from "./type-relations.ts"

/* What a type predicate or a cast claims of the value an expression reads, and the checks of it. */

/** A container whose type a written type predicate changed inside (T-P6-197): `xs: readonly (string | null)[]` after
 * `xs.every(isNull)` or `allNull(xs)` is read at `null[]`, a record at `{ v: null }`, a tuple, a map or a function the same way.
 * The Lean value keeps the declared contents, and every later read of one (the local of a `for…of`, a destructured member, a
 * callback's parameter) is decided by the type claimed. So the contents are taken to the claimed type once, where the container
 * itself is read, as a `filter` by a predicate takes its elements ({@link elementNarrowing}): a false claim is a model failure.
 * `held` is the type of the Lean value as read. `undefined` when the claim changes no Lean type.
 *
 * A record that only gains fields (`b is Box & { extra: string }`) is as it is: no field it holds is claimed to be another. A use of
 * one it does not hold is refused where it is made ({@link heldRecord}). A container claimed to be of another kind of value has no
 * narrowing: a read of the value is refused ({@link claimsAnotherKind}). */
export function claimedContainer(expr: TsirExpr, ctx: DeclarationScope): { readonly held: TsirType; readonly narrow: (read: Emission) => Emission } | undefined {
  const stored = storedValue(expr, ctx) ?? claimedFunction(expr, ctx)
  if (stored === undefined) return undefined
  const types = declResolver(declsOf(ctx))
  const at = types.resolve(stored)
  const to = types.resolve(expr.type)
  const claimed = to.k === "option" ? types.resolve(to.some) : to
  // A library value of one type (`Effect<S>`) claimed with other type arguments; a guard of the library narrows it to another type.
  const library = at.k === "lib" && claimed.k === "lib" && at.model === claimed.model
  const held = to.k === "option" ? { ...to, some: stored } : stored
  if (claimsAnotherKind(at, claimed, ctx)) return { held, narrow: () => refuseKind(at, claimed, ctx) }
  if ((!library && (!isContainer(at, ctx) || !isContainer(claimed, ctx))) || sameHeldType(at, claimed, ctx)) return undefined
  if (keepsFields(at, claimed, declsOf(ctx), (own, read) => sameHeldType(own, read, ctx))) return undefined
  return { held, narrow: (read) => claimedRead(expr, read, at, ctx) }
}

/** `read`, the value of `expr` held at the present type `at`, taken to the type `expr` has ({@link elementNarrowing}). */
export function claimedRead(expr: TsirExpr, read: Emission, at: TsirType, ctx: DeclarationScope): Emission {
  const to = declResolver(declsOf(ctx)).resolve(expr.type)
  const base = expr.k === "var" ? ctx.lean.local(String(expr.ref)) : expr.k === "field" ? expr.name : "elem"
  const step = elementNarrowing(at, presentType(to, ctx), ctx)!
  const narrowed = (present: string): Emission => {
    const bound = bindMonadic(`${base}_claimed`, step(present), ctx)
    return { bindings: [bound.binding], doc: ident(bound.name) }
  }
  if (to.k === "option") return optionOfNarrowed(read, narrowed, to.none === "both", base, ctx)
  const whole = narrowed(arg(read.doc))
  return { bindings: [...read.bindings, ...whole.bindings], doc: whole.doc }
}

/** Does the emission check that the result of `call` is of the type the call has ({@link claimedResult})? The reference run of a constant
 * (`model-run.ts`) judges the result there, and nowhere else (T-P6-232). */
export const checksResult = (call: Extract<TsirExpr, { readonly k: "call" }>, ctx: DeclarationScope): boolean => claimedResult(call, ctx) !== undefined

/** The step from the result of the function value `call` applies to the type the call has: another one only where a type predicate
 * claimed it of the function (`f is () => null`, T-P6-197). `undefined` where the result is taken as it is, whatever it is: a function
 * value of a declared result `void` may give one. */
export function claimedResult(call: Extract<TsirExpr, { readonly k: "call" }>, ctx: DeclarationScope): NarrowingStep | undefined {
  const declared = localType(String(call.callee), ctx)
  const fn = declared === undefined ? undefined : presentType(declared, ctx)
  return fn?.k === "fn" ? elementNarrowing(fn.result, call.type, ctx) : undefined
}

/** How the value `expr` lands at `to` where a type predicate claims it is more than what it is stored as: a record
 * ({@link heldRecord}), or a union of kinds with another record member ({@link heldKinds}). It gives the type the value is converted
 * from, after `rebuild`. Refused at a type with a field that the stored record does not declare. Where a tag that only the claim says
 * decides what lands, the value is rebuilt as what is claimed, the tag checked ({@link elementNarrowing}); anywhere else it is what
 * it is stored as. `kept`: at the type it is read at, the value is only named, or a record is a branch of a larger expression, whose own
 * landing decides. */
export function checkHeldRecord(expr: TsirExpr, to: TsirType | undefined, kept: "named" | "operand" | undefined, ctx: DeclarationScope): { readonly type: TsirType; readonly rebuild?: (read: Emission) => Emission } {
  const type = expr.type
  // A node the translator synthesises carries no recorded type.
  if (to === undefined || (expr as { readonly type?: TsirType }).type === undefined) return { type }
  // A list, an object or a function that holds a claimed record, typed by what it holds (T-P6-225).
  const whole = claimedType(expr)
  const lacking = whole === undefined ? undefined : lackedField(whole, type, to, declsOf(ctx))
  if (lacking !== undefined) refuseField(lacking.name, lacking.record, ctx)
  const [claimed, at] = [presentType(type, ctx), presentType(to, ctx)]
  const kinds = typeofUnionOf(claimed, declsOf(ctx)) !== undefined
  if ((kept === "named" || (kept === "operand" && !kinds)) && sameLeanType(claimed, at, ctx)) return { type }
  const held = kinds ? heldKinds(expr, ctx) : heldRecord(expr, ctx)
  const [record] = held === undefined ? [] : landingRecords(held, ctx)
  if (held === undefined || record === undefined) return { type: heldAs(expr, type, ctx) }
  const lacked = lackedField(claimed, held, at, declsOf(ctx))
  if (lacked !== undefined) refuseField(lacked.name, lacked.record, ctx)
  if (!claimsTag(held, at, ctx)) return { type: heldAs(expr, type, ctx) }
  const union = unionOf(claimed, declsOf(ctx))
  if (union !== undefined) refuse("TSL-E500", `a value stored as a \`${recordOf(record, declsOf(ctx))!.name}\` that a type predicate claims is of the union \`${union.name}\` has no emission as that union`)
  return { type, rebuild: (value) => claimedRead(expr, value, held, ctx) }
}

/** The type of the name a `let` of type `type` gives to the value `init` ({@link heldAs}). */
export function namedType(init: TsirExpr, type: TsirType, ctx: DeclarationScope): TsirType {
  checkHeldRecord(init, type, "named", ctx)
  return heldAs(init, type, ctx)
}
