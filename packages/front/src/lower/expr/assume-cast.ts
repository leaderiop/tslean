import { isDateValueType } from "@ts-lean/tsir/builtins"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { mapType } from "../../types.ts"
import { freshAssumption, lowerExpr, refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { isConstAssertion } from "./demanded-type.ts"
import { LANDED } from "./landing.ts"
import { ctxSpan, deferredType, isDiagnostic, typeAtHandle } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { declaredRead, placeReadType } from "./narrowing.ts"
import { holdsPrimitiveOnly, isTypeDiagnostic, mayHoldDate, optionPayload } from "./type-facts.ts"

/* Type assertions and `!`. */

/** What the entry of a cast assumes of the program: a sentence that a program can make false (T-P6-311). */
const CAST_NOTE = "the value is assumed to be of the type that the `as` here gives it: nothing checks it, neither the compiler nor the program when it runs"
/** `as const` asserts nothing: the literal has the type of what is written there. */
const CONST_NOTE = "no assumption, a note: `as const` gives the value the type of what is written there"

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
  const assumption = freshAssumption(ctx, node, "cast", isConstAssertion(ctx, node) ? CONST_NOTE : CAST_NOTE)
  return { k: "assumeCast", arg: inner, to: mapped, assumption, type: mapped, span: ctxSpan(ctx, node) }
}

export function lowerNonNull(ctx: LowerContext, node: Node): Lowered {
  const operand = underNonNull(node)
  const inner = lowerExpr(ctx, operand)
  if (isDiagnostic(inner)) return inner
  const assumption = freshAssumption(ctx, node, "nonNull", "the value before the `!` is assumed to be neither `null` nor `undefined`: nothing checks it, neither the compiler nor the program when it runs")
  const nonNull = mapType(ctx.types, typeAtHandle(ctx, node), node, 0)
  const mapped = placeReadType(ctx, node, "code" in nonNull ? { refusal: nonNull } : { type: nonNull }, isTypeDiagnostic(inner.type) ? undefined : declaredRead(inner.type, false))
  const asserted = (arg: TsirExpr, to: TsirType): TsirExpr => ({ k: "assumeCast", arg, to, assumption, type: to, span: ctxSpan(ctx, node) })
  // `f?.(x)!.c`: the call is lowered to its two paths (`shortCircuitOptionalCall`), and the `!` is of the value of the call, not of the
  // `undefined` where there is no function to call (T-P6-308).
  if (inner.k === "cond" && !isTypeDiagnostic(mapped) && mapped.k === "option" && isOptionalCall(operand)) {
    return { ...inner, else: asserted(inner.else, mapped.some), type: mapped }
  }
  // `TABLE?.[k]!.c`: the read is a choice between the members of the literal (`literalUnionKeyedRead`), and the `!` is of each of them.
  if (inner.k === "cond" && !isTypeDiagnostic(mapped) && mapped.k === "option" && operand.kind === SyntaxKind.ElementAccessExpression) {
    const ofMembers = (read: TsirExpr): TsirExpr =>
      read.k === "cond" ? { ...read, then: ofMembers(read.then), else: ofMembers(read.else), type: mapped } : read.k === "field" ? asserted(read, mapped) : read
    return ofMembers(inner)
  }
  return asserted(inner, mapped)
}

/** Is `node` a call with a `?.` of its own (`f?.(x)`)? */
const isOptionalCall = (node: Node): boolean => node.kind === SyntaxKind.CallExpression && (node as unknown as { readonly questionDotToken?: unknown }).questionDotToken !== undefined

/** What a `!` is of: two in a row (`x!!`) claim what one does. */
function underNonNull(node: Node): Node {
  const { expression } = node as unknown as { readonly expression: Node }
  return expression.kind === SyntaxKind.NonNullExpression ? underNonNull(expression) : expression
}
