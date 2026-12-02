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

const check = (condition, message) => {
  if (!condition) throw new Error(`grid consistency: ${message}`)
}

// Adversarial strings: white space (the ECMA-262 WhiteSpace + LineTerminator set, U+200B is NOT white space, U+FEFF
// is), signs, radix prefixes, trailing junk, exponents, `Infinity` spellings, non-ASCII digits, non-BMP and lone
// surrogates, the safe-integer boundary, overflow and underflow.
const STRINGS = [
  "", " ", "0", "-0", "+0", "00012", "0.0", "-0.0",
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
]

// The decimal rows the model fails on purpose although Node has a value: the exact decimal is not an integer, and the
// double Node produced is an integer (its rounding landed on one) or the least subnormal (its rounding may land on zero).
const ROUNDING_FAILURES = new Map([
  ["0.99999999999999999999", "unsupported"],
  ["1.0000000000000001", "unsupported"],
  ["2e-324", "unsupported"],
  ["3e-324", "unsupported"],
])

const justifyRoundingFailure = (s, v) => {
  check(/^[0-9.e-]+$/.test(s) && /[.e]/.test(s), `${JSON.stringify(s)}: a rounding failure needs a decimal with a fraction or a negative exponent`)
  check(Number.isInteger(v) || v === 5e-324, `${JSON.stringify(s)} = ${v}: a rounding failure needs Node to land on an integer or the least subnormal`)
}

// `parseInt` past `2^1024` but below `2^1025`: Node answers Infinity, the model fails `unsafeNumber`. ECMA-262 §19.2.5
// step 16 lets an implementation approximate the value for a radix outside {2, 4, 8, 10, 16, 32} (and past 20 decimal
// digits), so the model declares an infinity only from `2^1025` on, where every approximation is one.
const PARSE_INT_UNSAFE = new Set(["2" + "0".repeat(308), "2" + "0".repeat(308) + ".5"])

/** Whether `parseInt` reads a radix as decimal: absent, or `ToInt32(radix)` (`radix | 0`) is 0 or 10. */
const decimalRadix = (radix) => radix === undefined || (radix | 0) === 0 || (radix | 0) === 10

const justifyParseIntUnsafe = (s, radix, v) => {
  const value = BigInt(/^[0-9]+/.exec(s)[0])
  check(decimalRadix(radix), `${s.length} digits, radix ${radix}: the unsafe override is for a decimal reading`)
  check(v === Infinity && value >= 2n ** 1024n && value < 2n ** 1025n, `${s.length} digits: the unsafe override needs Node's Infinity for a value in [2^1024, 2^1025)`)
}

const RADIXES = [
  { js: undefined, lean: "none" },
  { js: 10, lean: "(some (.int 10))" },
  { js: 16, lean: "(some (.int 16))" },
  { js: 2, lean: "(some (.int 2))" },
  { js: 8, lean: "(some (.int 8))" },
  { js: 36, lean: "(some (.int 36))" },
  { js: 0, lean: "(some (.int 0))" },
  { js: 1, lean: "(some (.int 1))" },
  { js: 37, lean: "(some (.int 37))" },
  { js: -16, lean: "(some (.int (-16)))" },
  { js: 4294967312, lean: "(some (.int 4294967312))" },
  { js: NaN, lean: "(some .nan)" },
  { js: Infinity, lean: "(some .posInf)" },
  { js: 16.5, lean: "(some .frac)" },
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
  switch (kindOf(v)) {
    case "nan": return ".nan"
    case "posInf": return ".posInf"
    case "negInf": return ".negInf"
    case "frac": return ".frac"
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

function decimalExpected(s, v) {
  const reason = ROUNDING_FAILURES.get(s)
  if (reason === undefined) return okOrUnsafe(v)
  justifyRoundingFailure(s, v)
  return fail(reason)
}

export function generate() {
  const guards = []
  guards.push("-- parseInt(s, radix) — ECMA-262 §19.2.5")
  for (const s of STRINGS) {
    for (const radix of RADIXES) {
      const v = radix.js === undefined ? parseInt(s) : parseInt(s, radix.js)
      let expected
      if (radix.js !== undefined && Number.isFinite(radix.js) && !Number.isInteger(radix.js)) {
        // ToInt32 truncates a fractional radix; the model erases its value and fails.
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
  for (const s of STRINGS) {
    guards.push(`#guard (JsNum.parseFloat ${units(s)} : JsResult Unit JsNum).run = ${decimalExpected(s, parseFloat(s))} -- ${show(s)}`)
  }
  guards.push("-- Number(s), StringToNumber — ECMA-262 §7.1.4.1.1")
  for (const s of STRINGS) {
    guards.push(`#guard (JsNum.ofJsString ${units(s)} : JsResult Unit JsNum).run = ${decimalExpected(s, Number(s))} -- ${show(s)}`)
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
