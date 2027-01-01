import { frac, int, MAX_SAFE, NAN, NINF, PINF, signed } from "./numbers.ts"
import type { Num } from "./numbers.ts"
import { fail } from "./stops.ts"

/** `lean/TsLean/Global.lean` (T-P6-18): `parseInt`, `parseFloat` and `Number(s)` (`StringToNumber`) over the exact
 * decimal, mirrored definition by definition so the verdict is the one Lean's kernel reaches. The kernel computes a power of two
 * numerals natively up to an exponent of 2^24, and a power here has at most the exponent of the digits of one text, which `TEXT_BUDGET` bounds: none is
 * out of its reach. The digit and white-space scans read the whole argument, once (`Counters.read`). */

const OVERFLOW_BOUND = 2n ** 1024n
const POW2_1025 = 2n ** 1025n
const POW2_1074 = 2n ** 1074n
const POW2_1076 = 2n ** 1076n
const POW2_52 = 2n ** 52n

/** `JsNum.ofIntegral`. */
function ofIntegralM(neg: boolean, n: bigint, bound: bigint, what: string): Num {
  if (bound <= n) return neg ? NINF : PINF
  if (n <= MAX_SAFE) return signed(neg, neg ? -n : n)
  return fail("unsafeNumber", what)
}

/** `JsNum.ofDecimal`: `(−1)^neg · mant · 10^exp`. */
function ofDecimalM(neg: boolean, mant: bigint, exp: bigint, what: string): Num {
  if (mant === 0n) return signed(neg, 0n)
  const magnitude = BigInt(mant.toString().length) + exp
  if (magnitude <= -330n) return signed(neg, 0n)
  if (400n < magnitude) return neg ? NINF : PINF
  if (exp >= 0n) return ofIntegralM(neg, mant * 10n ** exp, OVERFLOW_BOUND, what)
  const d = 10n ** -exp
  const rem = mant % d
  if (rem === 0n) return ofIntegralM(neg, mant / d, OVERFLOW_BOUND, what)
  if (OVERFLOW_BOUND * d <= mant) return neg ? NINF : PINF
  if (mant * POW2_1076 <= d) return signed(neg, 0n)
  if (mant * POW2_1074 < d) return fail("unsupported", what)
  if (mant < (rem < d - rem ? rem : d - rem) * POW2_52) return frac(Number(`${neg ? "-" : ""}${mant}e${exp}`))
  if (MAX_SAFE * d < mant) return fail("unsafeNumber", what)
  return fail("unsupported", what)
}

/** `JsNum.digitIn`. */
function digitIn(radix: number, u: number): number | undefined {
  const v = u >= 48 && u <= 57 ? u - 48 : u >= 97 && u <= 122 ? u - 87 : u >= 65 && u <= 90 ? u - 55 : undefined
  return v !== undefined && v < radix ? v : undefined
}

/** `JsNum.digitsPrefix` from `from`: the value accumulated onto `acc`, the digit count, and where the rest starts. */
function digitsPrefix(radix: number, units: readonly number[], from: number, acc: bigint): { readonly value: bigint; readonly count: number; readonly rest: number } {
  let value = acc
  let i = from
  for (; i < units.length; i++) {
    const d = digitIn(radix, units[i]!)
    if (d === undefined) break
    value = value * BigInt(radix) + BigInt(d)
  }
  return { value, count: i - from, rest: i }
}

/** `JsNum.splitSign`: whether a leading `-` negates, and where the rest starts. */
const splitSign = (units: readonly number[], from: number): { readonly neg: boolean; readonly rest: number } =>
  units[from] === 45 ? { neg: true, rest: from + 1 } : units[from] === 43 ? { neg: false, rest: from + 1 } : { neg: false, rest: from }

const INFINITY_UNITS = [73, 110, 102, 105, 110, 105, 116, 121]
const infinityAt = (units: readonly number[], from: number): boolean => INFINITY_UNITS.every((u, i) => units[from + i] === u)
const unitsOf = (s: string): number[] => Array.from({ length: s.length }, (_, i) => s.charCodeAt(i))

/** `JsNum.decimalPrefix` from `from`: the mantissa, the decimal exponent and where the rest starts; `undefined` with no digit. */
function decimalPrefix(units: readonly number[], from: number): { readonly mant: bigint; readonly exp: bigint; readonly rest: number } | undefined {
  const ip = digitsPrefix(10, units, from, 0n)
  const fp = units[ip.rest] === 46 ? digitsPrefix(10, units, ip.rest + 1, ip.value) : { value: ip.value, count: 0, rest: ip.rest }
  if (ip.count + fp.count === 0) return undefined
  const exp0 = -BigInt(fp.count)
  const e = units[fp.rest]
  if (e !== 101 && e !== 69) return { mant: fp.value, exp: exp0, rest: fp.rest }
  const sign = splitSign(units, fp.rest + 1)
  const ev = digitsPrefix(10, units, sign.rest, 0n)
  if (ev.count === 0) return { mant: fp.value, exp: exp0, rest: fp.rest }
  return { mant: fp.value, exp: exp0 + (sign.neg ? -ev.value : ev.value), rest: ev.rest }
}

/** `JsNum.parseFloat`. */
export function parseFloatM(s: string, what: string): Num {
  const units = unitsOf(s.trimStart())
  const { neg, rest } = splitSign(units, 0)
  if (infinityAt(units, rest)) return neg ? NINF : PINF
  const dec = decimalPrefix(units, rest)
  return dec === undefined ? NAN : ofDecimalM(neg, dec.mant, dec.exp, what)
}

/** `JsNum.parseInt`, the radix read by `toInt32`. */
export function parseIntM(s: string, radix: Num | undefined, what: string): Num {
  const units = unitsOf(s.trimStart())
  const { neg, rest } = splitSign(units, 0)
  let r = 0n
  if (radix !== undefined) {
    if (radix.k === "frac") return fail("nonIntegral", what)
    if (radix.k === "int") {
      const unsigned = ((radix.v % 4294967296n) + 4294967296n) % 4294967296n
      r = unsigned < 2147483648n ? unsigned : unsigned - 4294967296n
    }
  }
  if (r !== 0n && (r < 2n || r > 36n)) return NAN
  let base = r === 0n ? 10 : Number(r)
  let from = rest
  if ((r === 0n || r === 16n) && units[rest] === 48 && (units[rest + 1] === 120 || units[rest + 1] === 88)) {
    base = 16
    from = rest + 2
  }
  const { value, count } = digitsPrefix(base, units, from, 0n)
  return count === 0 ? NAN : ofIntegralM(neg, value, POW2_1025, what)
}

/** `JsNum.nonDecimalAll`. */
function nonDecimalAll(radix: number, units: readonly number[], from: number, what: string): Num {
  const { value, count, rest } = digitsPrefix(radix, units, from, 0n)
  return count === 0 || rest !== units.length ? NAN : ofIntegralM(false, value, OVERFLOW_BOUND, what)
}

/** `JsNum.ofJsString` (`Number(s)`, ECMA-262 `StringToNumber`). */
export function stringToNumberM(s: string, what: string): Num {
  const units = unitsOf(s.trim())
  if (units.length === 0) return int(0n)
  const [z, x] = units
  if (units.length >= 2 && z === 48) {
    if (x === 120 || x === 88) return nonDecimalAll(16, units, 2, what)
    if (x === 111 || x === 79) return nonDecimalAll(8, units, 2, what)
    if (x === 98 || x === 66) return nonDecimalAll(2, units, 2, what)
  }
  const { neg, rest } = splitSign(units, 0)
  if (units.length - rest === INFINITY_UNITS.length && infinityAt(units, rest)) return neg ? NINF : PINF
  const dec = decimalPrefix(units, rest)
  return dec !== undefined && dec.rest === units.length ? ofDecimalM(neg, dec.mant, dec.exp, what) : NAN
}
