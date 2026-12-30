// Node-derived grid for `TsLean.Lib.Date` (ECMA-262 §21.4.1, T-P6-32): the UTC time-value arithmetic and `Date.UTC`.
//
// Every expected value is computed by the real JavaScript engine in Node: the decomposition functions against the UTC
// getters of a `Date` built from the time value (`getUTCFullYear`, `getUTCMonth`, `getUTCDate`, `getUTCDay`, ...), the
// year functions against `setUTCFullYear`, and `JsDate.utc` against `Date.UTC` itself, called with exactly the
// arguments of the row (a row with fewer than seven arguments checks the defaults the translator fills in: month 0,
// date 1, every time field 0). Where the model deliberately fails although Node has a value, the row names the failure
// AND a consistency assertion checks that the JavaScript side justifies it (the pattern of `num.mjs`):
//  - `nonIntegral`: every argument is finite and one is not an integer (ToIntegerOrInfinity truncates it, the model does no arithmetic on it);
//  - `unsupported`: the year (after MakeFullYear) or the month is outside the engine's MakeDay range, and Node answers
//    NaN there;
//  - `unsafeNumber`: the result of a double operation of MakeTime / MakeDay / MakeDate, computed exactly with BigInt, is
//    outside the safe-integer range, where the operation can round.
// Every row the model answers is also recomputed exactly with BigInt and compared with Node, so the classification
// above and the engine agree on every value row.

import { fractionLiteral } from "../lib/fraction-literal.mjs"

const check = (condition, message) => {
  if (!condition) throw new Error(`grid consistency: ${message}`)
}

const MS_PER_DAY = 86400000
const MAX_TIME = 8640000000000000
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER)

const int = (n) => (n < 0 ? `(${n})` : `${n}`)

function lit(v) {
  if (Number.isNaN(v)) return ".nan"
  if (Object.is(v, -0)) return ".negZero"
  if (v === Infinity) return ".posInf"
  if (v === -Infinity) return ".negInf"
  if (!Number.isInteger(v)) return `(${fractionLiteral(v)})`
  return `(.int ${int(BigInt(v))})`
}

const fail = (reason) => `some (.error (.model .${reason}))`
const show = (v) => (Object.is(v, -0) ? "-0" : String(v))

// --- the decomposition of a time value -------------------------------------------------------------------------------

/** A time value per row: the epoch and its neighbours, month ends and Feb 29 of leap years (2000, 2024) and of the
 * century years that are not (1900, 2100), the year 0 and negative years, the first and last instants of the time
 * range, and odd times of day. */
const utc = (...args) => {
  const d = new Date(0)
  d.setUTCFullYear(args[0], args[1] ?? 0, args[2] ?? 1)
  d.setUTCHours(args[3] ?? 0, args[4] ?? 0, args[5] ?? 0, args[6] ?? 0)
  return d.getTime()
}

const TIMES = [
  0, 1, -1, 999, -999, 1000, -1000, MS_PER_DAY - 1, MS_PER_DAY, -MS_PER_DAY, -MS_PER_DAY - 1,
  utc(1969, 11, 31, 23, 59, 59, 999), utc(1970, 0, 31), utc(1970, 1, 1), utc(1970, 11, 31, 12),
  utc(2000, 1, 28), utc(2000, 1, 29), utc(2000, 2, 1), utc(2000, 11, 31, 23, 59, 59, 999), utc(2001, 0, 1),
  utc(2024, 1, 29, 6, 7, 8, 9), utc(2024, 2, 1), utc(2023, 1, 28, 23, 59, 59, 999), utc(2023, 2, 1),
  utc(1900, 1, 28), utc(1900, 2, 1), utc(2100, 1, 28), utc(2100, 2, 1), utc(1600, 1, 29), utc(2400, 1, 29),
  utc(2020, 3, 30), utc(2020, 4, 1), utc(2020, 5, 30), utc(2020, 7, 31), utc(2020, 8, 30), utc(2020, 9, 31), utc(2020, 10, 30),
  utc(0, 0, 1), utc(0, 1, 29), utc(-1, 11, 31, 23, 59, 59, 999), utc(-1, 0, 1), utc(-4, 1, 29), utc(-100, 1, 28), utc(-100, 2, 1),
  utc(-400, 1, 29), utc(-271821, 3, 20), utc(275760, 8, 13), MAX_TIME, -MAX_TIME, MAX_TIME - 1, -MAX_TIME + 1,
  1709164800123, -62167219200000, -62167219200001, 951782400000, 253402300799999, 253402300800000,
]

// --- the year functions ----------------------------------------------------------------------------------------------

const YEARS = [1970, 1969, 1971, 1972, 2000, 1900, 2100, 2400, 1600, 2023, 2024, 0, 1, -1, -4, -100, -400, -401, 99, 100, -271820, 275759]

// --- Date.UTC ----------------------------------------------------------------------------------------------------------

const UTC_YEARS = [1970, 2000, 1900, 2100, 2024, 2023, 0, 99, 100, -1, -4, -100, -400, -271821, 275760]
const UTC_MONTHS = [0, 1, 2, 11, 12, -1, -13, 25]
const UTC_DATES = [1, 0, 28, 29, 30, 31, -1, 366]

const UTC_ROWS = [
  // the argument count: every absent argument takes its default
  [2024], [2024, 1], [2024, 1, 29], [2024, 1, 29, 13], [2024, 1, 29, 13, 14], [2024, 1, 29, 13, 14, 15], [2024, 1, 29, 13, 14, 15, 16],
  [0], [99], [100], [-1], [1970], [1969],
  // MakeFullYear (0..99 are 1900..1999; -0 is 0)
  [0, 0, 1], [-0, 0, 1], [1970, -0, 1, -0, -0, -0, -0], [1970, 0, -0], [99, 11, 31], [100, 0, 1], [-1, 0, 1],
  // the time fields carry: a negative field, an overflowing one, the extreme of each
  [1970, 0, 1, 24], [1970, 0, 1, -1], [1970, 0, 1, 0, 60], [1970, 0, 1, 0, -1], [1970, 0, 1, 0, 0, 60], [1970, 0, 1, 0, 0, -1],
  [1970, 0, 1, 0, 0, 0, 1000], [1970, 0, 1, 0, 0, 0, -1], [1970, 0, 1, 0, 0, 0, MAX_TIME], [1970, 0, 1, 0, 0, 0, MAX_TIME + 1],
  [1970, 0, 1, 2400000000], [1970, 0, 1, 2400000001], [1970, 0, 1, -2400000000], [1970, 0, 1, -2400000001],
  [1970, 0, 100000000], [1970, 0, 100000001], [1970, 0, -99999999], [1970, 0, -100000000],
  // the edges of the time range (TimeClip)
  [275760, 8, 13], [275760, 8, 13, 0, 0, 0, 1], [275760, 8, 12, 23, 59, 59, 999], [-271821, 3, 20], [-271821, 3, 19, 23, 59, 59, 999],
  [-271821, 3, 20, 0, 0, 0, -1], [275760, 8, 14], [275761, 0, 1], [-271822, 0, 1],
  // a large month or date carried into the year
  [2000, 120], [2000, -120], [2000, 0, 3653], [2000, 0, -3652], [1970, 10000000], [1970, -10000000],
  // NaN dates: a NaN or infinite argument wins over everything, a non-integral one included
  [NaN], [Infinity], [-Infinity], [2024, NaN], [2024, 0, Infinity], [2024, 0, 1, -Infinity], [2024, 0, 1, 0, NaN],
  [2024, 0, 1, 0, 0, Infinity], [2024, 0, 1, 0, 0, 0, NaN], [NaN, 0.5], [1.5, Infinity], [2024, 0, 1.5, 0, 0, 0, NaN],
  // a non-integral argument: JavaScript truncates it, the model does not (nonIntegral)
  [2024.5], [2024, 1.5], [2024, 0, 1.5], [2024, 0, 1, 0.5], [2024, 0, 1, 0, 0.5], [2024, 0, 1, 0, 0, 0.5], [2024, 0, 1, 0, 0, 0, 0.5],
  [-0.5], [99.9], [2024, -0.5],
  // the engine's MakeDay range (|year| ≤ 10^6, |month| ≤ 10^7): outside it the answer is the engine's (unsupported)
  [1000000], [1000001], [-1000000], [-1000001], [2000, 10000001], [2000, -10000001], [1e20], [10000000, 0, -3652059000],
  // an intermediate result past 2^53 - 1 (unsafeNumber); an unsafe OPERAND whose result is safe is exact (the last two)
  [1970, 0, 1, 2501999792], [1970, 0, 1, 0, 0, 0, 2 ** 53], [1970, 0, 1, 0, 0, 0, Number.MAX_SAFE_INTEGER], [1970, 0, 2 ** 53],
  [1970, 0, 104249991], [1970, 0, 1e15], [1970, 0, 1, 1e20], [1970, 0, 1, 0, 1e20], [1970, 0, 1, 0, 0, 0, -(2 ** 53)],
  [1970, 0, 1, -1, 0, 0, 2 ** 53], [1970, 0, 1, 0, -1, 0, -(2 ** 53) + 120000], [1970, 0, 1, -110000000, 0, 0, 2 ** 53],
  // one row per checked double operation of MakeTime and MakeDate whose unsafe result a LATER operation would bring back
  // into range: `day × msPerDay`, `h × msPerHour`, `min × msPerMinute`, `day × msPerDay + time`, `s × msPerSecond`, the
  // three sums of MakeTime
  [1970, 0, 104249993, -100000], [1970, 0, 1, 2501999793, -1000], [1970, 0, 1, -1, 150119987580], [1970, 0, 104249992, 0, 0, 0, 40000000],
  [1970, 0, 1, -1, 0, 9007199254741], [1970, 0, 1, 2501999792, 100, -3000], [1970, 0, 1, 2501999792, 0, 4000, -1000000], [1970, 0, -1, 2501999792, 0, 0, 4000000],
  ...UTC_YEARS.flatMap((y) => UTC_MONTHS.flatMap((m) => UTC_DATES.map((d) => [y, m, d]))),
]

const fdiv = (a, b) => {
  const q = a / b
  return a % b !== 0n && (a < 0n) !== (b < 0n) ? q - 1n : q
}
const fmod = (a, b) => a - b * fdiv(a, b)
const safe = (n) => -MAX_SAFE <= n && n <= MAX_SAFE
const daysInYear = (y) => (fmod(y, 4n) !== 0n ? 365n : fmod(y, 100n) !== 0n ? 366n : fmod(y, 400n) !== 0n ? 365n : 366n)
const dayFromYear = (y) => 365n * (y - 1970n) + fdiv(y - 1969n, 4n) - fdiv(y - 1901n, 100n) + fdiv(y - 1601n, 400n)
const MONTH_START = [0n, 31n, 59n, 90n, 120n, 151n, 181n, 212n, 243n, 273n, 304n, 334n]
const monthStart = (m, leap) => MONTH_START[Number(m)] + (leap && m >= 2n ? 1n : 0n)

/** The JavaScript side of a `Date.UTC` row, exactly: `{ unsupported }`, `{ unsafe: <the first unsafe value> }` or
 * `{ value }` (a BigInt time value, before TimeClip), for integral finite arguments. */
function exactUtc(args) {
  const [y, m = 0n, dt = 1n, h = 0n, min = 0n, s = 0n, ms = 0n] = args.map((a) => BigInt(a))
  const yr = 0n <= y && y <= 99n ? 1900n + y : y
  if (!(-1000000n <= yr && yr <= 1000000n && -10000000n <= m && m <= 10000000n)) return { unsupported: true }
  const ym = yr + fdiv(m, 12n)
  const first = dayFromYear(ym) + monthStart(fmod(m, 12n), daysInYear(ym) === 366n)
  const day = first + dt - 1n
  const hh = h * 3600000n
  const mm = min * 60000n
  const ss = s * 1000n
  const time = hh + mm + ss + ms
  const dm = day * BigInt(MS_PER_DAY)
  // The result of every double operation (an operand is an integral Number, exact; a correctly rounded operation whose
  // exact result is a safe integer returns it).
  const steps = [ym, first, first + dt, day, hh, mm, ss, hh + mm, hh + mm + ss, time, dm, dm + time]
  const unsafe = steps.find((n) => !safe(n))
  if (unsafe !== undefined) return { unsafe }
  return { value: dm + time }
}

function utcExpected(args) {
  const node = Date.UTC(...args)
  if (args.some((a) => !Number.isFinite(a))) {
    check(Number.isNaN(node), `Date.UTC(${args.map(show)}) with a non-finite argument should be NaN`)
    return `some (.ok .nan)`
  }
  if (args.some((a) => !Number.isInteger(a))) {
    check(args.every(Number.isFinite), `Date.UTC(${args.map(show)}): nonIntegral needs finite arguments`)
    return fail("nonIntegral")
  }
  const exact = exactUtc(args)
  if (exact.unsupported === true) {
    check(Number.isNaN(node), `Date.UTC(${args.map(show)}) outside the MakeDay range should be NaN in Node`)
    return fail("unsupported")
  }
  if (exact.unsafe !== undefined) {
    check(!safe(exact.unsafe), `Date.UTC(${args.map(show)}): ${exact.unsafe} should be unsafe`)
    return fail("unsafeNumber")
  }
  const clipped = exact.value < -BigInt(MAX_TIME) || BigInt(MAX_TIME) < exact.value ? NaN : Number(exact.value)
  check(Object.is(clipped, node) || clipped === node, `Date.UTC(${args.map(show)}): exact ${exact.value} vs Node ${node}`)
  return `some (.ok ${lit(node)})`
}

function utcCall(args) {
  const defaults = [undefined, 0, 1, 0, 0, 0, 0]
  const full = defaults.map((d, i) => (i < args.length ? args[i] : d))
  return `JsDate.utc ${full.map(lit).join(" ")}`
}

export function generate() {
  const guards = []
  guards.push("-- Day, TimeWithinDay, YearFromTime, MonthFromTime, DateFromTime, WeekDay, InLeapYear, DayWithinYear, and the")
  guards.push("-- time-of-day fields of a time value (ECMA-262 §21.4.1.3-18), against the UTC getters of `new Date(t)`")
  for (const t of TIMES) {
    check(Number.isSafeInteger(t) && Math.abs(t) <= MAX_TIME, `time value ${t} in range`)
    const d = new Date(t)
    const year = d.getUTCFullYear()
    // January 1 of the first and last years of the time range is outside it: those rows read the year 400 years
    // nearer the epoch (a Gregorian 400-year cycle is exactly 146097 days, and leap years repeat with it).
    const shift = year < -271000 ? 400 : year > 275000 ? -400 : 0
    const jan1 = new Date(0)
    jan1.setUTCFullYear(year + shift, 0, 1)
    const jan1Day = jan1.getTime() / MS_PER_DAY - (shift / 400) * 146097
    const feb29 = new Date(0)
    feb29.setUTCFullYear(year + shift, 1, 29)
    const dayNumber = Math.floor(t / MS_PER_DAY)
    const t0 = `(${int(BigInt(t))} : Int)`
    const rows = [
      ["day", dayNumber],
      ["timeWithinDay", t - dayNumber * MS_PER_DAY],
      ["yearFromTime", year],
      ["monthFromTime", d.getUTCMonth()],
      ["dateFromTime", d.getUTCDate()],
      ["weekDay", d.getUTCDay()],
      ["hourFromTime", d.getUTCHours()],
      ["minFromTime", d.getUTCMinutes()],
      ["secFromTime", d.getUTCSeconds()],
      ["msFromTime", d.getUTCMilliseconds()],
      ["dayWithinYear", dayNumber - jan1Day],
    ]
    for (const [fn, v] of rows) guards.push(`#guard JsDate.${fn} ${t0} = ${int(BigInt(v))} -- new Date(${t})`)
    guards.push(`#guard JsDate.inLeapYear ${t0} = ${feb29.getUTCMonth() === 1} -- new Date(${t})`)
  }
  guards.push("-- DaysInYear, DayFromYear (ECMA-262 §21.4.1.5-6), against `setUTCFullYear`")
  for (const y of YEARS) {
    const start = new Date(0)
    start.setUTCFullYear(y, 0, 1)
    const next = new Date(0)
    next.setUTCFullYear(y + 1, 0, 1)
    check(Number.isInteger(start.getTime() / MS_PER_DAY), `year ${y} starts at midnight`)
    guards.push(`#guard JsDate.dayFromYear (${int(BigInt(y))} : Int) = ${int(BigInt(start.getTime() / MS_PER_DAY))} -- ${y}`)
    guards.push(`#guard JsDate.daysInYear (${int(BigInt(y))} : Int) = ${(next.getTime() - start.getTime()) / MS_PER_DAY} -- ${y}`)
  }
  guards.push("-- Date.UTC(year, month?, date?, hours?, minutes?, seconds?, ms?) — ECMA-262 §21.4.3.4 (absent arguments filled in)")
  const seen = new Set()
  for (const args of UTC_ROWS) {
    const key = args.map(show).join(",")
    if (seen.has(key)) continue
    seen.add(key)
    guards.push(`#guard (${utcCall(args)} : JsResult Unit JsNum).run = ${utcExpected(args)} -- Date.UTC(${args.map(show).join(", ")})`)
  }
  return {
    title: "TsLean.Lib.Date",
    component: "ECMA-262 §21.4.1, T-P6-32",
    imports: ["import TsLean.Lib.Date"],
    intro: [
      "The UTC time-value arithmetic of `lean/TsLean/Lib/Date.lean` against Node: the",
      "decomposition of time values around the epoch, month ends, leap and century",
      "years, the year 0, negative years and both ends of the time range against the",
      "UTC getters; the year functions against `setUTCFullYear`; `JsDate.utc` against",
      "`Date.UTC` with one to seven arguments, NaN and infinite arguments (NaN dates),",
      "carried months and dates, and TimeClip. A non-integral argument, a year or month",
      "outside the engine's MakeDay range, and an unsafe intermediate result are model",
      "failures, each justified on the JavaScript side by the generator.",
    ],
    guards,
  }
}
