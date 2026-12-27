import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { isNilType, isOptionType } from "../../types.ts"
import { READ_DEPTH, TEST_DEPTH } from "../costs.ts"
import { ev } from "../evaluation.ts"
import { storedType } from "../places.ts"
import { at } from "../run.ts"
import type { Run } from "../run.ts"
import { Fail } from "../stops.ts"
import { isNum, strictEquals } from "../values.ts"
import type { Frame, Scope, Value } from "../values.ts"

/** `===` and `!==`. */

/** An operand of `===`. Against a nil (`nil`) it is read where it is held, and a local or a constant declared at an option is the
 * option itself, whatever the checker narrowed it to but a nil (`expr.ts`, the `eq` form). */
function* compared(run: Run, e: TsirExpr, nil: boolean, scope: Scope, fr: Frame): Walk<Value> {
  const stored = nil && e.k === "var" && !isNilType(run.types.resolve(e.type)) ? storedType(run, e, scope) : undefined
  return yield* ev(run, stored !== undefined && isOptionType(run.types.resolve(stored)) ? { ...e, type: stored } : e, scope, fr, { held: nil })
}

export function* evalEq(run: Run, e: Extract<TsirExpr, { readonly k: "eq" }>, scope: Scope, fr: Frame): Walk<Value> {
  const nil = [e.l, e.r].some((side) => side.type.k === "null" || side.type.k === "undef")
  const l = yield* compared(run, e.l, nil, scope, fr)
  const r = yield* compared(run, e.r, nil, scope, fr)
  run.compares(l, r)
  run.defer([l, r].some((side) => typeof side === "string") ? READ_DEPTH : TEST_DEPTH)
  try {
    if (isNum(l) && isNum(r)) run.bind()
    const same = strictEquals(l, r)
    return e.negate ? !same : same
  } catch (error) {
    if (error instanceof Fail) throw new Fail(`${error.why} (at ${at(e)})`)
    throw error
  }
}
