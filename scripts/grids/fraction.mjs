// The value of a fraction, EL-COMP-006 §1 (T-P6-680): `JsNum.ofRatio` is binary64 rounding, half to even, and the text of a fraction on the
// wire is read back as the same double, by `TslValue.fractionOfText` and by JavaScript.
//
// Every quotient is given to Node as the text of an exact decimal (`p / 2^k` is `p * 5^k * 10^-k`), so that `Number` rounds once, as the model does.
import { below } from "../../tests/support/random.ts"
import { fractionLiteral } from "../lib/fraction-literal.mjs"
import { fractionText } from "../../packages/tsir/src/fraction.ts"

const lit = (v) => (Object.is(v, -0) ? ".negZero" : Number.isInteger(v) ? `.int (${BigInt(v)})` : fractionLiteral(v))

/** `[why, p, k]`: `p / 2^k`. */
const HALVES = [
  ["one half", 1n, 1],
  ["a tie below an even last place: down", 2n ** 53n + 1n, 54],
  ["a tie above an odd last place: up", 2n ** 53n + 3n, 54],
  ["just past a tie", (2n ** 53n + 1n) * 2n ** 60n + 1n, 114],
  ["just before a tie", (2n ** 53n + 3n) * 2n ** 60n - 1n, 114],
  ["a tie that rounds up to a power of two, and is an integer", 2n ** 54n - 1n, 54],
  ["the largest fraction", 2n ** 53n - 1n, 1],
  ["between the largest fraction and 2^52: an integer", 2n ** 54n - 1n, 2],
  ["the smallest normal number", 1n, 1022],
  ["the largest subnormal number", 2n ** 52n - 1n, 1074],
  ["between the two, a tie", 2n ** 53n - 1n, 1075],
  ["the smallest number", 1n, 1074],
  ["half of the smallest number, a tie to zero", 1n, 1075],
  ["just past half of the smallest number", 2n ** 60n + 1n, 1135],
  ["one and a half of the smallest number, a tie up", 3n, 1075],
  ["two and a half of the smallest number, a tie down", 5n, 1075],
  ["a quarter of the smallest number", 1n, 1076],
]
/** `[p, e]`: `p * 10^-e`, as a literal is written. */
const DECIMALS = [
  [1n, 1], [2n, 1], [3n, 1], [30000000000000004n, 17], [1000000000000000055n, 19], [15n, 1], [225n, 2], [5n, 324], [3n, 324], [2n, 324],
  [22250738585072014n, 324], [22250738585072011n, 324], [45035996273704955n, 1], [45035996273704957n, 1], [90071992547409915n, 2], [1n, 7], [123456789n, 15],
]
/** Quotients as `JsNum.div` gives them. */
const QUOTIENTS = [[1, 3], [2, 3], [200, 7], [10, 4], [1, 9007199254740991], [9007199254740991, 2], [9007199254740991, 9007199254740990], [9007199254740990, 9007199254740991], [9007199254740989, 4]]

function generate() {
  const next = below(680)
  /** A whole number of 1 to `most` decimal digits. */
  const whole = (most) => BigInt(Array.from({ length: 1 + next(most) }, () => next(9) + 1).join(""))
  const guards = []
  const texts = new Map()
  const row = (why, a, b, value) => {
    for (const negative of [false, true]) {
      const v = negative ? -value : value
      guards.push(`#guard JsNum.ofRatio ${negative} (${a}) (${b}) = ${lit(v)} -- ${negative ? "-" : ""}${why}: ${Object.is(v, -0) ? "-0" : v}`)
      if (!Number.isInteger(v)) texts.set(String(v), v)
    }
  }
  guards.push("-- a quotient by a power of two: ties, the two ends of the range, subnormal numbers")
  for (const [why, p, k] of HALVES) row(why, p, `2 ^ ${k}`, Number(`${p * 5n ** BigInt(k)}e-${k}`))
  guards.push("-- a decimal, as a literal is written")
  for (const [p, e] of DECIMALS) row(`${p}e-${e}`, p, `10 ^ ${e}`, Number(`${p}e-${e}`))
  guards.push("-- a quotient of two safe integers")
  for (const [a, b] of QUOTIENTS) row(`${a} / ${b}`, a, b, a / b)
  guards.push("-- random decimals and quotients, the same ones in every run")
  for (let i = 0; i < 60; i += 1) {
    const [p, e] = [whole(18), next(342)]
    const text = `${p}e-${e}`
    if (Number(text) < 2 ** 53) row(text, p, `10 ^ ${e}`, Number(text))
    const [a, b] = [Number(whole(16)), Number(whole(16))]
    if (Math.max(a, b) < 2 ** 53) row(`${a} / ${b}`, a, b, a / b)
  }
  guards.push("-- the text of a value on the wire, and JavaScript's own text of it")
  for (const [text, v] of texts) {
    if (Number(fractionText(v)) !== v) throw new Error(`grid consistency: ${fractionText(v)} is not ${v}`)
    const f = fractionLiteral(v).slice(".frac ".length)
    guards.push(`#guard TslValue.fractionText ${f} = "${fractionText(v)}" && TslValue.fractionOfText "${text}" = some ${f} && TslValue.fractionOfText "${fractionText(v)}" = some ${f}`)
  }
  guards.push("-- a text that names no fraction")
  for (const text of ["", "1", "1.0", "10e-1", "0", "-0", "0.0", "NaN", "Infinity", "1e999", "0x1.8", " 0.5", "0.5 ", "1.5.2", "+0.5", "4503599627370496.25"]) guards.push(`#guard TslValue.fractionOfText ${JSON.stringify(text)} = none`)
  return { title: "GridFraction", imports: ["import TsLean.Num", "import TsLean.Value"], intro: ["The value of a fraction: `JsNum.ofRatio` beside Node's own rounding, and its text on the wire.", "Every expected value is computed by Node at generation time."], guards }
}

export { generate }
