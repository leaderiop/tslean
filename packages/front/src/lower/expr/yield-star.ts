import { lowerYieldStar } from "../../adapters/effect.ts"
import type { Node } from "../../tsapi.ts"
import { refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { lowerExpr } from "./lower.ts"
import { isDiagnostic } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"

/* `yield*` in a generator block. */

/** `yield* e` of a generator block, and the two forms of the same kind that are refused: a bare `yield` and a tagged template. */
export function lowerYield(ctx: LowerContext, node: Node): Lowered {
  // The static declarations collide YieldExpression and TaggedTemplate
  // Expression; the node itself tells them apart: a tagged template has a
  // `tag` (T-P5-02 — the earlier backtick test took `yield* f(`…`)`, a
  // yield whose operand holds a template literal, for a tagged template).
  if ((node as unknown as { tag?: unknown }).tag !== undefined) {
    return refuseExpr(ctx, "TSL-E206", node, "tagged template literal")
  }
  // `yield*` lowers to yieldStar and is legal only inside generator
  // bodies owned by a registered block owner (gen.ts); bare yield
  // refuses with TSL-E252.
  const yieldView = node as unknown as { asteriskToken?: unknown; expression?: Node }
  if (yieldView.asteriskToken === undefined || yieldView.expression === undefined) {
    return refuseExpr(ctx, "TSL-E252", node, "bare `yield` is outside v0 generator blocks")
  }
  const arg = lowerExpr(ctx, yieldView.expression)
  if (isDiagnostic(arg)) return arg
  // The Effect adapter types the bound value by the operand's success
  // channel and checks its channels against the block's (T-P5-02).
  return lowerYieldStar(ctx, node, arg)
}
