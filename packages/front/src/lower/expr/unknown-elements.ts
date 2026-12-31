import { UNKNOWN_TYPE, isUnknownType } from "@ts-lean/tsir"
import type { Diagnostic, TsirExpr, TsirType } from "@ts-lean/tsir"
import { builtinRefOfOrigin, builtinRow, formById, isMaybeTextList, REGEXP_MATCH_ARRAY_TYPE } from "@ts-lean/tsir/builtins"
import type { BuiltinRef, FormId } from "@ts-lean/tsir/builtins"
import { resolveOrigin } from "../../origin.ts"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import type { CheckerType } from "../../types.ts"
import { carrierNameType, isTextName, localOf, refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { arrayElementType } from "./checker-types.ts"
import { constantKeyValue, numberOfKey } from "./constant-value.ts"
import { typeAt } from "./lowered.ts"
import type { TypeAt } from "./lowered.ts"
import { carrierFieldDeclared } from "./member-symbols.ts"
import { declaredTypeOf } from "./narrowing.ts"
import { stripParens } from "./syntax.ts"
import { UNKNOWN_LIST_TYPE, isTypeDiagnostic, presentType } from "./type-facts.ts"

/* Lists whose elements are `unknown` values, judged without lowering them (T-P0-45). */

/** Does the checker type `node` as an array of `any`, what `Array.isArray` narrows an `unknown` value to? */
function narrowedToAnyList(ctx: LowerContext, node: Node): boolean {
  const narrowed = certain(() => ctx.adapter.typeAt(node))
  const item = narrowed === undefined ? undefined : arrayElementType(ctx, narrowed)
  return item !== undefined && ctx.adapter.typeFacts(item).has("any")
}

/** Does the element access `node` read an `unknown` value, judged without lowering it: an element or a tuple member (at a literal
 * index) DECLARED `unknown`, by the checker's type of the receiver, or an element of a list that {@link yieldsUnknownElements}? An
 * element declared `any` is not one, and keeps its refusal. */
function readsUnknownElement(ctx: LowerContext, node: Node): boolean {
  const view = node as unknown as { expression: Node; argumentExpression: Node }
  if (yieldsUnknownElements(ctx, view.expression)) return true
  const receiver = certain(() => ctx.adapter.typeAt(view.expression))
  if (receiver === undefined) return false
  const element = arrayElementType(ctx, receiver) ?? tupleMemberType(ctx, receiver, view.argumentExpression)
  return element !== undefined && ctx.adapter.typeFacts(element).has("unknown")
}

/** The checker's type of the member of the tuple `type` at `key`, a numeric literal or a string the program fixes to the text of a
 * number (`t["0"]`, T-P6-235); `undefined` for any other type or key. */
function tupleMemberType(ctx: LowerContext, type: CheckerType, key: Node): CheckerType | undefined {
  const elements = certain(() => ctx.adapter.tupleElements(type))
  if (elements === undefined) return undefined
  if (key.kind === SyntaxKind.NumericLiteral) return elements[Number((key as unknown as { text: string }).text)]?.type
  const text = constantKeyValue(ctx, key, 0)
  const position = typeof text === "string" ? numberOfKey(text) : undefined
  return position === undefined ? undefined : elements[position]?.type
}

/** The list `receiver.filter(…)` gives, when the elements it keeps are `unknown` values the checker types `any` (T-P6-215): the
 * call has a form that keeps the receiver's own elements (`unknownOperands: "kept"`). `undefined` for every other call. */
export function keptUnknownsType(ctx: LowerContext, node: Node, ref: BuiltinRef, receiver: TsirExpr | null): TypeAt | undefined {
  if (receiver === null || isTypeDiagnostic(receiver.type) || !keepsElements(ref) || !narrowedToAnyList(ctx, node)) return undefined
  const list = presentType(ctx, receiver.type)
  return list.k === "array" && isUnknownType(list.elem) ? { type: UNKNOWN_LIST_TYPE } : undefined
}

/** An element of a match array. */
export const MAYBE_TEXT: TsirType = { k: "option", some: { k: "str" }, none: "undef" }

/** The operand whose elements the call of the member `ref` with `given` arguments gives as they are (`xs.slice(1)`, `xs.concat(ys)`, `Array.from(xs)`), or that it
 * gives itself (`xs.sort()`): the receiver, or an argument by its position. `undefined` where the elements are made (`xs.map(f)`). */
function givesElementsOf(ref: BuiltinRef, given: number): "receiver" | number | undefined {
  const { elements, result } = builtinRow(ref).facts
  if (result.k === "operand") return result.operand === "receiver" ? "receiver" : 0
  for (const source of elements) if ("elementsOf" in source && (source.through === undefined || source.through >= given)) return source.elementsOf
  return undefined
}

/** The operand `of` of a call, as it is written. `undefined` for a receiver that is not (`f(1)`). */
function operandNode(call: Node, of: "receiver" | number): Node | undefined {
  const view = call as unknown as { readonly expression: Node; readonly arguments?: readonly Node[] }
  if (of !== "receiver") return view.arguments?.[of]
  return view.expression.kind === SyntaxKind.PropertyAccessExpression ? (view.expression as unknown as { readonly expression: Node }).expression : undefined
}

/** Does the checker itself say that an element of `list` may be `undefined`? Such a list is the program's own (`(string | undefined)[]`), and what
 * the program claims of it (`xs.filter((x): x is string => …)`) is a claim of the program, with its own rules. */
export function saysAbsent(ctx: LowerContext, list: Node): boolean {
  const type = certain(() => ctx.adapter.typeAt(list))
  const there = type === undefined ? undefined : certain(() => ctx.adapter.nonNullable(type))
  const element = there === undefined ? undefined : arrayElementType(ctx, there)
  return element !== undefined && certain(() => ctx.adapter.admitsUndefined(element))
}

/** The list that a member of a match array gives of its elements (`m.slice(1)`), and `Array.from(m)` (T-P6-356): the checker types them `string`, and
 * a capture that took no part is among them (EL-COMP-012 §6.1). It keeps the type that the match array has, so it is checked only where strings are
 * asked for. `undefined` for every other call. */
export function keptTextsType(ctx: LowerContext, node: Node, ref: BuiltinRef, receiver: TsirExpr | null, args: readonly TsirExpr[]): TypeAt | undefined {
  const place = givesElementsOf(ref, args.length)
  const of = place === undefined ? undefined : place === "receiver" ? receiver : args[place]
  const written = place === undefined ? undefined : operandNode(node, place)
  if (of === undefined || of === null || written === undefined || isTypeDiagnostic(of.type) || saysAbsent(ctx, written)) return undefined
  const typed = typeAt(ctx, node)
  const texts = isMaybeTextList(presentType(ctx, of.type)) && "type" in typed ? withItsTexts(ctx, typed.type) : undefined
  return texts === undefined ? undefined : { type: texts }
}

/** The refusal of a call that folds a match array, or a list of its elements, from its first element on (`m.reduce(f)`: no initial value). That
 * element may be `undefined`, and it is the first accumulator, which the checker types `string`: what the callback asks of it (`a === undefined`)
 * would be answered by the type. `undefined` for every other call. */
export function refuseFoldFromText(ctx: LowerContext, node: Node, ref: BuiltinRef, receiver: TsirExpr | null, args: readonly TsirExpr[]): Diagnostic | undefined {
  const start = builtinRow(ref).facts.valueArgs?.find((flow) => flow.into === "accumulator")
  if (start === undefined || start.arg < args.length || receiver === null || isTypeDiagnostic(receiver.type) || !isMaybeTextList(presentType(ctx, receiver.type))) return undefined
  const written = operandNode(node, "receiver")
  if (written === undefined || saysAbsent(ctx, written)) return undefined
  return refuseExpr(ctx, "TSL-E214", node, `${ref.member} of the elements of a match array without an initial value: the first element is the first accumulator, and it is \`undefined\` where a capture took no part. Give an initial value, or make it a list of strings first (\`const xs: string[] = m\`)`)
}

/** Is `list` a match array, or a list of its elements, judged without lowering it? */
function yieldsTexts(ctx: LowerContext, list: Node): boolean {
  const node = stripParens(list)
  const typed = typeAt(ctx, node)
  if ("type" in typed && isMaybeTextList(presentType(ctx, typed.type))) return !saysAbsent(ctx, node)
  const local = node.kind === SyntaxKind.Identifier ? localOf(ctx, node) : undefined
  if (local !== undefined) return isTextName(ctx, local)
  if (node.kind !== SyntaxKind.CallExpression) return false
  const ref = calledMember(ctx, node)
  const place = ref === undefined ? undefined : givesElementsOf(ref, (node as unknown as { arguments: readonly Node[] }).arguments.length)
  const from = place === undefined ? undefined : operandNode(node, place)
  return from !== undefined && yieldsTexts(ctx, from)
}

/** The built-in that the call `call` names. */
function calledMember(ctx: LowerContext, call: Node): BuiltinRef | undefined {
  const origin = resolveOrigin(ctx.adapter, ctx.program, (call as unknown as { expression: Node }).expression)
  return origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined
}

/** Is the parameter `position` of the callback `lambda` given an element of a match array (`m.map((x) => …)`, T-P6-356)? */
export function takesText(ctx: LowerContext, lambda: Node, position: number): boolean {
  const call = lambda.parent as Node | undefined
  if (call?.kind !== SyntaxKind.CallExpression) return false
  const ref = calledMember(ctx, call)
  const at = (call as unknown as { arguments: readonly Node[] }).arguments.indexOf(lambda)
  if (ref?.placement !== "instance" || builtinRow(ref).facts.callbacks.find((flow) => flow.arg === at)?.params[position] !== "element") return false
  const list = operandNode(call, "receiver")
  return list !== undefined && yieldsTexts(ctx, list)
}

/** `type`, the checker's of a list that a match array gave, or of one that may be absent, with the elements that the list has. `undefined` for any other type. */
export function withItsTexts(ctx: LowerContext, type: TsirType): TsirType | undefined {
  if (type.k === "option") {
    const some = withItsTexts(ctx, type.some)
    return some === undefined ? undefined : { ...type, some }
  }
  const list = isTypeDiagnostic(type) ? type : presentType(ctx, type)
  return list.k === "array" && list.elem.k === "str" ? REGEXP_MATCH_ARRAY_TYPE : undefined
}

/** Does a form of the member `ref` give a list of the receiver's own elements? */
const keepsElements = (ref: BuiltinRef): boolean => builtinRow(ref).forms.some((form) => formById(form.id as FormId)?.unknownOperands === "kept")

/** Does the value of `node` come from a place that holds an `unknown` value, by what the program declares and the lowering bound,
 * whatever the checker narrowed it to: a local, a carrier field of a holder record (T-P0-79, by its name or by a key, T-P6-214),
 * an element or a tuple member (T-P6-173)? */
function readsUnknownValue(ctx: LowerContext, node: Node): boolean {
  const place = stripParens(node)
  switch (place.kind) {
    case SyntaxKind.Identifier: {
      const local = localOf(ctx, place)
      const held = local === undefined ? undefined : (carrierNameType(ctx, local) ?? declaredTypeOf(ctx, place))
      return held !== undefined && isUnknownType(held)
    }
    case SyntaxKind.PropertyAccessExpression:
      return carrierFieldDeclared(ctx, place)
    case SyntaxKind.ElementAccessExpression:
      return carrierFieldDeclared(ctx, place) || readsUnknownElement(ctx, place)
    default:
      return false
  }
}

/** Does `receiver` (the object of a member call or of an element read) yield a list of `unknown` values the checker types `any`
 * (T-P0-45)? A place that holds an `unknown` value ({@link readsUnknownValue}) narrowed to an array (`Array.isArray(v)`: `any[]`),
 * a local bound to such a list, `Object.values(v)` of such a place, or the elements a call keeps of such a list
 * (`v.filter(…)`, T-P6-215). A callback's unannotated parameter over them is the carrier, not `any`. Judged on the syntax and the
 * declared types, without lowering the receiver twice: a callback is lowered before the receiver of its call. */
function yieldsUnknownElements(ctx: LowerContext, receiver: Node): boolean {
  const list = stripParens(receiver)
  if (list.kind !== SyntaxKind.CallExpression) {
    const local = list.kind === SyntaxKind.Identifier ? localOf(ctx, list) : undefined
    return narrowedToAnyList(ctx, list) && ((local !== undefined && carrierNameType(ctx, local)?.k === "array") || readsUnknownValue(ctx, list))
  }
  const call = list as unknown as { expression: Node; arguments: readonly Node[] }
  const origin = resolveOrigin(ctx.adapter, ctx.program, call.expression)
  const ref = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined
  if (ref === undefined) return false
  if (ref.owner === "Object" && ref.member === "values" && ref.placement === "static") return call.arguments.length === 1 && readsUnknownValue(ctx, call.arguments[0]!)
  if (call.expression.kind !== SyntaxKind.PropertyAccessExpression || !keepsElements(ref)) return false
  return yieldsUnknownElements(ctx, (call.expression as unknown as { expression: Node }).expression)
}

/** The carrier for an unannotated callback parameter the checker types `any` because the callback is passed to a member
 * of a list of `unknown` values (`xs.some((x) => …)` after `Array.isArray(xs)`, T-P0-45); `undefined` otherwise. */
export function unknownCallbackParam(ctx: LowerContext, lambda: Node, parameter: { readonly type?: Node }): TsirType | undefined {
  if (parameter.type !== undefined) return undefined
  const call = lambda.parent
  if (call === undefined || call.kind !== SyntaxKind.CallExpression) return undefined
  const view = call as unknown as { expression: Node; arguments: readonly Node[] }
  if (!view.arguments.includes(lambda) || view.expression.kind !== SyntaxKind.PropertyAccessExpression) return undefined
  return yieldsUnknownElements(ctx, (view.expression as unknown as { expression: Node }).expression) ? UNKNOWN_TYPE : undefined
}
