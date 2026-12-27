import type { TsirExpr } from "@ts-lean/tsir"
import { canonicalModelId, isDateValueType } from "@ts-lean/tsir/builtins"
import type { Node } from "../../tsapi.ts"
import { lowerOpaqueCall } from "../call-flows.ts"
import type { LowerContext } from "../context.ts"
import type { Lowered } from "./lowered.ts"
import { isTypeDiagnostic } from "./type-facts.ts"

/* A `Date` operand of an operator that takes a number. */

/** The model of a `Date`'s number-hint coercion: the catalogue's `Date#valueOf` row (`lib:es/Date#valueOf`, T-P6-52). */
const DATE_VALUE_OF = canonicalModelId({ owner: "Date", member: "valueOf", placement: "instance" })

/** The number-hint coercion of a `Date` operand (T-P6-52, D-17 §5): unary `+` and `-`, the relational operators and
 * every arithmetic operator but binary `+` apply ToPrimitive with hint number (ECMA-262 §7.1.1, §7.1.4), which for a
 * `Date` calls `Date.prototype[@@toPrimitive]("number")` (§21.4.4.45), i.e. OrdinaryToPrimitive's `valueOf` first: under
 * realm.1 and realm.7 the intrinsic one, the time value. The operand becomes that `valueOf` call (the `Date.timeValue`
 * form), which carries the call's realm.7 reliance like any member call. Any other operand is returned unchanged. The
 * default and string hints (binary `+`, `==` with a primitive, a template literal, `String(d)`) stay refused where they
 * are judged. */
export function dateNumberHint(ctx: LowerContext, operand: TsirExpr, node: Node, operator: string): Lowered {
  if (isTypeDiagnostic(operand.type) || !isDateValueType(operand.type)) return operand
  return lowerOpaqueCall(ctx, { synthesized: `the number-hint coercion of a \`Date\` by ${operator}` }, { libCall: { model: DATE_VALUE_OF, form: "Date.timeValue", receiver: operand, args: [], type: { k: "num" } } }, node, operator)
}
