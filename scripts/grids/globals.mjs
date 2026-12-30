// Node-derived grid for `TsLean.Global` (EL-COMP-006 §5, T-P6-18): the ES global functions `parseInt`,
// `parseFloat`, `isNaN`, `isFinite` and the primitive conversions `String(x)`, `Number(x)`, `Boolean(x)`.
//
// Every expected value is computed by the real JavaScript function in Node, then encoded into the JsNum vocabulary
// with the normative rows of `spec/components/006-jsnum-semantics.md`: NaN and the infinities by name, a safe integer
// as `int`, an unsafe integer as the model failure `unsafeNumber` (ADR-EL-008), any other finite number as `frac`.
// Where the model deliberately fails although Node has a value (a decimal whose rounding lands on an integer or on
// zero: the model does not round), the row names the failure AND a consistency assertion checks that the JavaScript
// side justifies it, so both sides of every row are checked (the pattern of `num.mjs`).
//
// Strings are encoded through their UTF-16 code units (`charCodeAt`), so lone surrogates, non-BMP characters and
// every white-space code unit are first-class grid values.

import { fractionLiteral } from "../lib/fraction-literal.mjs"

const check = (condition, message) => {
  if (!condition) throw new Error(`grid consistency: ${message}`)
}

// Adversarial strings: white space (the ECMA-262 WhiteSpace + LineTerminator set, U+200B is NOT white space, U+FEFF
// is), signs, radix prefixes, trailing junk, exponents, `Infinity` spellings, non-ASCII digits, non-BMP and lone
// surrogates, the safe-integer boundary, overflow and underflow.
const STRINGS = [
  "", " ", "0", "-0", "+0", "00012", "0.0", "-0.0", " -0 ", "-0abc", "-0x0", "-0e5", "-.0", "-1e-400", "1e-400", "-", "-00",
  "12", "-12", "+12", "--12", "+-12", "  12abc", "12 ", "\t\n\u000B\u000C\r 12", " 12", "　12", "﻿12", "​12", "12 ", " 12 ",
  "0x1f", "0X1F", "-0x1f", "0x", "0xg", "0b101", "0B1", "0o17", "0O17", "0O8",
  "1e3", "1E3", "1e", "1e+", "1e-3", "1e-0", "12e1", "1.25e1", "0.5e1", ".5", "5.", ".", "-.5", ".e1", "1.5", "-1.5", "1.2.3", "4.5", "0.1", "1e-7",
  "Infinity", "-Infinity", "+Infinity", "infinity", "Infinityx", " Infinity ", "-Infinityx",
  "1_000", "١٢", "\u{1F600}", "\uD800", "12\u{1F600}", "zz", "Z", "abc", "10", "11", "777", "ff", "101",
  "9007199254740991", "-9007199254740991", "9007199254740992", "9007199254740993", "1e21", "123456789012345678901234567890",
  "1e308", "1.7976931348623158e308", "1e400", "-1e400", "1e1000000000000", "9".repeat(310), "1".repeat(309),
  "1e-400", "1e-324", "1e-1000000000000", "0.30000000000000004",
  "0.99999999999999999999", "1.0000000000000001", "2e-324", "3e-324",
  "12.0", "12.50e1", "0x1fz", "0b102", "2" + "0".repeat(308), "2" + "0".repeat(308) + ".5", "9007199254740993.5",
  // the digit ranges of `digitIn` (`0`–`9`, `a`–`z`, `A`–`Z`) at each end, and the code unit just outside each end
  "09azAZ", "/1", ":1", "`1", "{1", "@1", "[1",
]

/** The decimal `2^-k` exactly, as its `5^k` digits and a decimal exponent. */
const pow2Neg = (k) => `${5n ** BigInt(k)}e-${k}`

// The boundaries of `JsNum.ofDecimal` (and `ofIntegral`), each with a value at the boundary and on each side of it;
// read by `parseInt` (radix absent), `parseFloat` and `Number(s)` only (they are long, and the radix loop adds nothing):
// - the frac margin `mant < min(rem, d - rem) * 2^52`: `900719925474099.2` is exactly at it (`2 * 2^52 = mant`, so not
//   frac), the `.3` / `.7` rows at `2*10^15` are past it (the ratio `mant / min` lies in `(2^52, 2^53)`), the `.4` row and
//   the rows at `10^15` are inside it (ratio in `(2^51, 2^52)`); `.7` reads the `d - rem` arm;
// - the magnitude `decimalLength mant + exp`: `<= -330` is zero without a power (`1e-332`, `1e-331` at -331, -330;
//   `1e-330` at -329 computes `10^330`), `400 <` is an infinity without a power (`1e400` at 401; `1e399`, `1e398` at
//   400, 399 compute `10^399`, `10^398`);
// - the overflow bound `2^1024` (`ofIntegral`, and `overflowBound * d <= mant`): `2^1024` itself and `2^1024 + 0.5`
//   are infinities, `2^1024 - 1` and `2^1024 - 0.5` unsafe integers or values (`UNSAFE_ROUNDED`);
//   the same bound through an integral decimal with a fraction of zeros (`2^1024.0`, `(2^1024 - 1).0`) and through a
//   `0x` literal of `Number` (`0x1` and 256 zeros is `2^1024`, 256 `f`s is `2^1024 - 1`);
// - the `parseInt` bound `2^1025`: `2^1025` is an infinity, `2^1025 - 1` and `2^1024` unsafe (`PARSE_INT_UNSAFE`);
// - the zero bound `mant * 2^1076 <= d` (`2^-1076` itself is zero, `2e-324` above it is not) and the subnormal bound
//   `mant * 2^1074 < d` (`2^-1074` itself is frac, `3e-324` below it fails);
// - the unsafe bound `MAX_SAFE * d < mant` of a non-integral decimal: `9007199254740991.5` is past it,
//   `9007199254740990.5` is not (its rounding lands on an integer).
const TWO_1024 = 2n ** 1024n
const TWO_1025 = 2n ** 1025n
const BOUNDARY_STRINGS = [
  "900719925474099.2", "900719925474099.4", "2000000000000000.3", "2000000000000000.7", "1000000000000000.3", "1000000000000000.7",
  "1e-332", "1e-331", "1e-330", "1e398", "1e399",
  `${TWO_1024}`, `${TWO_1024 - 1n}`, `${TWO_1024}.5`, `${TWO_1024 - 1n}.5`, `${TWO_1025}`, `${TWO_1025 - 1n}`,
  `${TWO_1024}.0`, `${TWO_1024 - 1n}.0`, `0x1${"0".repeat(256)}`, `0x${"f".repeat(256)}`,
  pow2Neg(1076), pow2Neg(1074),
  "9007199254740991.5", "9007199254740990.5",
]

// The decimal rows the model fails on purpose although Node has a value: the exact decimal is not an integer, and the
// double Node produced is an integer (its rounding landed on one) or the least subnormal (its rounding may land on zero).
const ROUNDING_FAILURES = new Map([
  ["0.99999999999999999999", "unsupported"],
  ["1.0000000000000001", "unsupported"],
  ["2e-324", "unsupported"],
  ["3e-324", "unsupported"],
  ["9007199254740990.5", "unsupported"],
])

// The decimals the model fails `unsupported` although Node's double is not an integer: the exact value lies within
// `value * 2^-52` of its nearest integer, inside the latitude `RoundMVResult` (a truncation after the 20th significant
// digit) and the round to nearest (relative error up to `2^-53`) leave, so the model does not decide that the double
// misses the integer. The frac margin of `JsNum.ofDecimal` (`mant < min(rem, d - rem) * 2^52`) is the boundary.
const FRAC_MARGIN_FAILURES = new Set(["900719925474099.2", "2000000000000000.3", "2000000000000000.7"])

const justifyFracMargin = (s, v) => {
  const m = /^([0-9]+)\.([0-9]+)$/.exec(s)
  check(m !== null, `${JSON.stringify(s)}: a frac-margin failure needs a plain decimal with a fraction`)
  const d = 10n ** BigInt(m[2].length)
  const mant = BigInt(m[1] + m[2])
  const rem = mant % d
  const near = rem < d - rem ? rem : d - rem
  check(rem !== 0n && mant >= near * 2n ** 52n, `${s}: a frac-margin failure needs the distance to the nearest integer to be at most value * 2^-52`)
  check(mant <= 9007199254740991n * d, `${s}: past the safe range the model fails unsafeNumber instead`)
  check(Number.isFinite(v) && !Number.isInteger(v), `${s} = ${v}: a frac-margin failure is one where Node's double is not an integer`)
}

// The decimals below `2^1024` that Node rounds up to Infinity (from `2^1024 - 2^970` on): the model never rounds an
// unsafe value (ADR-EL-008), so it fails `unsafeNumber`; it declares an infinity only from `2^1024` on.
// (A `0x` literal is read by `Number` only: `parseFloat` stops at the `x` and reads `0`.)
const UNSAFE_ROUNDED = new Set([`${TWO_1024 - 1n}`, `${TWO_1024 - 1n}.5`, `${TWO_1024 - 1n}.0`, `0x${"f".repeat(256)}`])
const unsafeRounded = (s, reader) => UNSAFE_ROUNDED.has(s) && (reader === "Number" || !/^0[xX]/.test(s))

/** The integer a string starts with: a `0x` literal's hexadecimal digits, or the leading decimal digits. */
const leadingInteger = (s) => (/^0[xX]/.test(s) ? BigInt(`0x${/^0[xX]([0-9a-fA-F]+)/.exec(s)[1]}`) : BigInt(/^[0-9]+/.exec(s)[0]))

const justifyUnsafeRounded = (s, v) => {
  const value = leadingInteger(s)
  check(v === Infinity && value > 9007199254740991n && value < TWO_1024, `${s.length} units: an unsafe-rounded override needs Node's Infinity for an unsafe value below 2^1024`)
}

const justifyRoundingFailure = (s, v) => {
  check(/^[0-9.e-]+$/.test(s) && /[.e]/.test(s), `${JSON.stringify(s)}: a rounding failure needs a decimal with a fraction or a negative exponent`)
  check(Number.isInteger(v) || v === 5e-324, `${JSON.stringify(s)} = ${v}: a rounding failure needs Node to land on an integer or the least subnormal`)
}

// `parseInt` past `2^1024` but below `2^1025`: Node answers Infinity, the model fails `unsafeNumber`. ECMA-262 §19.2.5
// step 16 lets an implementation approximate the value for a radix outside {2, 4, 8, 10, 16, 32} (and past 20 decimal
// digits), so the model declares an infinity only from `2^1025` on, where every approximation is one.
const PARSE_INT_UNSAFE = new Set([
  "2" + "0".repeat(308), "2" + "0".repeat(308) + ".5", `${TWO_1024}`, `${TWO_1024 - 1n}`, `${TWO_1024}.5`, `${TWO_1024 - 1n}.5`,
  `${TWO_1025 - 1n}`, `${TWO_1024}.0`, `${TWO_1024 - 1n}.0`, `0x1${"0".repeat(256)}`, `0x${"f".repeat(256)}`,
])

/** Whether `parseInt` reads a radix as decimal: absent, or `ToInt32(radix)` (`radix | 0`) is 0 or 10. */
const decimalRadix = (radix) => radix === undefined || (radix | 0) === 0 || (radix | 0) === 10

const justifyParseIntUnsafe = (s, radix, v) => {
  const value = leadingInteger(s)
  check(decimalRadix(radix), `${s.length} digits, radix ${radix}: the unsafe override is for a decimal reading`)
  check(v === Infinity && value > 9007199254740991n && value < TWO_1025, `${s.length} digits: the unsafe override needs Node's Infinity for an unsafe value below 2^1025`)
}

const RADIXES = [
  { js: undefined, lean: "none" },
  { js: 10, lean: "(some (.int 10))" },
  { js: 16, lean: "(some (.int 16))" },
  { js: 2, lean: "(some (.int 2))" },
  { js: 8, lean: "(some (.int 8))" },
  { js: 36, lean: "(some (.int 36))" },
  { js: 0, lean: "(some (.int 0))" },
  { js: -0, lean: "(some .negZero)" },
  { js: 1, lean: "(some (.int 1))" },
  { js: 37, lean: "(some (.int 37))" },
  { js: -16, lean: "(some (.int (-16)))" },
  { js: 4294967312, lean: "(some (.int 4294967312))" },
  { js: NaN, lean: "(some .nan)" },
  { js: Infinity, lean: "(some .posInf)" },
  { js: 16.5, lean: `(some (${fractionLiteral(16.5)}))` },
]

const NUMBERS = [0, -0, 1, -7, 255, 2 ** 53 - 1, -(2 ** 53 - 1), 2 ** 53, 1e21, 1.5, -0.25, NaN, Infinity, -Infinity]

function kindOf(v) {
  if (Number.isNaN(v)) return "nan"
  if (v === Infinity) return "posInf"
  if (v === -Infinity) return "negInf"
  if (Number.isInteger(v)) return "int"
  return "frac"
}

function lit(v) {
  if (Object.is(v, -0)) return ".negZero"
  switch (kindOf(v)) {
    case "nan": return ".nan"
    case "posInf": return ".posInf"
    case "negInf": return ".negInf"
    case "frac": return `(${fractionLiteral(v)})`
    case "int": return `(.int (${BigInt(v)}))`
  }
}

const fail = (reason) => `some (.error (.model .${reason}))`

/** A JavaScript number result as the model's expected `JsResult` (an unsafe integer is the `unsafeNumber` failure). */
function okOrUnsafe(v) {
  if (kindOf(v) === "int" && !Number.isSafeInteger(v)) return fail("unsafeNumber")
  return `some (.ok ${lit(v)})`
}

const units = (s) => `(JsString.ofUnits #[${Array.from({ length: s.length }, (_, i) => s.charCodeAt(i)).join(", ")}])`
/** A comment-safe rendering of a grid string: printable ASCII as is, every other code unit as `\\uXXXX`. */
const show = (s) => {
  const text = s.length > 40 ? `${s.slice(0, 12)}...(${s.length} units)` : s
  return `"${Array.from({ length: text.length }, (_, i) => {
    const c = text.charCodeAt(i)
    return c >= 0x20 && c <= 0x7e && c !== 0x22 && c !== 0x5c ? text[i] : `\\u${c.toString(16).padStart(4, "0")}`
  }).join("")}"`
}

function decimalExpected(s, v, reader) {
  if (FRAC_MARGIN_FAILURES.has(s)) {
    justifyFracMargin(s, v)
    return fail("unsupported")
  }
  if (unsafeRounded(s, reader)) {
    justifyUnsafeRounded(s, v)
    return fail("unsafeNumber")
  }
  const reason = ROUNDING_FAILURES.get(s)
  if (reason === undefined) return okOrUnsafe(v)
  justifyRoundingFailure(s, v)
  return fail(reason)
}

export function generate() {
  const guards = []
  guards.push("-- parseInt(s, radix) — ECMA-262 §19.2.5")
  for (const s of [...STRINGS, ...BOUNDARY_STRINGS]) {
    for (const radix of STRINGS.includes(s) ? RADIXES : RADIXES.slice(0, 1)) {
      const v = radix.js === undefined ? parseInt(s) : parseInt(s, radix.js)
      let expected
      if (radix.js !== undefined && Number.isFinite(radix.js) && !Number.isInteger(radix.js)) {
        // ToInt32 truncates a fractional radix; the model does not and fails.
        check(Number.isFinite(radix.js) && !Number.isInteger(radix.js), `radix ${radix.js} should be fractional`)
        expected = fail("nonIntegral")
      } else if (PARSE_INT_UNSAFE.has(s) && decimalRadix(radix.js)) {
        justifyParseIntUnsafe(s, radix.js, v)
        expected = fail("unsafeNumber")
      } else {
        expected = okOrUnsafe(v)
      }
      guards.push(`#guard (JsNum.parseInt ${units(s)} ${radix.lean} : JsResult Unit JsNum).run = ${expected} -- ${show(s)}, ${radix.js}`)
    }
  }
  guards.push("-- parseFloat(s) — ECMA-262 §19.2.4")
  for (const s of [...STRINGS, ...BOUNDARY_STRINGS]) {
    guards.push(`#guard (JsNum.parseFloat ${units(s)} : JsResult Unit JsNum).run = ${decimalExpected(s, parseFloat(s), "parseFloat")} -- ${show(s)}`)
  }
  guards.push("-- Number(s), StringToNumber — ECMA-262 §7.1.4.1.1")
  for (const s of [...STRINGS, ...BOUNDARY_STRINGS]) {
    guards.push(`#guard (JsNum.ofJsString ${units(s)} : JsResult Unit JsNum).run = ${decimalExpected(s, Number(s), "Number")} -- ${show(s)}`)
  }
  guards.push("-- Boolean(s), ToBoolean of a string — ECMA-262 §7.1.2")
  for (const s of STRINGS) {
    guards.push(`#guard JsString.toBool ${units(s)} = ${Boolean(s)} -- ${show(s)}`)
  }
  guards.push("-- String(n) — EL-COMP-006 §5")
  for (const n of NUMBERS) {
    let expected
    if (kindOf(n) === "frac") expected = fail("nonIntegral")
    else if (kindOf(n) === "int" && !Number.isSafeInteger(n)) expected = fail("unsafeNumber")
    else expected = `some (.ok ${units(String(n))})`
    guards.push(`#guard (JsString.ofNum ${lit(n)} : JsResult Unit JsString).run = ${expected} -- ${String(n)}`)
  }
  guards.push("-- Boolean(n), isNaN(n), isFinite(n) over numbers — ECMA-262 §7.1.2, §19.2.3, §19.2.2")
  for (const n of NUMBERS) {
    guards.push(`#guard JsNum.toBool ${lit(n)} = ${Boolean(n)} -- ${String(n)}`)
    guards.push(`#guard JsNum.isNaN ${lit(n)} = ${isNaN(n)} -- ${String(n)}`)
    guards.push(`#guard JsNum.isFinite ${lit(n)} = ${isFinite(n)} -- ${String(n)}`)
  }
  guards.push("-- String(b), Number(b) over booleans — ECMA-262 §7.1.17, §7.1.4")
  for (const b of [true, false]) {
    guards.push(`#guard JsString.ofBool ${b} = ${units(String(b))}`)
    guards.push(`#guard JsNum.ofBool ${b} = ${lit(Number(b))}`)
  }
  return {
    title: "TsLean.Global",
    component: "EL-COMP-006 §5",
    imports: ["import TsLean.Global"],
    intro: [
      "`parseInt` (every string against every radix, absent included), `parseFloat`,",
      "`Number(s)` and `Boolean(s)` over adversarial strings (white space, signs, radix",
      "prefixes, trailing junk, exponents, `Infinity`, non-ASCII digits, non-BMP units,",
      "the safe-integer boundary, overflow, underflow); `String(n)`, `Boolean(n)`,",
      "`isNaN(n)`, `isFinite(n)` over numbers; `String(b)`, `Number(b)` over booleans.",
      "A decimal whose double Node rounded to an integer or to the least subnormal is a",
      "model failure, justified on the JavaScript side by the generator.",
    ],
    guards,
  }
}
