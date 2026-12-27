import { UNKNOWN_TYPE, isUnknownType } from "@ts-lean/tsir"
import type { ArrayItem, TsirType } from "@ts-lean/tsir"
import { builtinRefOfOrigin } from "@ts-lean/tsir/builtins"
import { resolveOrigin } from "../../origin.ts"
import { SyntaxKind } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import type { LowerContext } from "../context.ts"
import { contextualType } from "./demanded-type.ts"
import { typeAt, typeResolverOf } from "./lowered.ts"
import type { TypeAt } from "./lowered.ts"
import { childOf } from "./syntax.ts"

/* The entries given to `Object.fromEntries`, whose type the call and its position fix. */

/** The type of the empty literal `[]` that is the argument of `Object.fromEntries` (T-P6-46): the checker types it
 * `never[]`, and its contextual type is the lib's `Iterable<readonly [PropertyKey, T]>`, neither of them a TSIR type. The
 * call's own result fixes the element: a string-keyed plain object of value `V` (`Record<string, V>`, its `T` inferred
 * from the call's context) is built from `[string, V]` pairs, so the literal is the empty list of them. `undefined` for
 * every other literal, and for a call whose result is no such object (its `T` unfixed: `any` or `never`, refused at the
 * call by the mapper). The callee is the library's own `Object.fromEntries`, by resolved origin, never by spelling. */
export function fromEntriesLiteralType(ctx: LowerContext, node: Node): TsirType | undefined {
  if ((node as unknown as { elements: readonly Node[] }).elements.length !== 0) return undefined
  let at: Node = node
  while (at.parent !== undefined && at.parent.kind === SyntaxKind.ParenthesizedExpression) at = at.parent
  const call = at.parent
  if (call === undefined || call.kind !== SyntaxKind.CallExpression) return undefined
  const view = call as unknown as { expression: Node; arguments: readonly Node[] }
  if (view.arguments.length !== 1 || view.arguments[0] !== at) return undefined
  const origin = resolveOrigin(ctx.adapter, ctx.program, view.expression)
  const ref = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined
  if (ref === undefined || ref.owner !== "Object" || ref.member !== "fromEntries" || ref.placement !== "static") return undefined
  const typed = emptyFromEntriesUnknownType(ctx, call) ?? typeAt(ctx, call)
  if (!("type" in typed)) return undefined
  const result = typeResolverOf(ctx).resolve(typed.type)
  if (result.k !== "map" || result.plain !== true) return undefined
  return { k: "array", elem: { k: "tuple", elems: [{ k: "str" }, result.value], readonly: false }, readonly: false }
}

/** The plain object of `unknown` values (`Record<string, unknown>`) of `Object.fromEntries([])` whose context takes an
 * `unknown` value (T-P6-74): `(): unknown => Object.fromEntries([])`, `[key, Object.fromEntries([])]` in a
 * `readonly [string, unknown]` slot. The checker infers the call's `T` as `never` (`{ [k: string]: never }`, no TSIR type),
 * yet the call builds the empty plain object whatever `T` is (ECMA-262 §20.1.2.7 over no entry: OrdinaryObjectCreate of
 * %Object.prototype%, no own key), so it is typed as the empty plain object of the carrier, which the one conversion point
 * (`convert.ts#plan`) widens to `TsLean.Unknown.obj []` exactly as it widens any `Record<string, unknown>` in an `unknown`
 * slot. `undefined` for every other call: another callee (by resolved origin, never by spelling), an argument that is not
 * the empty literal, a call the checker types (its own `T`), and a call with no context or another one (T-P6-46's
 * `noContext` row stays TSL-E116). */
export function emptyFromEntriesUnknownType(ctx: LowerContext, call: Node): TypeAt | undefined {
  if (call.kind !== SyntaxKind.CallExpression) return undefined
  const view = call as unknown as { expression: Node; arguments: readonly Node[] }
  if (view.arguments.length !== 1) return undefined
  let arg: Node = view.arguments[0]!
  while (arg.kind === SyntaxKind.ParenthesizedExpression) arg = childOf(arg, 0)
  if (arg.kind !== SyntaxKind.ArrayLiteralExpression || (arg as unknown as { elements: readonly Node[] }).elements.length !== 0) return undefined
  const origin = resolveOrigin(ctx.adapter, ctx.program, view.expression)
  const ref = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined
  if (ref === undefined || ref.owner !== "Object" || ref.member !== "fromEntries" || ref.placement !== "static") return undefined
  if ("type" in typeAt(ctx, call)) return undefined
  let site: Node = call
  while (site.parent !== undefined && site.parent.kind === SyntaxKind.ParenthesizedExpression) site = site.parent
  const contextual = contextualType(ctx, site)
  if (contextual === undefined || !isUnknownType(contextual)) return undefined
  return { type: { k: "map", key: { k: "str" }, value: UNKNOWN_TYPE, plain: true } }
}

/** The type of a tuple literal holding `Object.fromEntries([])` in an `unknown` slot (T-P6-74:
 * `starOne ? [key, Object.fromEntries([])] : undefined` at a `readonly [string, unknown] | undefined` result): under that
 * context the checker infers the call's `T` as `any`, so the literal's own type holds `any` (TSL-E100) although no value
 * of it does. The literal is typed by what it IS, the tuple of its lowered items' types ({@link
 * emptyFromEntriesUnknownType} types the call as the empty plain object of the carrier), and its flow site converts it to
 * the slot's type at the one conversion point, as for a checker-typed `[key, record]`. `undefined` for every other literal:
 * a spread, or no item that is such a call (a literal whose `any` comes from elsewhere keeps its TSL-E100). */
export function emptyFromEntriesTupleType(ctx: LowerContext, elements: readonly Node[], items: readonly ArrayItem[]): TsirType | undefined {
  if (items.some((item) => item.k !== "item")) return undefined
  const isEmptyFromEntries = (element: Node): boolean => {
    let at = element
    while (at.kind === SyntaxKind.ParenthesizedExpression) at = childOf(at, 0)
    return emptyFromEntriesUnknownType(ctx, at) !== undefined
  }
  if (!elements.some(isEmptyFromEntries)) return undefined
  return { k: "tuple", elems: items.map((item) => item.value.type), readonly: false }
}
