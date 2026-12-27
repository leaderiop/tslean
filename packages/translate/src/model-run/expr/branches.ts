import { exprParts } from "@ts-lean/tsir"
import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { BLOCK_DEPTH, BRANCH_DEPTH } from "../costs.ts"
import { ev } from "../evaluation.ts"
import type { Run } from "../run.ts"
import type { Frame, Held, Scope, Value } from "../values.ts"
import type { ConversionOverride } from "../../emission.ts"

/** The branch a short-circuit form takes, and what its test puts off. */

/** Does the emission of `e` surely do a monadic operation where it is evaluated? Arithmetic does; a call may be of a pure function, and
 * a lambda is only stored. */
export function operates(e: TsirExpr): boolean {
  if (e.k === "num") return true
  return e.k !== "lambda" && exprParts(e).some((part) => !Array.isArray(part) && operates(part as TsirExpr))
}

/** The branch `e` of a short-circuit form, whose test is the value in hand; `bound`: see {@link choose}. */
export function* branch(run: Run, e: TsirExpr, scope: Scope, fr: Frame, bound: boolean, use: ConversionOverride = {}): Walk<Value> {
  const inner: Frame = { depth: fr.depth + BLOCK_DEPTH }
  run.note(inner.depth)
  const [v, own] = yield* run.apart(ev(run, e, scope, inner, use))
  choose(run, own, bound)
  return v
}

/** The value of a short-circuit form is one of depth `own`, and what its test put off is in hand. Where a branch does an operation,
 * taken or not, the emission binds the form (`bound`, `emission.ts#conditionalBinding`) and the kernel tests to go on; else the choice is
 * put off with the test, also when the test itself is an operation. */
export function choose(run: Run, own: Held, bound: boolean): void {
  const tested = run.held()
  run.hold(own)
  if (bound) return
  run.deferred = Math.max(run.deferred, tested.deferred, tested.unread)
  run.defer(BRANCH_DEPTH)
}
