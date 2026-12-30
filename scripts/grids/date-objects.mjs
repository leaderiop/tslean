// Node-derived grid for the `Date` objects of `TsLean.Lib.Date` (T-P6-52, realm.7; ECMA-262 §21.4.2.1, §21.4.4).
//
// A `Date` is the time-value cell `JsDate.Cell`: one time value, NaN or an integer at most 8.64e15 in magnitude. Every
// expected value is computed by the real JavaScript engine in Node on a real `Date`: `new Date(t)` (TimeClip of a
// Number), `new Date(d)` (the slot read of §21.4.2.1 step 4.a: a copy, never an alias), `getTime` / `valueOf`, the UTC
// getters, `setTime` and the `setUTC*` setters with their optional arguments absent or present, on valid and NaN dates.
// The rows cover NaN time values (get* on NaN is NaN; set* on NaN keeps NaN, except `setUTCFullYear`, which starts from
// +0), the TimeClip edges (±8.64e15 and one past), the epoch, negative times and carried fields. Where the model
// deliberately fails although Node has a value, the row names the failure AND a consistency assertion checks that the
// JavaScript side justifies it (the pattern of `date.mjs`):
//  - `nonIntegral`: a finite argument that is not an integer (ToIntegerOrInfinity truncates it, the model does not);
//  - `unsafeNumber`: an intermediate of MakeTime / MakeDay / MakeDate, computed exactly with BigInt, past 2^53 - 1;
//    Node answers NaN there (the result is beyond TimeClip anyway);
//  - `unsupported`: a year or month outside the engine's MakeDay range; Node answers NaN there.
// The alias row (`const a = d; a.setTime(5); d.getTime()` is 5 in Node: one object, two names) is asserted here on the
// JavaScript side; the model never runs it as a copy, because the front end refuses a setter on a local receiver
// (`TSL-E313`, spec 007 §4a; `packages/front/test/date-objects.test.ts`). What `JsDate.copy` models is `new Date(d)`,
// whose result is a distinct object: the copy rows check that a write to it leaves `d` unchanged.

import { fractionLiteral } from "../lib/fraction-literal.mjs"

const check = (condition, message) => {
  if (!condition) throw new Error(`grid consistency: ${message}`)
}

const MAX_TIME = 8640000000000000
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER)

const int = (n) => (n < 0n ? `(${n})` : `${n}`)

function lit(v) {
  if (Number.isNaN(v)) return ".nan"
  if (Object.is(v, -0)) return ".negZero"
  if (v === Infinity) return ".posInf"
  if (v === -Infinity) return ".negInf"
  if (!Number.isInteger(v)) return `(${fractionLiteral(v)})`
  return `(.int ${int(BigInt(v))})`
}

const show = (v) => (Object.is(v, -0) ? "-0" : String(v))
const cell = (t) => (Number.isNaN(t) ? "JsDate.nanCell" : `(JsDate.cellOfInt ${int(BigInt(t))})`)
const some = (v) => (v === undefined ? "none" : `(some ${lit(v)})`)

/** The time values a `Date` holds in the rows: the epoch and its neighbours, a leap day, a time with every field set, a
 * negative year, both ends of the time range and their neighbours, and NaN. */
const DATES = [0, 1, -1, 999, -1000, 86399999, -86400000, 951782400000, 1709164800123, -62167219200001, -8640000000000000, 8640000000000000, 8639999999999999, -8639999999999999, Number.NaN]
/** Numbers `new Date(t)` and `setTime` are given: the dates, one past each end, the infinities, `-0`. */
const NUMBERS = [...DATES, MAX_TIME + 1, -MAX_TIME - 1, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -0, 1e15, -1e15]
/** Receivers of the setters. */
const RECEIVERS = [0, -1, 1709164800123, -62167219200001, 8640000000000000, -8640000000000000, Number.NaN]
const FIELDS = [0, -0, 1, -1, 11, 12, 23, 24, 28, 29, 31, 32, 59, 60, 999, 1000, 1970, 2024, 275760, -271821, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]

/** The setters, with how many optional arguments each takes after its first, and the Lean spelling of a call. */
const SETTERS = [
  ["setUTCMilliseconds", 0],
  ["setUTCSeconds", 1],
  ["setUTCMinutes", 2],
  ["setUTCHours", 3],
  ["setUTCDate", 0],
  ["setUTCMonth", 1],
  ["setUTCFullYear", 2],
]

/** Tuples of the optional arguments per setter (each also tried absent). */
const OPTIONALS = {
  setUTCMilliseconds: [[]],
  setUTCSeconds: [[], [0], [999], [1000], [-1], [Number.NaN]],
  setUTCMinutes: [[], [0], [59, 999], [60, 1000], [-1, -1], [30, Number.NaN]],
  setUTCHours: [[], [0], [59, 59, 999], [60, 60, 1000], [-1, 0, 0], [1, 2, Number.POSITIVE_INFINITY]],
  setUTCDate: [[]],
  setUTCMonth: [[], [1], [29], [31], [0], [-1], [Number.NaN]],
  setUTCFullYear: [[], [0], [1, 29], [11, 31], [12, 1], [-1, 0], [Number.NaN, 1]],
}

function setterCall(member, t, args, optionals) {
  const rest = Array.from({ length: optionals }, (_, i) => some(args[i + 1]))
  return `JsDate.${member} ${cell(t)} ${lit(args[0])}${rest.length > 0 ? ` ${rest.join(" ")}` : ""}`
}

function nodeSet(member, t, args) {
  const d = new Date(t)
  const r = d[member](...args)
  check(Object.is(r, d.getTime()), `${member} returns the new time value`)
  return r
}

/** The setter's arguments outside the range where every intermediate of the model is safe and every year and month is
 * inside MakeDay's: the grid's value rows stay inside it, the failure rows below justify their kind. */
const modest = (member, args) =>
  args.every((a) => !Number.isFinite(a) || Math.abs(a) <= 300000) &&
  // a month carried into the year: 275760 months from the year 275760 reach the year 298740, an unsafe MakeDate
  (member !== "setUTCMonth" || !Number.isFinite(args[0]) || Math.abs(args[0]) <= 100000)

export function generate() {
  const guards = []
  guards.push("-- new Date(t) of a Number (ECMA-262 §21.4.2.1 step 4.b-c): TimeClip(ToNumber(t)); the time value of the cell")
  for (const t of NUMBERS) {
    const v = new Date(t).getTime()
    check(Number.isNaN(v) || Math.abs(v) <= MAX_TIME, `new Date(${show(t)}) is a time value`)
    guards.push(`#guard (JsDate.timeValue <$> JsDate.ofTime ${lit(t)} : JsResult Unit JsNum).run = some (.ok ${lit(v)}) -- new Date(${show(t)}).getTime()`)
  }
  for (const t of [0.5, -1.5, 1e15 + 0.5]) {
    check(Number.isFinite(t) && !Number.isInteger(t), `${t} is finite and not an integer`)
    check(!Number.isNaN(new Date(t).getTime()), `Node truncates ${t}`)
    guards.push(`#guard (JsDate.ofTime ${lit(t)} : JsResult Unit JsDate.Cell).run.map (·.map (·.tv)) = some (.error (.model .nonIntegral)) -- new Date(${t}) is ${new Date(t).getTime()} in Node; the model does not truncate a fraction`)
  }
  guards.push("-- new Date(d) of a Date (§21.4.2.1 step 4.a): the slot read, a NEW object with the same time value; a write to the")
  guards.push("-- copy leaves d unchanged (Node), which is what a separate cell models; getTime / valueOf (§21.4.4.10, §21.4.4.44)")
  for (const t of DATES) {
    const d = new Date(t)
    const c = new Date(d)
    check(c !== d && Object.is(c.getTime(), d.getTime()), `new Date(d) of ${t} is a distinct Date with its time value`)
    c.setTime(5)
    check(Object.is(d.getTime(), new Date(t).getTime()), `a write to the copy of ${t} leaves d unchanged`)
    check(Object.is(d.valueOf(), d.getTime()) && Object.is(+d, d.getTime()), `valueOf and unary + of ${t} are its time value`)
    guards.push(`#guard JsDate.timeValue (JsDate.copy ${cell(t)}) = ${lit(d.getTime())} -- new Date(new Date(${show(t)})).getTime()`)
    guards.push(`#guard JsDate.timeValue ${cell(t)} = ${lit(d.getTime())} -- new Date(${show(t)}).getTime()`)
  }
  guards.push("-- the alias row: `const a = d; a.setTime(5); d.getTime()` is 5 in Node (asserted by the generator): the front end")
  guards.push("-- refuses the setter on the local `a` (TSL-E313), so no model runs it, and never as a copy")
  {
    const d = new Date(0)
    const a = d
    a.setTime(5)
    check(d.getTime() === 5, "an alias of a Date sees the write")
  }
  guards.push("-- the UTC getters (§21.4.4.12-19): a field of the time value, NaN for an invalid date")
  const getters = ["getUTCFullYear", "getUTCMonth", "getUTCDate", "getUTCDay", "getUTCHours", "getUTCMinutes", "getUTCSeconds", "getUTCMilliseconds"]
  for (const t of DATES) {
    const d = new Date(t)
    for (const g of getters) guards.push(`#guard JsDate.${g} ${cell(t)} = ${lit(d[g]())} -- new Date(${show(t)}).${g}()`)
  }
  guards.push("-- setTime (§21.4.4.27): TimeClip(ToNumber(t)), whatever the receiver held")
  for (const t of RECEIVERS) {
    for (const u of NUMBERS) {
      guards.push(`#guard (JsDate.setTime ${cell(t)} ${lit(u)} : JsResult Unit JsNum).run = some (.ok ${lit(nodeSet("setTime", t, [u]))}) -- new Date(${show(t)}).setTime(${show(u)})`)
    }
  }
  guards.push("-- the setUTC* setters (§21.4.4.28-36): absent optional arguments are the date's own fields; NaN kept on an")
  guards.push("-- invalid date except by setUTCFullYear (from +0); TimeClip of the result")
  for (const [member, optionals] of SETTERS) {
    for (const t of RECEIVERS) {
      for (const first of FIELDS) {
        for (const rest of OPTIONALS[member]) {
          const args = [first, ...rest]
          if (!modest(member, args)) continue
          const v = nodeSet(member, t, args)
          check(Number.isNaN(v) || Math.abs(v) <= MAX_TIME, `${member} gives a time value`)
          guards.push(`#guard (${setterCall(member, t, args, optionals)} : JsResult Unit JsNum).run = some (.ok ${lit(v)}) -- new Date(${show(t)}).${member}(${args.map(show).join(", ")})`)
        }
      }
    }
  }
  guards.push("-- model failures, each justified on the JavaScript side")
  const failures = [
    ["setUTCHours", 0, [1.5], "nonIntegral"],
    ["setUTCMilliseconds", 0, [0.25], "nonIntegral"],
    ["setUTCFullYear", 0, [2024, 0.5], "nonIntegral"],
    ["setUTCHours", 0, [1e13], "unsafeNumber"],
    ["setUTCMilliseconds", 0, [2 ** 53], "unsafeNumber"],
    ["setUTCDate", 0, [1e9], "unsafeNumber"],
    ["setUTCFullYear", 0, [500000], "unsafeNumber"],
    ["setUTCMonth", 8640000000000000, [275760], "unsafeNumber"],
    ["setUTCMonth", 0, [1e8], "unsupported"],
    ["setUTCFullYear", 0, [1e7], "unsupported"],
  ]
  for (const [member, t, args, reason] of failures) {
    const optionals = SETTERS.find(([m]) => m === member)[1]
    const v = nodeSet(member, t, args)
    if (reason === "nonIntegral") check(args.some((a) => Number.isFinite(a) && !Number.isInteger(a)), `${member}(${args}) has a non-integral argument`)
    else check(Number.isNaN(v), `${member}(${args}) is NaN in Node`)
    if (reason === "unsafeNumber") {
      const big = args.map((a) => BigInt(a))
      const year = BigInt(new Date(t).getUTCFullYear())
      const products = { setUTCHours: big[0] * 3600000n, setUTCMilliseconds: big[0], setUTCDate: big[0] * 86400000n, setUTCFullYear: (big[0] - 1970n) * 365n * 86400000n, setUTCMonth: (year + big[0] / 12n - 1970n) * 365n * 86400000n }
      check(products[member] > MAX_SAFE, `${member}(${args}) has an intermediate past 2^53 - 1`)
    }
    if (reason === "unsupported") check(Math.abs(args[0]) > 1000000, `${member}(${args}) is outside MakeDay's range`)
    guards.push(`#guard (${setterCall(member, t, args, optionals)} : JsResult Unit JsNum).run = some (.error (.model .${reason})) -- new Date(${show(t)}).${member}(${args.map(show).join(", ")}) is ${show(v)} in Node`)
  }
  return {
    title: "TsLean.Lib.Date (Date objects)",
    component: "ECMA-262 §21.4.2.1 and §21.4.4, T-P6-52",
    imports: ["import TsLean.Lib.Date"],
    intro: [
      "The `Date` cell of `lean/TsLean/Lib/Date.lean` (realm.7, spec 007 §10) against",
      "Node: `new Date(t)` (TimeClip at ±8.64e15 and one past, the infinities, NaN,",
      "`-0`), `new Date(d)` (a copy, never an alias), `getTime` / `valueOf`, the UTC",
      "getters on valid and NaN dates, `setTime` and every `setUTC*` setter with its",
      "optional arguments absent and present, on valid, extreme and NaN receivers. A",
      "non-integral argument, an unsafe intermediate and a month or year outside the",
      "engine's MakeDay range are model failures, each justified on the JavaScript",
      "side by the generator; the alias row is asserted there too.",
    ],
    guards,
  }
}
