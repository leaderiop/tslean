// Node-derived grid for the relational comparison of operands that are not both numbers (T-P6-20, EL-COMP-012 §2,
// ECMA-262 §7.2.13 IsLessThan): `JsString.lt` / `le` / `gt` / `ge` on two strings (UTF-16 code-unit order) and
// `JsStrNum.lt` / `le` / `gt` / `ge` on every pair of a string and a number (StringToNumber, then the number order;
// NaN makes every comparison `false`).
//
// Every expected value is the real JavaScript operator evaluated in Node over the same two values. Strings are encoded
// through their UTF-16 code units (`charCodeAt`), so lone surrogates and non-BMP characters are first-class grid values.
// The grid holds only values the number model represents exactly (a safe integer, NaN, an infinity, and strings whose
// `Number(s)` is one of them); a consistency check asserts it, so no row expects a model failure.

const check = (condition, message) => {
  if (!condition) throw new Error(`grid consistency: ${message}`)
}

// Code-unit order: empty, ASCII, a proper prefix and its extension, upper before lower case, a non-BMP character
// (leading surrogate 0xD83D) against U+FF01 and U+FFFF (EV-11: code points say the opposite), lone leading and trailing
// surrogates, and numeric strings that order differently as strings and as numbers ("10" < "9", "10" > 9).
const STRINGS = ["", "a", "ab", "abc", "abd", "B", "b", "\u{1F600}", "！", "￿", "\uD800", "\uDC00", "a\uD800", "10", "9", "09", " 12 ", "-1", "Infinity", "abc1"]

// Numbers the model represents exactly: safe integers (negative, zero, the boundary), NaN and both infinities.
const NUMBERS = [0, -0, 1, 9, 10, 12, -1, -3, 9007199254740991, NaN, Infinity, -Infinity]

const units = (s) => `(JsString.ofUnits #[${Array.from({ length: s.length }, (_, i) => s.charCodeAt(i)).join(", ")}])`
/** A comment-safe rendering of a grid string: printable ASCII as is, every other code unit as `\\uXXXX`. */
const show = (s) => `"${Array.from({ length: s.length }, (_, i) => {
  const c = s.charCodeAt(i)
  return c >= 0x20 && c <= 0x7e && c !== 0x22 && c !== 0x5c ? s[i] : `\\u${c.toString(16).padStart(4, "0")}`
}).join("")}"`

/** Whether the number model holds `v` exactly (EL-COMP-006 §1): a safe integer, NaN or an infinity. */
const exact = (v) => Number.isNaN(v) || v === Infinity || v === -Infinity || Number.isSafeInteger(v)

const numLit = (v) => (Number.isNaN(v) ? ".nan" : v === Infinity ? ".posInf" : v === -Infinity ? ".negInf" : Object.is(v, -0) ? ".negZero" : `(.int (${v}))`)

/** One operand: its Lean `JsStrNum` term and its comment rendering. */
const str = (s) => ({ js: s, lean: `(JsStrNum.str ${units(s)})`, show: show(s) })
const num = (v) => ({ js: v, lean: `(JsStrNum.num ${numLit(v)})`, show: String(v) })

const OPERATORS = [
  { name: "lt", js: "<", run: (a, b) => a < b },
  { name: "le", js: "<=", run: (a, b) => a <= b },
  { name: "gt", js: ">", run: (a, b) => a > b },
  { name: "ge", js: ">=", run: (a, b) => a >= b },
]

export function generate() {
  for (const s of STRINGS) check(exact(Number(s)), `Number(${show(s)}) = ${Number(s)} is outside the exact number model`)
  for (const v of NUMBERS) check(exact(v), `${v} is outside the exact number model`)
  // The pitfalls the task names, pinned against Node before any row is written.
  check("\u{1F600}" < "￿" && "\u{1F600}" < "！", "EV-11: the non-BMP character orders below U+FF01 and U+FFFF")
  check(!("abc" < 1) && !(1 < "abc") && !("abc" <= 1) && !("abc" >= 1), "a non-numeric string against a number is NaN: every comparison is false")
  check(!("10" < 9) && "10" < "9", '"10" < 9 is false while "10" < "9" is true')
  const guards = []
  guards.push("-- two strings — lexicographic UTF-16 code-unit order (a proper prefix is less), EL-COMP-012 §2, ECMA-262 §7.2.13 step 3")
  for (const a of STRINGS) {
    for (const b of STRINGS) {
      for (const op of OPERATORS) guards.push(`#guard JsString.${op.name} ${units(a)} ${units(b)} = ${op.run(a, b)} -- ${show(a)} ${op.js} ${show(b)}`)
    }
  }
  guards.push("-- a string and a number, either order — ToNumeric of both (StringToNumber), then the number order; NaN is false, ECMA-262 §7.2.13 step 4")
  const operands = [...STRINGS.map(str), ...NUMBERS.map(num)]
  for (const a of operands) {
    for (const b of operands) {
      // Two numbers are the `num` comparison (`JsNum.lt`, its own grid); every other pair is a `JsStrNum` row.
      if (typeof a.js === "number" && typeof b.js === "number") continue
      for (const op of OPERATORS) guards.push(`#guard (JsStrNum.${op.name} ${a.lean} ${b.lean} : JsResult Unit Bool).run = some (.ok ${op.run(a.js, b.js)}) -- ${a.show} ${op.js} ${b.show}`)
    }
  }
  return {
    title: "Relational comparison of strings and numbers",
    component: "EL-COMP-012 §2",
    imports: ["import TsLean.Global"],
    intro: [
      "`<`, `<=`, `>`, `>=` on two strings (`JsString`, code-unit order: non-BMP characters,",
      "lone surrogates, proper prefixes, numeric strings) and on every pair of a string and",
      "a number in either order and on two strings as `JsStrNum` (ECMA-262 IsLessThan:",
      "StringToNumber, then the number order, NaN false). T-P6-20.",
    ],
    guards,
  }
}
