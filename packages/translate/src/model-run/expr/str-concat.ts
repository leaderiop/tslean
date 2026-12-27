import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { DEFER_DEPTH, READ_DEPTH } from "../costs.ts"
import { ev } from "../evaluation.ts"
import { showNum } from "../numbers.ts"
import { at } from "../run.ts"
import type { Run } from "../run.ts"
import { Undecided } from "../stops.ts"
import { isNum } from "../values.ts"
import type { Frame, Scope, Value } from "../values.ts"

/** A concatenation of texts. */

export function* evalStrConcat(run: Run, e: Extract<TsirExpr, { readonly k: "strConcat" }>, scope: Scope, fr: Frame): Walk<Value> {
  // The emission's own order (`expr.ts`): the parts are appended from the left, each to all of those before it.
  let out = ""
  for (const part of e.parts) {
    const v = yield* ev(run, part, scope, fr)
    // Another value is a choice of texts, each read from its Lean literal.
    if (typeof v !== "string" && !isNum(v)) run.defer(READ_DEPTH)
    let text: string
    if (typeof v === "string") text = v
    else if (isNum(v)) {
      run.bind()
      text = run.written(v, `converting ${showNum(v)} to a string at ${at(part)}`)
    } else if (typeof v === "boolean") text = v ? "true" : "false"
    else if (v === undefined) text = "undefined"
    else if (v === null) text = "null"
    else if (typeof v === "object" && v.k === "big") text = v.v.toString()
    else throw new Undecided("a string concatenation of an object")
    out = run.join(out, text)
  }
  run.defer(DEFER_DEPTH)
  return out
}
