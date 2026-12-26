import { BIND_COST, BUILD_DEPTH } from "../costs.ts"
import type { Answer, ReferenceCall } from "./call.ts"
import { toUint32 } from "../numbers.ts"
import { fail, Undecided } from "../stops.ts"
import { arr, isArr, isNum } from "../values.ts"
import type { Value } from "../values.ts"

/** The rows of `TsLean.JsString` and of `TsLean.Json`. */

export function splitRow(call: ReferenceCall): Value {
  const s = call.receiver
  if (typeof s !== "string") throw new Undecided("`split` on a value that is not a string")
  const [sep, max] = call.args
  const limit = max === undefined ? 4294967295n : isNum(max) ? toUint32(max) : undefined
  if (limit === undefined) throw new Undecided("a `split` limit that is not a number")
  if (limit === 0n) return arr([])
  if (sep === undefined) return arr([s])
  call.run.read(s)
  call.run.read(sep)
  if (typeof sep !== "string") throw new Undecided("a `split` separator that is not a string")
  if (sep !== "") call.run.searches(s, sep, Number(limit))
  return arr(s.split(sep, Number(limit)))
}

export function stringAtRow(call: ReferenceCall): Value {
  const s = call.receiver
  if (typeof s !== "string") throw new Undecided("`at` on a value that is not a string")
  const i = call.args[0]
  if (!isNum(i)) throw new Undecided("an `at` index that is not a number")
  if (i.k === "frac") return fail("nonIntegral", `\`at(<a non-integral number>)\` at ${call.where}`)
  if (i.k === "pinf" || i.k === "ninf") return undefined
  const n = i.k === "nan" ? 0n : i.v
  call.run.read(s)
  const k = n < 0n ? BigInt(s.length) + n : n
  return k >= 0n && k < BigInt(s.length) ? s[Number(k)] : undefined
}

/** `JsString.trim`, `trimStart`, `trimEnd`: the white space of ECMA-262 §22.1.3.32, as `String.prototype.trim` strips it. */
export const trimRow = (member: "trim" | "trimStart" | "trimEnd"): Answer => (call) => {
  const s = call.receiver
  if (typeof s !== "string") throw new Undecided(`\`${member}\` on a value that is not a string`)
  call.run.read(s)
  return s[member]()
}

/** `TsLean.Json.stringify` (T-P5-06): a number is `toJsString`'s digits (NaN and the infinities `null`), a string
 * `QuoteJSONString` (the host's well-formed `JSON.stringify` of a string, ES2019), an absent value `null`, an array
 * or tuple its elements in order. The form admits no other value (`jsonStringifyRejection`). */
export function stringifyRow(call: ReferenceCall): Value {
  const encode = (v: Value, depth: number): string => {
    call.run.spend(BIND_COST)
    if (v === null || v === undefined) return "null"
    if (typeof v === "string") {
      call.run.read(v)
      return JSON.stringify(v)
    }
    if (typeof v === "boolean") return v ? "true" : "false"
    if (isNum(v)) return v.k === "nan" || v.k === "pinf" || v.k === "ninf" ? "null" : call.run.written(v, `\`JSON.stringify\` at ${call.where}`)
    if (isArr(v)) {
      const parts = v.a.map((x, i) => {
        call.run.note(depth + BUILD_DEPTH * (i + 1))
        return encode(x, depth + BUILD_DEPTH * (i + 1))
      })
      return `[${parts.join(",")}]`
    }
    throw new Undecided("`JSON.stringify` of a value that is not a number, string, boolean, null, array or tuple")
  }
  return encode(call.args[0], call.fr.depth)
}
