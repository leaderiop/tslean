import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { ev } from "../evaluation.ts"
import { branch, operates } from "./branches.ts"
import type { Run } from "../run.ts"
import type { Frame, Scope, Value } from "../values.ts"

/** `c ? a : b`. */

export function* evalCond(run: Run, e: Extract<TsirExpr, { readonly k: "cond" }>, scope: Scope, fr: Frame): Walk<Value> {
  const test = run.test(yield* ev(run, e.test, scope, fr, { held: true }))
  return yield* branch(run, test ? e.then : e.else, scope, fr, operates(e.then) || operates(e.else))
}
