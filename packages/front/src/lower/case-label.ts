import { lowerExpr } from "./context.ts"
import type { LowerContext } from "./context.ts"
import type { Node } from "../tsapi.ts"

export type LabelValue = string | number | boolean | null

/** What a `case` expression says: the value the IR compares the scrutinee with, or the reason it says none. */
export type CaseLabel = { readonly value: LabelValue } | { readonly refusal: string }

/** Case expressions must be literal values; anything else is a shape the IR's literal-match cannot represent.
 *
 * `case -1:` lowers to a prefix minus over the literal `1`, and JavaScript compares it with `===` like any literal, so a
 * minus over an INTEGER literal folds into the negative label (T-CHK-33, C09.33) and `-0` into the label 0 (`-0 === 0`).
 * The model compares an integer label with `JsNum` `==` (an `int` equals only the same `int`; `nan`, `frac` and the
 * infinities equal no `int`; the label 0 is compared with both zeros), which is `===` for every integer label, negative or not. A minus over anything else (a
 * constant, another minus, a sum) is not a literal; `NaN` and the infinities are names, not literals; a finite
 * non-integer is refused by name. */
export function caseLabel(ctx: LowerContext, node: Node): CaseLabel {
  const lowered = lowerExpr(ctx, node)
  if ("code" in lowered) return { refusal: NOT_A_LABEL }
  const negated = lowered.k === "num" && lowered.op === "neg" && lowered.args.length === 1
  const operand = negated ? lowered.args[0]! : lowered
  if (operand.k !== "lit") return { refusal: NOT_A_LABEL }
  const value = operand.value
  if (value === null || typeof value === "string" || typeof value === "boolean") return negated ? { refusal: NOT_A_LABEL } : { value }
  if (typeof value !== "number") return { refusal: NOT_A_LABEL }
  // The model does not compare two fractions: JsNum.strictEq fails `nonIntegral`.
  if (!Number.isInteger(value)) {
    return { refusal: "a fractional number label cannot be compared exactly by the model (it does not compute with fractions) — compare with an integer or restructure the switch" }
  }
  return { value: negated && value !== 0 ? -value : value }
}

const NOT_A_LABEL =
  "a switch case label must be a string, boolean, null or integer literal (an integer may be written with a leading `-` or `+`) — this one is a name or a computed value (`NaN`, `Infinity`, `undefined`, a constant, a cast, `~1`, `- -1`, `-(1 + 1)`); use an `if`/`else if` chain"
