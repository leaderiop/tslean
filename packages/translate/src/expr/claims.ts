import { allFields, isUnknownType, recordOf, recordsOf } from "@ts-lean/tsir"
import type { FunctionType, TsirExpr, TsirType } from "@ts-lean/tsir"
import { builtinCallOf, declResolver } from "@ts-lean/tsir/builtins"
import { applyConversion, conversion } from "../convert.ts"
import { arg, ascribed, bindMonadic, declsOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { FACADE } from "../facade.ts"
import { claimedType, keepsFields, lackedField } from "../held-types.ts"
import { ident } from "../leandoc.ts"
import { refuse, TranslatorRefusal } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { memberTagOf, typeofUnionOf } from "../typeof-unions.ts"
import { isOptionType, isUnitType, tupleOfType } from "../types.ts"
import { unionOf } from "../unions.ts"
import { isContainer, localType, presentType } from "./declared-types.ts"
import { elementNarrowing } from "./element-narrowing.ts"
import type { NarrowingStep } from "./element-narrowing.ts"
import { heldAs, heldKinds, heldRecord, refuseField, storedType, storedValue } from "./held.ts"
import { neverRead, optionOfNarrowed } from "./narrowing.ts"
import { claimsAnotherKind, claimsTag, landingRecords, moduleFunction, refuseKind, sameHeldType, sameLeanType } from "./type-relations.ts"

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
  const stored = storedValue(expr, ctx) ?? (expr.k === "var" ? moduleFunction(String(expr.ref), ctx) : undefined)
  if (stored === undefined || widening(expr, ctx) !== undefined) return undefined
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

/** The type of the Lean value of a read or a call of a function of the module, by the declaration of the function (T-P6-262). The type of
 * the expression may be another: a type predicate claims it, or the constant the function initialises has a type of its own
 * (`const f: (a: number, b: number) => number | undefined = (a) => a`). `undefined` for any other expression. */
function declaredFunctionValue(expr: TsirExpr, ctx: DeclarationScope): TsirType | undefined {
  return expr.k === "var" ? moduleFunction(String(expr.ref), ctx) : expr.k === "call" ? moduleFunction(String(expr.callee), ctx)?.result : undefined
}

/** The type of the place that `expr` reads in an instance of a generic function (T-P6-767). The type parameter stands for the type argument
 * there, and TypeScript has checked the body once, at the constraint: where the argument says more, the read has a wider type than its place,
 * or one that no value of the place has. `undefined` for any other expression, and where the value read is no longer that of the place, behind
 * `?.`. */
function readInInstance(expr: TsirExpr, ctx: DeclarationScope): TsirType | undefined {
  if (!("instanceOf" in ctx.names.source)) return undefined
  if (expr.k === "call") return calleeType(String(expr.callee), ctx)?.result
  if (expr.k === "libCall" || expr.k === "extCall") return givenOfList(expr, ctx)
  if (expr.k !== "var" && expr.k !== "index" && (expr.k !== "field" || expr.optionalChain)) return undefined
  const stored = storedType(expr, ctx)
  if (stored === undefined || (expr as { readonly type?: TsirType }).type === undefined || isUnknownType(stored) || isUnknownType(expr.type)) return undefined
  return expr.k !== "index" || tupleOfType(expr.arr.type, declsOf(ctx)) !== undefined ? stored : elementRead(stored, expr.type, ctx)
}

/** The type of the value that a read of an element gives, for a read of the type `read`: the element, or an option of it where it may be out of
 * range. `undefined` where the read is only the nil. An element that may be `null` has no read (`elementOptionOf`). */
function elementRead(element: TsirType, read: TsirType, ctx: DeclarationScope): TsirType | undefined {
  const at = declResolver(declsOf(ctx)).resolve(element)
  if (isUnitType(read)) return undefined
  if (at.k === "null") return refuse("TSL-E500", "the read of an element of a list of `null` in an instance of a generic function has no emission: the read may also be `undefined`, and the list does not tell the two apart")
  const some = at.k === "option" ? at.some : at
  return isOptionType(read) ? { k: "option", some, none: "undef" } : some
}

/** The type of what the call `expr` of a member of a list gives, by the elements of its receiver: the list, or an element. `undefined` for a member
 * whose result another value decides. `concat`, and a `reduce` that starts at the first element, take the elements at the type of the result, and
 * have no emission where it is another one. */
function givenOfList(expr: Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>, ctx: DeclarationScope): TsirType | undefined {
  const list = expr.receiver == null ? undefined : presentType(expr.receiver.type, ctx)
  if (list?.k !== "array") return undefined
  const read = presentType(expr.type, ctx)
  const member = builtinCallOf(expr)?.ref.member
  const folds = expr.args.length === 1 && (member === "reduce" || member === "reduceRight")
  if (folds || member === "concat") {
    const taken = !folds && read.k === "array" ? read.elem : read
    if (!sameLeanType(list.elem, taken, ctx)) refuse("TSL-E500", `the member \`${member}\` of a list in an instance of a generic function has no emission: its list has elements of another type than its result`)
    return undefined
  }
  const given = expr.k === "extCall" || expr.form === null ? undefined : FACADE[expr.form].ownElements
  if (given === undefined) return undefined
  if (given === "one") return elementRead(list.elem, expr.type, ctx)
  return isOptionType(expr.type) ? { k: "option", some: list, none: "undef" } : list
}

/** The option `kept` that a local keeps of the element `expr` reads (`const u = t[0]`), at the type of the read ({@link widening}). */
export function keptElement(expr: Extract<TsirExpr, { readonly k: "index" }>, kept: Emission, ctx: DeclarationScope): Emission {
  const option: TsirExpr = { ...expr, type: { k: "option", some: expr.type, none: "undef" } }
  const element = readInInstance(expr, ctx)
  // An option of the one and an option of the other have `none` in common: it is the element that says whether the branch runs.
  if (element !== undefined && standing(element, expr.type, ctx) === "apart") return neverRead(option, kept, ctx)
  return widening(option, ctx)?.(kept) ?? kept
}

/** How the values of the type `held` stand to the type `read`. `apart`: no value of `held` is one of `read`, so the read stands in a branch that never
 * runs (`typeof t === "string" ? t.length : 0` at the type argument `number`). `boxed`: a primitive of `held` may be a value of an object
 * type of `read`, as a text is a `{ readonly length: number }`; the branch runs, and the model has no such value to give. `undefined` for all
 * else, and wherever a type does not say what its values are. */
function standing(held: TsirType, read: TsirType, ctx: DeclarationScope): "apart" | "boxed" | undefined {
  const [own, asked] = [partsOf(held, ctx), partsOf(read, ctx)]
  if (own.some((part) => part.kind in BOXED && asked.some((other) => other.kind === "object" && fits(part, other, ctx)))) return "boxed"
  return own.some((part) => asked.some((other) => fits(part, other, ctx))) ? undefined : "apart"
}

/** A value of each primitive that has members, by its `typeof`. */
const BOXED: Readonly<Record<string, object>> = { string: Object(""), number: Object(0), bigint: Object(0n), boolean: Object(false) }

/** One member of a type: a nil, a primitive (by its `typeof`), an `object`, or `unsaid` where the type does not tell its values. */
interface Part { readonly kind: string; readonly type: TsirType }

function partsOf(type: TsirType, ctx: DeclarationScope): readonly Part[] {
  const at = declResolver(declsOf(ctx)).resolve(type)
  if (at.k === "option") return [...partsOf(at.some, ctx), ...(at.none === "both" ? ["undef", "null"] : [at.none]).map((kind) => ({ kind, type: at }))]
  const union = typeofUnionOf(at, declsOf(ctx))
  if (union !== undefined) return union.members.flatMap((member) => partsOf(member, ctx))
  if (at.k === "undef" || at.k === "null") return [{ kind: at.k, type: at }]
  const tag = memberTagOf(at, declsOf(ctx))
  if (tag !== undefined && tag !== "object" && tag !== "record") return [{ kind: tag, type: at }]
  const known = tag !== undefined || at.k === "array" || at.k === "tuple" || at.k === "set" || at.k === "map" || at.k === "fn" || recordsOf(at, declsOf(ctx)).length > 0
  return [{ kind: known ? "object" : "unsaid", type: at }]
}

/** Can a value of the member `own` be one of the member `asked`? */
function fits(own: Part, asked: Part, ctx: DeclarationScope): boolean {
  if (own.kind === asked.kind || own.kind === "unsaid" || asked.kind === "unsaid") return true
  const boxed = BOXED[own.kind]
  if (boxed === undefined || asked.kind !== "object") return false
  // A name in brackets is a symbol, and one of digits a place of a text: neither is asked for here.
  return recordsOf(asked.type, declsOf(ctx)).some((record) => allFields(record).every(({ name, optional }) => optional || name in boxed || !/^[A-Za-z_$][\w$]*$/.test(name)))
}

/** The conversion of the value of `expr`, a function of the module or what one gives, from the type the function declares to the one it
 * is read or called at: the function takes fewer parameters, or gives less, than the type of the constant it initialises says. No flow
 * site is there, so no analysis asks for a field the value is not known to lack, and a conversion that leaves one out is none.
 * `undefined` where the value is of the type of `expr` as it is, and where that type says more: what is claimed is checked
 * ({@link claimedContainer}, {@link claimedResult}). */
export function widening(expr: TsirExpr, ctx: DeclarationScope): ((value: Emission) => Emission) | undefined {
  const declared = declaredFunctionValue(expr, ctx)
  const own = declared ?? readInInstance(expr, ctx)
  if (own === undefined) return undefined
  const stands = declared === undefined ? standing(own, expr.type, ctx) : undefined
  if (stands === "apart") return (value) => neverRead(expr, value, ctx)
  if (stands === "boxed") return refuseKind(own, expr.type, ctx)
  if (claimsTag(own, expr.type, ctx)) return undefined
  const converted = conversion(own, expr.type, { rule: "self", path: "", calling: true }, ctx)
  if (converted instanceof TranslatorRefusal || converted.k === "identity" || converted.absent.length > 0) return undefined
  // The `none` that an `undefined` becomes names no type, and a test of it asks for one.
  return (value) => {
    const given = applyConversion(value, converted, ctx)
    return declared === undefined ? ascribed(given, expr.type, ctx) : given
  }
}

/** The type of the function `id` names, as it is declared, whatever holds it: a function of the module, a local or a constant (the present
 * value of an optional one). `undefined` where that type is no function the translator can read. */
export function calleeType(id: string, ctx: DeclarationScope): FunctionType | undefined {
  const own = moduleFunction(id, ctx)
  if (own !== undefined) return own
  const declared = localType(id, ctx)
  const fn = declared === undefined ? undefined : presentType(declared, ctx)
  return fn?.k === "fn" ? fn : undefined
}

/** The step from the result of the function `call` applies to the type the call has: another one only where a type predicate
 * claimed it of the function (`f is () => null`, T-P6-197, T-P6-262). `undefined` where the result is taken as it is, or converted
 * ({@link widening}). */
export function claimedResult(call: Extract<TsirExpr, { readonly k: "call" }>, ctx: DeclarationScope): NarrowingStep | undefined {
  const fn = calleeType(String(call.callee), ctx)
  return fn === undefined || widening(call, ctx) !== undefined ? undefined : elementNarrowing(fn.result, call.type, ctx)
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
  // Converted where it is read, the value is of its own type, whatever its place holds.
  if (widening(expr, ctx) !== undefined) return { type }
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
  return widening(init, ctx) === undefined ? heldAs(init, type, ctx) : type
}
