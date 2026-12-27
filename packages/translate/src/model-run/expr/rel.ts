import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { PARSE_COST, READ_DEPTH } from "../costs.ts"
import { ev } from "../evaluation.ts"
import { stringToNumberM } from "../number-text.ts"
import { order, showNum } from "../numbers.ts"
import type { Num } from "../numbers.ts"
import { at } from "../run.ts"
import type { Run } from "../run.ts"
import { Fail, Undecided } from "../stops.ts"
import { isNum } from "../values.ts"
import type { Frame, Scope, Value } from "../values.ts"

/** A relational comparison with a text. */

export function* evalRel(run: Run, e: Extract<TsirExpr, { readonly k: "rel" }>, scope: Scope, fr: Frame): Walk<Value> {
  // T-P6-20, `emitRel`: two strings by UTF-16 code units (JavaScript's own string `<`), otherwise both through
  // `JsNum.ofJsString` (StringToNumber) and the number order of `JsNum.lt` / `le`.
  const l = yield* ev(run, e.l, scope, fr)
  const r = yield* ev(run, e.r, scope, fr)
  const [a, b] = e.op === "gt" || e.op === "ge" ? [r, l] : [l, r]
  const strict = e.op === "lt" || e.op === "gt"
  run.compares(a, b)
  run.defer(READ_DEPTH)
  if (typeof a === "string" && typeof b === "string") return strict ? a < b : a <= b
  run.bind()
  const toNum = (v: Value): Num => {
    if (typeof v === "string") {
      run.spend(PARSE_COST * v.length)
      return stringToNumberM(v, `ToNumeric of a string at ${at(e)}`)
    }
    if (isNum(v)) return v
    throw new Undecided("a relational comparison of a value that is neither a string nor a number")
  }
  const x = toNum(a)
  const y = toNum(b)
  const shown = e.op === "lt" ? `${showNum(x)} < ${showNum(y)}` : e.op === "le" ? `${showNum(x)} <= ${showNum(y)}` : e.op === "gt" ? `${showNum(y)} > ${showNum(x)}` : `${showNum(y)} >= ${showNum(x)}`
  try {
    return order(x, y, strict, `\`${shown}\``)
  } catch (error) {
    if (error instanceof Fail) throw new Fail(`${error.why} (at ${at(e)})`)
    throw error
  }
}
