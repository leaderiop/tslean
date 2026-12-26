import type { TsirExpr } from "@ts-lean/tsir"
import { ev } from "../evaluation.ts"
import { branch, operates } from "./branches.ts"
import type { Run } from "../run.ts"
import type { Frame, Scope, Value } from "../values.ts"

/** `c ? a : b`. */

export function evalCond(run: Run, e: Extract<TsirExpr, { readonly k: "cond" }>, scope: Scope, fr: Frame): Value {
  const test = run.test(ev(run, e.test, scope, fr, { held: true }))
  return branch(run, test ? e.then : e.else, scope, fr, operates(e.then) || operates(e.else))
}
