import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { inAppendOrder } from "../../expr/flat-chains.ts"
import { concatenated } from "../../literal-size.ts"
import { DEFER_DEPTH, READ_DEPTH } from "../costs.ts"
import { ev } from "../evaluation.ts"
import { showNum } from "../numbers.ts"
import { at } from "../run.ts"
import type { Run } from "../run.ts"
import { Undecided } from "../stops.ts"
import { isNum } from "../values.ts"
import type { Frame, Scope, Value } from "../values.ts"

/** A concatenation of texts. */

/** A part, or what some of them are joined to, and how many operations nest in its term. */
interface Joined { readonly text: string; readonly levels: number }

export function* evalStrConcat(run: Run, e: Extract<TsirExpr, { readonly k: "strConcat" }>, scope: Scope, fr: Frame): Walk<Value> {
  const texts: Joined[] = []
  for (const part of concatenated(e)) {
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
    texts.push({ text, levels: 0 })
  }
  if (texts.length === 0) return ""
  const { text, levels } = inAppendOrder(texts, (l, r) => ({ text: run.join(l.text, r.text), levels: Math.max(l.levels, r.levels) + 1 }))
  // A level is put off on the ones below it.
  run.defer(DEFER_DEPTH * Math.max(levels, 1))
  return text
}
