import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { ev } from "../evaluation.ts"
import type { Run } from "../run.ts"
import type { Frame, Scope, Value } from "../values.ts"

/** `!`. */

export function* evalNot(run: Run, e: Extract<TsirExpr, { readonly k: "not" }>, scope: Scope, fr: Frame): Walk<Value> {
  const negated = !run.test(yield* ev(run, e.arg, scope, fr, { held: true }))
  run.defer(2)
  return negated
}
