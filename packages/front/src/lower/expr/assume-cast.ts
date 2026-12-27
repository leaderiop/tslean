import { isDateValueType } from "@ts-lean/tsir/builtins"
import { certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { mapType } from "../../types.ts"
import { freshAssumption, refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { isConstAssertion } from "./demanded-type.ts"
import { LANDED } from "./landing.ts"
import { lowerExpr } from "./lower.ts"
import { ctxSpan, deferredType, isDiagnostic, typeAtHandle } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { declaredRead, placeReadType } from "./narrowing.ts"
import { holdsPrimitiveOnly, isTypeDiagnostic, mayHoldDate, optionPayload } from "./type-facts.ts"

/* Type assertions and `!`. */

export function lowerAsCast(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { expression: Node; type: Node }
  const inner = lowerExpr(ctx, view.expression)
  if (isDiagnostic(inner)) return inner
  // `[x] as const`, `x` an `unknown` value: the literal has the type of the place it lands at, which does not read the one the
  // assertion names (T-P6-218).
  if (LANDED.has(inner) && isConstAssertion(ctx, node)) return inner
  const declaredCast = certain(() => ctx.adapter.typeAt(view.type))
  if (declaredCast === undefined) {
    return refuseExpr(ctx, "TSL-E214", view.type, "cast target has no checker type")
  }
  const cast = mapType(ctx.types, declaredCast, view.type, 0)
  const mapped = deferredType("code" in cast ? { refusal: cast } : { type: cast })
  // T-P6-52 (realm.7, spec 007 §10): a cast never makes a `Date` of something else. Realm assumption 7 speaks of ES-lib
  // `Date` values by origin only; a value of another type asserted to be one has no [[DateValue]] slot the model could
  // read (`Object.create(Date.prototype).getTime()` throws a TypeError), so the flow is refused like a non-record value
  // flowing into a declared record (T-P3-15, `TSL-E305`). The source is judged with its `undefined`/`null` side removed.
  // T-P6-57: nor of a `string | Date` out of a value that is neither a primitive nor already typed with that `Date`.
  const intoDate = !isTypeDiagnostic(mapped) && isDateValueType(optionPayload(mapped)) && !isTypeDiagnostic(inner.type) && !isDateValueType(optionPayload(inner.type))
  if (intoDate || (mayHoldDate(ctx, mapped) && !mayHoldDate(ctx, inner.type) && !holdsPrimitiveOnly(ctx, inner.type))) {
    return refuseExpr(ctx, "TSL-E305", node, "a cast into `Date` of a value that is not a `Date`: realm assumption 7 speaks of ES-lib `Date` values only (spec 007 §10)")
  }
  const assumption = freshAssumption(ctx, node, "cast", "`as` cast recorded for TSL-S4")
  return { k: "assumeCast", arg: inner, to: mapped, assumption, type: mapped, span: ctxSpan(ctx, node) }
}

export function lowerNonNull(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { expression: Node }
  const inner = lowerExpr(ctx, view.expression)
  if (isDiagnostic(inner)) return inner
  const assumption = freshAssumption(ctx, node, "nonNull", "`!` non-null assertion recorded for TSL-S4")
  const nonNull = mapType(ctx.types, typeAtHandle(ctx, node), node, 0)
  const mapped = placeReadType(ctx, node, "code" in nonNull ? { refusal: nonNull } : { type: nonNull }, isTypeDiagnostic(inner.type) ? undefined : declaredRead(inner.type, false))
  return {
    k: "assumeCast",
    arg: inner,
    to: mapped,
    assumption,
    type: mapped,
    span: ctxSpan(ctx, node),
  }
}
