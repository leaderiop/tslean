import { fieldValueType, isUnknownType } from "@ts-lean/tsir"
import type { TsirExpr } from "@ts-lean/tsir"
import { builtinRef, builtinRow, canonicalModelId, selectForm } from "@ts-lean/tsir/builtins"
import { openRecordOf } from "../../ownership/exact.ts"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { declarations, mapType } from "../../types.ts"
import { lowerOpaqueCall } from "../call-flows.ts"
import { localOf } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { constantKeyValue } from "./constant-value.ts"
import { libConstUndefined } from "./lib-const.ts"
import { lowerExpr } from "./lower.ts"
import { ctxSpan, deferredType, isDiagnostic, typeAt, typeResolverOf } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { placeSymbol } from "./member-symbols.ts"
import { esGlobalName } from "./origins.ts"
import { childOf } from "./syntax.ts"
import { isTypeDiagnostic, mayHoldDate } from "./type-facts.ts"

/* `typeof`, `in` and `instanceof`. */

/** The model of `k in v` over the `unknown` carrier: the catalogue's `Reflect.has` row (`lib:es/Reflect#has`, T-P0-77). */
const REFLECT_HAS = canonicalModelId({ owner: "Reflect", member: "has", placement: "static" })

/** Is `node` (parentheses skipped) a read of a local (a parameter, a `const`, a `let`)? */
function isLocalRead(ctx: LowerContext, node: Node): boolean {
  if (node.kind === SyntaxKind.ParenthesizedExpression) return isLocalRead(ctx, childOf(node, 0))
  return node.kind === SyntaxKind.Identifier && localOf(ctx, node) !== undefined
}

/** `k in v` (ECMA-262 §13.10.1) where `v` is a local read as the `unknown` carrier, which the checker narrowed to an
 * object, and `k` a string (T-P0-77): HasProperty of the carrier at the key, the `Reflect.has:unknown` form
 * (`TsLean.Unknown.hasProperty`: an own key or a key of `Object.prototype`, a model failure where the carrier erased the
 * answer: an array, an `other` object). The checker's own narrowing proves `v` an object (`in` over a value that may be a
 * primitive does not type-check), as for `Object.hasOwn`; `v` keeps the carrier type in the branch the `in` narrows. The
 * key is lowered only once the object is known to be the carrier, so every other `in` keeps its TSL-E201 alone. The
 * operands are passed object first, key second (`Reflect.has`'s order): the object is a read of a local, so the swap
 * reorders no effect. `undefined` for every other `in` (an object that is no local, or no carrier: a record, a value
 * narrowed to an array; a number or symbol key): TSL-E201 at the caller. */
export function lowerInOfUnknown(ctx: LowerContext, node: Node, left: Node, right: Node): Lowered | undefined {
  if (!isLocalRead(ctx, right)) return undefined
  const object = lowerExpr(ctx, right)
  if (isDiagnostic(object)) return object
  if (!isUnknownType(object.type)) return undefined
  const key = lowerExpr(ctx, left)
  if (isDiagnostic(key)) return key
  const type = deferredType(typeAt(ctx, node))
  const selected = selectForm(builtinRow(builtinRef(REFLECT_HAS)!), { receiver: null, args: [object.type, key.type], result: type }, typeResolverOf(ctx))
  if (selected.k !== "form") return undefined
  const site = { synthesized: "`in` of an `unknown` value (a key-presence read: nothing lands at a record)" }
  return lowerOpaqueCall(ctx, site, { libCall: { model: REFLECT_HAS, form: selected.form.id, receiver: null, args: [object, key], type } }, node, "`in`")
}

/** `"f" in x` (ECMA-262 §13.10.1) where `x` is records with no tag (T-P6-160) and `f` a field that some members require and
 * the others leave out (T-P6-178): the presence of the field in the open record, `x.f !== undefined`. The field admits no nil
 * (`mapUntaggedRecords`), so a present one is never `undefined`. A value typed as a member without `f` may still hold an `f`,
 * where HasProperty is `true`: `ownership/exact.ts` locates the reliance that excludes it. The key is a constant and is read
 * after no effect. `undefined` for every other `in`: another key (one no member declares, one that every member requires, one
 * optional where it is declared, whose own `undefined` is present), another object: TSL-E201 at the caller. */
export function lowerInOfUntagged(ctx: LowerContext, node: Node, left: Node, right: Node): Lowered | undefined {
  const name = constantKeyValue(ctx, left, 0)
  if (typeof name !== "string") return undefined
  const symbol = placeSymbol(ctx, right)
  const declared = symbol === undefined ? certain(() => ctx.adapter.typeAt(right)) : certain(() => ctx.adapter.typeOfSymbol(symbol))
  if (declared === undefined) return undefined
  const mapped = mapType(ctx.types, declared, right, 0)
  const open = isTypeDiagnostic(mapped) ? undefined : openRecordOf(mapped, declarations(ctx.types))
  const slot = open?.fields.find((field) => field.name === name)
  if (open === undefined || slot?.optional !== true) return undefined
  const declaring = (certain(() => ctx.adapter.unionParts(declared)) ?? [declared]).flatMap((part) => certain(() => ctx.adapter.properties(part)).filter((prop) => ctx.adapter.symbolName(prop) === name))
  if (declaring.length === 0 || declaring.some((prop) => ctx.adapter.symbolFacts(prop).has("optional"))) return undefined
  const object = lowerExpr(ctx, right)
  if (isDiagnostic(object)) return object
  const span = ctxSpan(ctx, node)
  const obj: TsirExpr = symbol === undefined ? object : { ...object, type: { k: "ref", decl: open.id } }
  const field: TsirExpr = { k: "field", obj, name, optionalChain: false, type: fieldValueType(slot), span }
  return { k: "eq", strict: true, negate: true, l: field, r: libConstUndefined(span), type: { k: "bool" }, span }
}

/** `x instanceof Date` (ECMA-262 §13.10.2, T-P6-57) where `Date` is the ES-lib constructor, by origin, and `x` is typed
 * `Date` or a union of primitive members and `Date`, absent or not: OrdinaryHasInstance (§7.3.21) is `false` for a
 * primitive, `undefined` and `null`, and `true` for the `Date`, whose prototype chain holds %Date.prototype% by realm
 * assumption 7: the `typeTest` `instanceof`, which carries its located reliance (`ownership/realm.ts`). Beside a record
 * member (T-P6-108) it is `false` for the record, by realm assumption 6, located too (`ownership/exact.ts`). `undefined` for
 * every other `instanceof` (another constructor, an operand with an object member that is no `Date`): the caller refuses
 * it as before. The operand's type is read before it is lowered, so nothing is lowered twice. */
export function lowerInstanceofDate(ctx: LowerContext, node: Node, left: Node, right: Node): Lowered | undefined {
  if (esGlobalName(ctx, right) !== "Date") return undefined
  const typed = typeAt(ctx, left)
  if (!("type" in typed) || !mayHoldDate(ctx, typed.type)) return undefined
  const operand = lowerExpr(ctx, left)
  if (isDiagnostic(operand)) return operand
  return { k: "typeTest", op: "instanceof", arg: operand, value: "Date", type: { k: "bool" }, span: ctxSpan(ctx, node) }
}

/** `typeof x`: a type test with no value, compared by the equality around it. */
export function lowerTypeOf(ctx: LowerContext, node: Node): Lowered {
  const operand = lowerExpr(ctx, childOf(node, 0))
  if (isDiagnostic(operand)) return operand
  const type = deferredType(typeAt(ctx, node))
  return { k: "typeTest", op: "typeof", arg: operand, value: null, type, span: ctxSpan(ctx, node) }
}
