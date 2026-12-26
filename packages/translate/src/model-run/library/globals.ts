import { ARGUMENT_COST, ARGUMENT_DEPTH, BRANCH_DEPTH, KEEP_DEPTH, READ_DEPTH, SETTLED } from "../costs.ts"
import type { Answer, ReferenceCall } from "./call.ts"
import { parseFloatM, parseIntM, stringToNumberM } from "../number-text.ts"
import { extremum, int, pow } from "../numbers.ts"
import { Undecided } from "../stops.ts"
import { isNum } from "../values.ts"
import type { Value } from "../values.ts"

/** The rows of `Math`, of `Number` and of the global functions. */

// `parseInt`, `parseFloat`, `String`, `Number` and `Boolean` follow `lean/TsLean/Global.lean` (T-P6-18), row by row, including where it fails the model.

export const extremumRow = (max: boolean): Answer => (call) => {
  call.run.spend(ARGUMENT_COST * call.args.length)
  call.run.defer(ARGUMENT_DEPTH * (call.args.length - 1))
  return extremum(call.nums(), max)
}

export function powRow(call: ReferenceCall): Value {
  const [a, b] = call.nums()
  return pow(a!, b!)
}

export const isFiniteRow: Answer = (call) => {
  const a = call.num1()
  return a.k === "int" || a.k === "frac"
}

export const isNaNRow: Answer = (call) => call.num1().k === "nan"

export function parseIntRow(call: ReferenceCall): Value {
  const [s, radix] = call.args
  if (typeof s !== "string") throw new Undecided("`parseInt` of a value that is not a string")
  if (radix !== undefined && !isNum(radix)) throw new Undecided("a `parseInt` radix that is not a number")
  call.run.parsed(s)
  return parseIntM(s, radix, `\`parseInt\` at ${call.where}`)
}

export function parseFloatRow(call: ReferenceCall): Value {
  const s = call.args[0]
  if (typeof s !== "string") throw new Undecided("`parseFloat` of a value that is not a string")
  call.run.parsed(s)
  return parseFloatM(s, `\`parseFloat\` at ${call.where}`)
}

export function toStringRow(call: ReferenceCall): Value {
  const a = call.args[0]
  call.run.defer(isNum(a) ? SETTLED : typeof a === "boolean" ? READ_DEPTH : KEEP_DEPTH)
  if (typeof a === "string") return a
  if (typeof a === "boolean") return a ? "true" : "false"
  if (isNum(a)) return call.run.written(a, `\`String\` at ${call.where}`)
  throw new Undecided("`String` of a value that is not a number, a string or a boolean")
}

export function toNumberRow(call: ReferenceCall): Value {
  const a = call.args[0]
  call.run.defer(typeof a === "string" ? SETTLED : typeof a === "boolean" ? BRANCH_DEPTH : KEEP_DEPTH)
  if (typeof a === "string") {
    call.run.parsed(a)
    return stringToNumberM(a, `\`Number\` at ${call.where}`)
  }
  if (typeof a === "boolean") return int(a ? 1n : 0n)
  if (isNum(a)) return a
  throw new Undecided("`Number` of a value that is not a number, a string or a boolean")
}

export function toBooleanRow(call: ReferenceCall): Value {
  const a = call.args[0]
  if (typeof a === "string" || typeof a === "boolean" || isNum(a)) return call.run.test(a)
  throw new Undecided("`Boolean` of a value that is not a number, a string or a boolean")
}
