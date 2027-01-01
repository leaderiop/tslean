import type { TsirType } from "@ts-lean/tsir"
import { awaitedContextualType } from "../../adapters/async.ts"
import { holdsOpenRecord } from "../../ownership/exact.ts"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { declarations, mapType } from "../../types.ts"
import type { CheckerType } from "../../types.ts"
import type { LowerContext } from "../context.ts"
import { anyGivenBack, callAtItsPlace, demandedOfCallback, fixedByItsPlace } from "./callback-place.ts"
import { typeAt } from "./lowered.ts"
import type { TypeAt } from "./lowered.ts"
import { childOf, isPartOfValue, useOf } from "./syntax.ts"
import { isTypeDiagnostic } from "./type-facts.ts"
import { same } from "../syntax-shape.ts"

/* The type the position of an expression demands, by the checker's context. */

/** Is the value of the expression `node` read by nothing: a statement of its own, or the initializer or the update of a `for`? */
export function isDiscarded(ctx: LowerContext, node: Node): boolean {
  const { site, parent } = useOf(ctx, node)
  if (parent?.kind === SyntaxKind.ExpressionStatement) return true
  if (parent?.kind !== SyntaxKind.ForStatement) return false
  const { condition } = parent as unknown as { readonly condition?: Node }
  return condition === undefined || !same(condition, site)
}

/** The expression whose contextual type is the type the literal `node` lands at: `node` itself, or the parentheses and
 * `satisfies` around it (`satisfies` only checks: its operand lands where the whole expression does). `undefined` when the
 * checker's contextual type of the literal is not where it lands: below a `satisfies` or an `as const` the enclosing value
 * keeps the literal's own type (`{ a: { k: n } } satisfies { a: Record<string, number> }` is typed `{ a: { k: number } }`). */
export function demandingSite(ctx: LowerContext, node: Node): Node | undefined {
  const parentOf = (at: Node): Node | undefined => certain(() => ctx.adapter.parentOf(at))
  let site = node
  let parent = parentOf(site)
  while (parent !== undefined && (parent.kind === SyntaxKind.ParenthesizedExpression || parent.kind === SyntaxKind.SatisfiesExpression)) {
    site = parent
    parent = parentOf(site)
  }
  for (; parent !== undefined; parent = parentOf(parent)) {
    if (parent.kind === SyntaxKind.ReturnStatement) {
      // The function that returns it; a declaration or a method is no part of an expression, and is climbed to the module.
      while (parent !== undefined && parent.kind !== SyntaxKind.ArrowFunction && parent.kind !== SyntaxKind.FunctionExpression) parent = parentOf(parent)
      if (parent === undefined) return site
    }
    if ((parent.kind === SyntaxKind.SatisfiesExpression && !satisfiesItsPlace(ctx, parent)) || isConstAssertion(ctx, parent)) return undefined
    if (!isPartOfValue(parent)) return site
  }
  return site
}

/** Does the `satisfies` expression `node` name the type of the place it lands at (`box({ v: { n: 1 } } satisfies Box)`)? The
 * contextual types below it are then those of the place. */
function satisfiesItsPlace(ctx: LowerContext, node: Node): boolean {
  const demanded = checkerContextualType(ctx, node)
  const named = checkerContextualType(ctx, childOf(node, 0))
  return demanded !== undefined && named !== undefined && ctx.adapter.typeId(demanded) === ctx.adapter.typeId(named)
}

/** `x as const`, `<const>x`: `x` does not land at the type the assertion names (for `x as T`, `x` lands at `T`). */
export function isConstAssertion(ctx: LowerContext, node: Node): boolean {
  if (node.kind !== SyntaxKind.AsExpression && node.kind !== SyntaxKind.TypeAssertionExpression) return false
  const view = node as unknown as { readonly expression: Node; readonly type: Node }
  const demanded = checkerContextualType(ctx, view.expression)
  const asserted = certain(() => ctx.adapter.typeAt(view.type))
  return demanded === undefined || asserted === undefined || ctx.adapter.typeId(demanded) !== ctx.adapter.typeId(asserted)
}

/** The checker's contextual type of an expression, unmapped; below a call that takes its type from its callback, what the place of the
 * call demands there ({@link demandedOfCallback}). */
export function checkerContextualType(ctx: LowerContext, node: Node): CheckerType | undefined {
  return demandedOfCallback(ctx, node, (call) => checkerContextualType(ctx, call)) ?? certain(() => ctx.adapter.contextualType(node))
}

/** {@link fixedByItsPlace}, by the contextual type of the call. */
export const typeArgumentAtItsPlace = (ctx: LowerContext, call: Node, index: number): ReturnType<typeof fixedByItsPlace> => fixedByItsPlace(ctx, call, index, (at) => checkerContextualType(ctx, at))

/** {@link anyGivenBack}, by the contextual type of the call. */
export const anyOfCallback = (ctx: LowerContext, call: Node, index: number): CheckerType | undefined => anyGivenBack(ctx, call, index, (at) => checkerContextualType(ctx, at))

/** The type of a call that the checker types by its callback, when the place of the call demands one ({@link callAtItsPlace}). */
export function callTypeAtItsPlace(ctx: LowerContext, call: Node): TypeAt | undefined {
  const type = callAtItsPlace(ctx, call, (at) => checkerContextualType(ctx, at))
  return type === undefined ? undefined : { type }
}

/** The mapped contextual type of an expression (declared return type,
 * parameter type, annotation), when it maps without a diagnostic. */
export function contextualType(ctx: LowerContext, node: Node): TsirType | undefined {
  const contextual = checkerContextualType(ctx, node)
  if (contextual === undefined) return undefined
  const mapped = mapType(ctx.types, contextual, node, 0)
  if (!isTypeDiagnostic(mapped)) return mapped
  // Inside an async function a returned value is contextually `T | PromiseLike<T>`: the type it demands is `T` (the
  // async adapter, T-P5-05).
  const awaited = awaitedContextualType(ctx, contextual)
  if (awaited === undefined) return undefined
  const value = mapType(ctx.types, awaited, node, 0)
  return isTypeDiagnostic(value) ? undefined : value
}

/** The type at which an expression that builds its value from others (a conditional, a list) is lowered:
 * the checker's, unless that is, or holds, records with no tag (T-P6-160), which here only the checker's inference wrote. The
 * value then has the type its context demands, when there is one: `c ? a : b` returned as `{ x?: number; y?: number }` is each
 * arm at that record, where the open record of the two arms would not say which of the fields the value's type declares; and
 * `[c ? a : b, 1]` is the tuple its context names. `demanded` is the part of the context's type that the expression builds. */
export function builtTypeAt(ctx: LowerContext, node: Node, demanded: (context: TsirType | undefined) => TsirType | undefined): TypeAt {
  const typed = typeAt(ctx, node)
  if (!("type" in typed) || !holdsOpenRecord(typed.type, declarations(ctx.types))) return typed
  const type = demanded(contextualType(ctx, node))
  return type === undefined ? typed : { type }
}
