import { idName } from "@ts-lean/tsir"
import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { checksResult } from "../../expr.ts"
import { callFunction, constantValue, functionValue } from "../calls.ts"
import { holds } from "../claims.ts"
import { question } from "../questions.ts"
import { ev } from "../evaluation.ts"
import { at } from "../run.ts"
import type { Run } from "../run.ts"
import { inSource } from "../../refusal.ts"
import { fail, Undecided } from "../stops.ts"
import { isFn, isNil } from "../values.ts"
import type { Frame, Held, Scope, Value } from "../values.ts"

/** The call of a function of the program. */

const resultChecked = question(checksResult, () => false)

export function* evalCall(run: Run, e: Extract<TsirExpr, { readonly k: "call" }>, scope: Scope, fr: Frame): Walk<Value> {
  const args: (readonly [Value, Held])[] = []
  for (const a of e.args) args.push(yield* run.apart(ev(run, a, scope, fr)))
  const callee = String(e.callee)
  let f: Value
  if (callee.startsWith("l:")) {
    const cell = scope.find(callee)
    if (cell === undefined) throw new Undecided(`the unknown local function ${inSource([callee])}`)
    f = cell.v
    if (isNil(f)) return fail("unsupported", `calling an absent function at ${at(e)}`)
  } else {
    const decl = run.program.declaration(callee)
    if (decl === undefined) throw new Undecided(`the unknown function \`${callee}\``)
    f = decl.kind === "function" ? functionValue(run, decl.node) : decl.kind === "constant" ? yield* constantValue(run, callee) : undefined
  }
  if (!isFn(f)) throw new Undecided(`a call of ${inSource([callee])}, which is not a function`)
  const result = yield* callFunction(run, f, args.map(([v]) => v), fr, args.map(([, held]) => held))
  // Judged only where the emission checks it, a type predicate having claimed another result: one given at `() => void` is dropped.
  if (resultChecked(run, scope, e) && !holds(run, result, e.type)) return fail("unsupported", `calling \`${idName(callee)}\` at ${at(e)} (a result of a type it does not have)`)
  return result
}
