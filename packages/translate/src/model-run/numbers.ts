import { Fail, fail } from "./stops.ts"

/** The numeric model (lean/TsLean/Num.lean, EL-COMP-006). */

/** A modelled `number`: `int` is an integral value (not restricted to safe integers), `frac` any finite non-integral value,
 * which arithmetic and order refuse, `nan`, `pinf`, `ninf`. -0 (`JsNum.negZero`) is the `int` 0 with `minus`: an operation does with it what it does with 0,
 * but for the sign of its result (proven of each in `lean/TsLean/Tests/MinusZero.lean`), so a place that reads only `v` is right. */
export type Num =
  | { readonly k: "int"; readonly v: bigint; readonly minus?: true }
  | { readonly k: "frac"; readonly v: number }
  | { readonly k: "nan" }
  | { readonly k: "pinf" }
  | { readonly k: "ninf" }

export const frac = (v: number): Num => ({ k: "frac", v })
export const NAN: Num = { k: "nan" }
export const PINF: Num = { k: "pinf" }
export const NINF: Num = { k: "ninf" }
export const int = (v: bigint): Num => ({ k: "int", v })
const MINUS_ZERO: Num = { k: "int", v: 0n, minus: true }
/** `JsNum.signed`: a zero of an operation whose exact result is negative is -0. */
export const signed = (negative: boolean, v: bigint): Num => (negative && v === 0n ? MINUS_ZERO : int(v))
type Int = Extract<Num, { readonly k: "int" }>
const negative = (a: Int): boolean => a.v < 0n || a.minus === true
export const MAX_SAFE = 9007199254740991n
const safeInt = (i: bigint): boolean => i >= -MAX_SAFE && i <= MAX_SAFE

/** The number a JavaScript number literal is in the model (`print.ts#leanNumLiteral`). */
export function numberOf(value: number): Num {
  if (Number.isNaN(value)) return NAN
  if (value === Infinity) return PINF
  if (value === -Infinity) return NINF
  if (!Number.isInteger(value)) return frac(value)
  return signed(Object.is(value, -0), BigInt(value))
}

export const showNum = (n: Num): string => {
  switch (n.k) {
    case "int": return n.minus === true ? "-0" : n.v.toString()
    case "frac": return "<a non-integral number>"
    case "nan": return "NaN"
    case "pinf": return "Infinity"
    case "ninf": return "-Infinity"
  }
}

export const flip = (a: Num): Num => (a.k === "int" ? signed(!negative(a), -a.v) : a.k === "frac" ? frac(-a.v) : a.k === "nan" ? NAN : a.k === "pinf" ? NINF : PINF)

export function add(a: Num, b: Num): Num {
  if (a.k === "nan" || b.k === "nan") return NAN
  if ((a.k === "pinf" && b.k === "ninf") || (a.k === "ninf" && b.k === "pinf")) return NAN
  if (a.k === "pinf" || b.k === "pinf") return PINF
  if (a.k === "ninf" || b.k === "ninf") return NINF
  if (a.k === "int" && b.k === "int") {
    if (safeInt(a.v) && safeInt(b.v) && safeInt(a.v + b.v)) return signed(a.minus === true && b.minus === true, a.v + b.v)
    return fail("unsafeNumber", `\`${a.v} + ${b.v}\``)
  }
  return fail("nonIntegral", `\`${showNum(a)} + ${showNum(b)}\``)
}

export function sub(a: Num, b: Num): Num {
  try {
    return add(a, flip(b))
  } catch (error) {
    if (error instanceof Fail) throw new Fail(error.why.replace(/`[^`]*`/, `\`${showNum(a)} - ${showNum(b)}\``))
    throw error
  }
}

export function mul(a: Num, b: Num): Num {
  if (a.k === "nan" || b.k === "nan") return NAN
  if (a.k === "int" && b.k === "int") {
    if (safeInt(a.v) && safeInt(b.v) && safeInt(a.v * b.v)) return signed(negative(a) !== negative(b), a.v * b.v)
    return fail("unsafeNumber", `\`${a.v} * ${b.v}\``)
  }
  const infinity = (x: Num): boolean => x.k === "pinf" || x.k === "ninf"
  if (a.k === "int" && infinity(b)) return a.v === 0n ? NAN : (a.v > 0n) === (b.k === "pinf") ? PINF : NINF
  if (b.k === "int" && infinity(a)) return b.v === 0n ? NAN : (b.v > 0n) === (a.k === "pinf") ? PINF : NINF
  if (infinity(a) && infinity(b)) return a.k === b.k ? PINF : NINF
  if (a.k === "frac" && b.k === "int" && b.v === 0n) return signed((a.v < 0) !== negative(b), 0n)
  if (b.k === "frac" && a.k === "int" && a.v === 0n) return signed((b.v < 0) !== negative(a), 0n)
  return fail("nonIntegral", `\`${showNum(a)} * ${showNum(b)}\``)
}

/** The shared row of `div`, `floorDiv` and `truncDiv` for the non-integer operands; `null`: both are ints. */
function divInfinite(a: Num, b: Num, what: string): Num | null {
  if (a.k === "nan" || b.k === "nan") return NAN
  if (a.k === "int" && b.k === "int") return null
  const infinity = (x: Num): boolean => x.k === "pinf" || x.k === "ninf"
  if (infinity(a) && infinity(b)) return NAN
  if (infinity(a) && b.k === "int") return negative(b) === (a.k === "ninf") ? PINF : NINF
  if (a.k === "int" && infinity(b)) return signed(negative(a) !== (b.k === "ninf"), 0n)
  return fail("nonIntegral", what)
}

export function div(a: Num, b: Num): Num {
  const what = `\`${showNum(a)} / ${showNum(b)}\``
  const other = divInfinite(a, b, what)
  if (other !== null) return other
  const { v: i } = a as Int
  const { v: j } = b as Int
  const minus = negative(a as Int) !== negative(b as Int)
  if (!safeInt(i) || !safeInt(j)) return fail("unsafeNumber", what)
  if (j === 0n) return i === 0n ? NAN : minus ? NINF : PINF
  return i % j === 0n ? signed(minus, i / j) : frac(Number(i) / Number(j))
}

export function floorDiv(a: Num, b: Num): Num {
  const what = `\`Math.floor(${showNum(a)} / ${showNum(b)})\``
  const other = divInfinite(a, b, what)
  if (other !== null) return other
  const { v: i } = a as Int
  const { v: j } = b as Int
  const minus = negative(a as Int) !== negative(b as Int)
  if (!safeInt(i) || !safeInt(j)) return fail("unsafeNumber", what)
  if (j === 0n) return i === 0n ? NAN : minus ? NINF : PINF
  const q = i / j
  return signed(minus, (i % j !== 0n) && ((i < 0n) !== (j < 0n)) ? q - 1n : q)
}

function truncDiv(a: Num, b: Num): Num {
  const what = `\`Math.trunc(${showNum(a)} / ${showNum(b)})\``
  const other = divInfinite(a, b, what)
  if (other !== null) return other
  const { v: i } = a as Int
  const { v: j } = b as Int
  const minus = negative(a as Int) !== negative(b as Int)
  if (!safeInt(i) || !safeInt(j)) return fail("unsafeNumber", what)
  if (j === 0n) return i === 0n ? NAN : minus ? NINF : PINF
  return signed(minus, i / j)
}

export function mod(a: Num, b: Num): Num {
  if (a.k === "nan" || b.k === "nan") return NAN
  if (a.k === "int" && b.k === "int") return b.v === 0n ? NAN : signed(negative(a), a.v % b.v)
  if (a.k === "pinf" || a.k === "ninf") return NAN
  if (a.k === "int" && (b.k === "pinf" || b.k === "ninf")) return a
  return fail("nonIntegral", `\`${showNum(a)} % ${showNum(b)}\``)
}

/** `a ** b`: `JsNum.pow` (Num.lean, T-P0-62), the exact special-value steps of Number::exponentiate and the exact safe
 * powers; a fraction fails `nonIntegral`, an unsafe power `unsupported`. */
export function pow(a: Num, b: Num): Num {
  const what = `\`${showNum(a)} ** ${showNum(b)}\``
  if (b.k === "nan") return NAN
  if (b.k === "int") {
    const j = b.v
    if (j === 0n) return int(1n)
    const even = j % 2n === 0n
    switch (a.k) {
      case "nan": return NAN
      case "frac": return fail("nonIntegral", what)
      case "pinf": return j > 0n ? PINF : int(0n)
      case "ninf": return j > 0n ? (even ? PINF : NINF) : signed(!even, 0n)
      case "int": {
        const i = a.v
        if (i === 1n) return int(1n)
        if (i === -1n) return int(even ? 1n : -1n)
        if (i === 0n) return j > 0n ? signed(!even && negative(a), 0n) : even || !negative(a) ? PINF : NINF
        if (j < 0n) return fail("nonIntegral", what)
        if (safeInt(i) && j < 53n) {
          const exact = i ** j
          return safeInt(exact) ? int(exact) : fail("unsupported", what)
        }
        return fail("unsupported", what)
      }
    }
  }
  if (a.k === "nan") return NAN
  if (a.k === "frac") return fail("nonIntegral", what)
  if (a.k === "int") {
    const i = a.v
    if (b.k === "frac") return i === 1n ? int(1n) : i < 0n ? NAN : i !== 0n ? fail("nonIntegral", what) : b.v < 0 ? PINF : int(0n)
    if (b.k === "pinf") return i === 0n ? int(0n) : i === 1n || i === -1n ? NAN : PINF
    return i === 0n ? PINF : i === 1n || i === -1n ? NAN : int(0n)
  }
  if (b.k === "frac") return fail("nonIntegral", what)
  return b.k === "pinf" ? PINF : int(0n)
}

/** `lt` and `le` share their table; `strict` is `<`. */
export function order(a: Num, b: Num, strict: boolean, what: string): boolean {
  if (a.k === "nan" || b.k === "nan") return false
  if (a.k === "frac" && b.k === "pinf") return true
  if (a.k === "frac" && b.k === "ninf") return false
  if (a.k === "pinf" && b.k === "frac") return false
  if (a.k === "ninf" && b.k === "frac") return true
  if (a.k === "frac" || b.k === "frac") return fail("nonIntegral", what)
  if (a.k === "int" && b.k === "int") return strict ? a.v < b.v : a.v <= b.v
  if (a.k === "ninf") return strict ? b.k !== "ninf" : true
  if (a.k === "pinf") return strict ? false : b.k === "pinf"
  return b.k === "pinf" ? true : false
}

export function strictEq(a: Num, b: Num): boolean {
  if (a.k === "nan" || b.k === "nan") return false
  if (a.k === "frac" && b.k === "frac") return fail("nonIntegral", `\`${showNum(a)} === ${showNum(b)}\``)
  if (a.k === "frac" || b.k === "frac") return false
  if (a.k === "int" && b.k === "int") return a.v === b.v
  return a.k === b.k
}

/** SameValueZero on numbers (`Array.sameValueZeroNumM`). */
export const sameValueZero = (a: Num, b: Num): boolean => (a.k === "nan" && b.k === "nan" ? true : strictEq(a, b))

export function toJsString(a: Num, what: string): string {
  switch (a.k) {
    case "int": return safeInt(a.v) ? a.v.toString() : fail("unsafeNumber", what)
    case "frac": return fail("nonIntegral", what)
    case "nan": return "NaN"
    case "pinf": return "Infinity"
    case "ninf": return "-Infinity"
  }
}

/** `roundingLike`: `floor`, `ceil`, `trunc`, `round`. */
export function rounding(a: Num, name: string): Num {
  if (a.k === "frac") return fail("nonIntegral", `\`Math.${name}(${showNum(a)})\``)
  return a
}

export function sign(a: Num): Num {
  switch (a.k) {
    case "int": return a.v === 0n ? a : int(a.v > 0n ? 1n : -1n)
    case "frac": return fail("nonIntegral", "`Math.sign(<a non-integral number>)`")
    case "nan": return NAN
    case "pinf": return int(1n)
    case "ninf": return int(-1n)
  }
}

export function abs(a: Num): Num {
  switch (a.k) {
    case "int": return int(a.v >= 0n ? a.v : -a.v)
    case "frac": return frac(Math.abs(a.v))
    case "nan": return NAN
    default: return PINF
  }
}

/** `Math.max` / `Math.min`: NaN wins, then a non-integral number fails, then the fold over ints and infinities. */
export function extremum(numbers: readonly Num[], max: boolean): Num {
  if (numbers.some((n) => n.k === "nan")) return NAN
  if (numbers.some((n) => n.k === "frac")) return fail("nonIntegral", `\`Math.${max ? "max" : "min"}(…)\` over a non-integral number`)
  let acc: Num = max ? NINF : PINF
  for (const n of numbers) {
    if (max) {
      if (n.k === "pinf") acc = PINF
      else if (acc.k === "pinf") continue
      else if (n.k === "ninf") continue
      else if (acc.k === "ninf") acc = n
      else if (acc.k === "int" && n.k === "int") acc = acc.v < n.v || (acc.v === n.v && negative(acc)) ? n : acc
    } else {
      if (n.k === "ninf") acc = NINF
      else if (acc.k === "ninf") continue
      else if (n.k === "pinf") continue
      else if (acc.k === "pinf") acc = n
      else if (acc.k === "int" && n.k === "int") acc = n.v < acc.v || (acc.v === n.v && negative(n)) ? n : acc
    }
  }
  return acc
}

/** `ToUint32` of a number (`JsNum.toUint32`), used by `split`'s limit. */
export function toUint32(a: Num): bigint {
  switch (a.k) {
    case "int": return ((a.v % 4294967296n) + 4294967296n) % 4294967296n
    case "frac": return fail("nonIntegral", "`ToUint32(<a non-integral number>)`")
    default: return 0n
  }
}
