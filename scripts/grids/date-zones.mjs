// Multi-zone Node grid for the local time of `TsLean.Lib.DateZone` (T-P6-54, realm.8; ECMA-262 §21.4.1.25-26, §21.4.4).
//
// Realm assumption 8 (spec 007 §10) makes local time a function of ONE host offset function per run, and the Lean model
// is parametric in it (`JsDate.Zone`). UTC-only evidence proves nothing about it, so this grid runs the pinned TZ matrix
// of D-17: every zone below, in a child Node process started with that `TZ`, exports
//  - its offset table at millisecond precision, `Date.UTC(local fields of t) - t` (never `getTimezoneOffset`'s
//    minutes): the offset at the start of the range and every transition (instant, new offset) up to its end, each
//    found by a 6-hour scan and a bisection to the millisecond; and
//  - the rows: the local getters and `getTimezoneOffset` at instants on both sides of transitions and inside overlaps,
//    `UTC(x)` (the local `Date` constructor, `new Date(y, m, d, h, min, s, ms)`, which is TimeClip(UTC(MakeDate(…))))
//    at local times before, inside and after gaps and overlaps, and every local setter, on receivers around
//    transitions, on ordinary instants and on NaN.
// The table and the rows are a SNAPSHOT (`packages/translate/test/fixtures/date-local-time/zones.json`, written by
// `node scripts/grids/date-zones.mjs --snapshot > packages/translate/test/fixtures/date-local-time/zones.json`) that records the Node, ICU and tzdata versions it came from,
// because they differ between machines (`.node-version` pins Node 22 for CI; tzdata moves). The Lean grid is rendered
// from the snapshot, so it is byte-identical everywhere; `packages/translate/test/date-local-time.test.ts` re-derives the
// snapshot from the live Node and fails on any difference, naming both version sets. The Lean side instantiates
// `JsDate.Zone.ofTable` from each zone's table; any disagreement between the model and Node fails the Lean build. A
// row where V8 disagreed with §21.4.1.26 would be a finding against realm.8's engine half; the model does not adapt.

import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

/** The pinned TZ matrix (D-17 decision 10). */
export const ZONES = [
  "UTC",
  "America/New_York",
  "Europe/London",
  "Australia/Lord_Howe",
  "Asia/Kathmandu",
  "Pacific/Apia",
  "America/Sao_Paulo",
  "Europe/Amsterdam",
  "Antarctica/Troll",
]

/** The table covers [1800-01-01, 2041-01-01) UTC; every row instant lies inside it. */
export const RANGE_START = Date.UTC(1800, 0, 1)
export const RANGE_END = Date.UTC(2041, 0, 1)
const STEP = 6 * 3600000

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
export const SNAPSHOT = path.join(ROOT, "packages/translate/test/fixtures/date-local-time/zones.json")

const check = (condition, message) => {
  if (!condition) throw new Error(`grid consistency: ${message}`)
}

/** `Date.UTC(local fields of t) - t`: the offset at `t`, in ms. */
function offsetAt(t) {
  const d = new Date(t)
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()) - t
}

/** The offset table of the current `TZ`: the offset at `RANGE_START`, and each (instant, new offset) after it. */
export function offsetTable() {
  const o0 = offsetAt(RANGE_START)
  const transitions = []
  let t = RANGE_START
  let o = o0
  while (t < RANGE_END) {
    const u = Math.min(t + STEP, RANGE_END)
    if (offsetAt(u) !== o) {
      // the first instant in (t, u] whose offset differs from o
      let lo = t
      let hi = u
      while (hi - lo > 1) {
        const mid = lo + Math.floor((hi - lo) / 2)
        if (offsetAt(mid) === o) lo = mid
        else hi = mid
      }
      o = offsetAt(hi)
      transitions.push([hi, o])
      t = hi
    } else t = u
  }
  return { o0, transitions }
}

/** The local fields of a local time value `x` (its UTC fields), as the local `Date` constructor takes them. */
const fieldsOf = (x) => {
  const d = new Date(x)
  return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()]
}
/** `TimeClip(UTC(x))` per Node: the local constructor of the fields of `x` (no year in 0-99 is in range). */
const nodeUtc = (x) => new Date(...fieldsOf(x)).getTime()

export const GETTERS = ["getFullYear", "getMonth", "getDate", "getDay", "getHours", "getMinutes", "getSeconds", "getMilliseconds"]
/** The local setters and how many optional arguments each takes after its first. */
export const SETTERS = [
  ["setMilliseconds", 0],
  ["setSeconds", 1],
  ["setMinutes", 2],
  ["setHours", 3],
  ["setDate", 0],
  ["setMonth", 1],
  ["setFullYear", 2],
]
/** Ordinary instants every zone is read at: the epoch, its neighbours, a leap day, a time with every field set, two
 * pre-1970 instants (1938, 1874) and 2011. */
const ORDINARY = [0, -1, 86399999, 951782400000, 1709164800123, -1000000000000, -3000000000000, 1300000000000]
/** Setter calls on ordinary receivers: absent and present optional arguments, carries, NaN and an infinity. */
const ORDINARY_SETS = [
  ["setMilliseconds", [0]],
  ["setMilliseconds", [1000]],
  ["setSeconds", [59]],
  ["setSeconds", [60, 999]],
  ["setMinutes", [90]],
  ["setMinutes", [0, 0, 0]],
  ["setHours", [0]],
  ["setHours", [23, 59, 59, 999]],
  ["setHours", [24]],
  ["setHours", [-1, 30]],
  ["setHours", [2, Number.NaN]],
  ["setDate", [1]],
  ["setDate", [31]],
  ["setDate", [0]],
  ["setMonth", [1]],
  ["setMonth", [12, 31]],
  ["setMonth", [-1]],
  ["setFullYear", [2024]],
  ["setFullYear", [1900, 1, 29]],
  ["setFullYear", [2000, Number.POSITIVE_INFINITY]],
]
/** Transitions near these years carry the row clusters (each zone's eras of D-17's matrix, and its first transition). */
const ERA_YEARS = [1847, 1883, 1909, 1916, 1918, 1937, 1940, 1945, 1968, 1971, 1986, 1996, 2005, 2011, 2017, 2018, 2024]

function nodeSet(member, t, args) {
  const d = new Date(t)
  const r = d[member](...args)
  check(Object.is(r, d.getTime()), `${member} returns the new time value`)
  return r
}

/** The rows of the current `TZ`, computed by this Node. */
export function zoneRows(table) {
  const rows = []
  const get = (t) => {
    const d = new Date(t)
    for (const g of GETTERS) rows.push({ k: "get", member: g, t, v: d[g]() })
    // §21.4.4.11: `(t - LocalTime(t)) / msPerMinute`, exact; V8 truncates it to an integer (a finding, below)
    const exact = -offsetAt(t) / 60000
    const v = d.getTimezoneOffset()
    check(Number.isInteger(exact) ? Object.is(v, exact) || (v === 0 && exact === 0) : v === Math.trunc(exact), `getTimezoneOffset at ${t} is ${exact} or its truncation`)
    rows.push({ k: "get", member: "getTimezoneOffset", t, v, exact })
  }
  for (const t of ORDINARY) get(t)
  rows.push(...[...GETTERS, "getTimezoneOffset"].map((g) => ({ k: "get", member: g, t: Number.NaN, v: Number.NaN })))
  for (const t of ORDINARY) for (const [member, args] of ORDINARY_SETS) rows.push({ k: "set", member, t, args, v: nodeSet(member, t, args) })
  for (const [member, args] of ORDINARY_SETS) rows.push({ k: "set", member, t: Number.NaN, args, v: nodeSet(member, Number.NaN, args) })
  // the transitions of the era clusters: the first transition, and the first of each era year
  const picked = []
  const seen = new Set()
  table.transitions.forEach(([t], i) => {
    const year = new Date(t).getUTCFullYear()
    if ((i === 0 || ERA_YEARS.includes(year)) && !seen.has(year)) {
      seen.add(year)
      picked.push(i)
    }
  })
  for (const i of picked) {
    const [T, oa] = table.transitions[i]
    const ob = i === 0 ? table.o0 : table.transitions[i - 1][1]
    // the instants on both sides of the transition, and inside the repeated local times of an overlap
    const instants = [T - 1, T, T + 1]
    if (oa < ob) instants.push(T + Math.floor((ob - oa) / 2))
    for (const t of instants) get(t)
    // local times before, at, inside and after the gap or overlap: UTC(x), and setHours / setDate landing on them
    const lo = T + Math.min(oa, ob)
    const hi = T + Math.max(oa, ob)
    const locals = [lo - 1, lo, lo + Math.floor((hi - lo) / 2), hi - 1, hi]
    for (const x of locals) {
      rows.push({ k: "utc", x, v: nodeUtc(x) })
      const [y, mo, d, h, mi, s, ms] = fieldsOf(x)
      // a receiver at local noon of that day (a skipped day's noon lands on the next day: whatever Node says)
      const noon = new Date(y, mo, d, 12).getTime()
      rows.push({ k: "set", member: "setHours", t: noon, args: [h, mi, s, ms], v: nodeSet("setHours", noon, [h, mi, s, ms]) })
      // a receiver two days earlier at that local time of day, moved onto the day
      const before = new Date(y, mo, d - 2, h, mi, s, ms).getTime()
      rows.push({ k: "set", member: "setDate", t: before, args: [d], v: nodeSet("setDate", before, [d]) })
    }
  }
  for (const row of rows) {
    if (row.k !== "utc") check(row.t === row.t ? row.t >= RANGE_START && row.t < RANGE_END : true, `row instant ${row.t} inside the table`)
  }
  return rows
}

/** The snapshot of every zone, each from a child Node process started with its `TZ`. */
export function liveSnapshot(nodePath = process.execPath) {
  const self = fileURLToPath(import.meta.url)
  const zones = ZONES.map((zone) => JSON.parse(execFileSync(nodePath, [self, "--zone"], { env: { ...process.env, TZ: zone }, encoding: "utf8", maxBuffer: 1 << 28 })))
  const versions = JSON.parse(execFileSync(nodePath, ["-p", "JSON.stringify({ node: process.versions.node, icu: process.versions.icu, tz: process.versions.tz })"], { encoding: "utf8" }))
  return { versions, range: [RANGE_START, RANGE_END], zones }
}

/** A number in the snapshot: NaN and the infinities as strings (JSON has no such numbers). */
const enc = (v) => (Number.isNaN(v) ? "NaN" : v === Infinity ? "Infinity" : v === -Infinity ? "-Infinity" : Object.is(v, -0) ? "-0" : v)
const dec = (v) => (v === "NaN" ? Number.NaN : v === "Infinity" ? Infinity : v === "-Infinity" ? -Infinity : v === "-0" ? -0 : v)
const encRow = (r) => ({ ...r, ...(r.t !== undefined ? { t: enc(r.t) } : {}), ...(r.args ? { args: r.args.map(enc) } : {}), v: enc(r.v) })
const decRow = (r) => ({ ...r, ...(r.t !== undefined ? { t: dec(r.t) } : {}), ...(r.args ? { args: r.args.map(dec) } : {}), v: dec(r.v) })

export function encodeSnapshot(snapshot) {
  const zones = snapshot.zones.map((z) => ({ ...z, rows: z.rows.map(encRow) }))
  return `${JSON.stringify({ ...snapshot, zones })}\n`
}

export function readSnapshot() {
  const raw = JSON.parse(readFileSync(SNAPSHOT, "utf8"))
  return { ...raw, zones: raw.zones.map((z) => ({ ...z, rows: z.rows.map(decRow) })) }
}

/* ---------------- the Lean grid ---------------- */

const int = (n) => (n < 0n ? `(${n})` : `${n}`)
const intN = (n) => int(BigInt(n))
function lit(v) {
  if (Number.isNaN(v)) return ".nan"
  if (v === Infinity) return ".posInf"
  if (v === -Infinity) return ".negInf"
  if (!Number.isInteger(v)) return ".frac"
  return `(.int ${intN(v)})`
}
const show = (v) => (Object.is(v, -0) ? "-0" : String(v))
const cell = (t) => (Number.isNaN(t) ? "JsDate.nanCell" : `(JsDate.cellOfInt ${intN(t)})`)
const some = (v) => (v === undefined ? "none" : `(some ${lit(v)})`)
const leanName = (zone) => `zone${zone.replace(/[^A-Za-z]/g, "")}`

function setterCall(member, t, args) {
  const optionals = SETTERS.find(([m]) => m === member)[1]
  const rest = Array.from({ length: optionals }, (_, i) => some(args[i + 1]))
  return `JsDate.${member} ${cell(t)} ${lit(args[0])}${rest.length > 0 ? ` ${rest.join(" ")}` : ""}`
}

function guard(row) {
  if (row.k === "get" && row.member === "getTimezoneOffset" && Number.isFinite(row.exact) && !Number.isInteger(row.exact)) {
    check(row.v === Math.trunc(row.exact), `V8's getTimezoneOffset at ${row.t} truncates ${row.exact}`)
    return `#guard JsDate.getTimezoneOffset ${cell(row.t)} = .frac -- V8 FINDING (realm.8 engine half): new Date(${show(row.t)}).getTimezoneOffset() is ${show(row.v)} in Node, §21.4.4.11 gives ${row.exact} (a seconds offset; V8 truncates to whole minutes)`
  }
  if (row.k === "get") return `#guard JsDate.${row.member} ${cell(row.t)} = ${lit(row.v)} -- new Date(${show(row.t)}).${row.member}() is ${show(row.v)}`
  if (row.k === "utc") return `#guard JsDate.timeClip (JsDate.utcOfLocal ${intN(row.x)}) = ${lit(row.v)} -- new Date(${fieldsOf(row.x).join(", ")}).getTime() is ${show(row.v)}`
  return `#guard (${setterCall(row.member, row.t, row.args)} : JsResult Unit JsNum).run = some (.ok ${lit(row.v)}) -- new Date(${show(row.t)}).${row.member}(${row.args.map(show).join(", ")}) is ${show(row.v)}`
}

export function generate() {
  const snapshot = readSnapshot()
  const guards = []
  for (const zone of snapshot.zones) {
    const name = leanName(zone.zone)
    const pairs = zone.table.transitions.map(([t, o]) => `(${intN(t)}, ${intN(o)})`)
    guards.push(`-- ${zone.zone}: ${zone.table.transitions.length} transitions in the table, ${zone.rows.length} rows`)
    guards.push(`def ${name} : JsDate.Zone := JsDate.Zone.ofTable ${intN(zone.table.o0)} [${pairs.join(", ")}]`)
    guards.push("section")
    guards.push(`attribute [local instance] ${name}`)
    for (const row of zone.rows) guards.push(guard(row))
    guards.push("end")
  }
  const v = snapshot.versions
  return {
    title: "TsLean.Lib.DateZone (local time in the pinned TZ matrix)",
    component: "ECMA-262 §21.4.1.25-26 and §21.4.4, T-P6-54",
    imports: ["import TsLean.Lib.DateZone"],
    intro: [
      "Local time of `lean/TsLean/Lib/DateZone.lean` (realm.8, spec 007 §10) against Node in",
      `every zone of D-17's TZ matrix (${snapshot.zones.map((z) => z.zone).join(", ")}).`,
      `Snapshot from Node ${v.node}, ICU ${v.icu}, tzdata ${v.tz}`,
      "(`packages/translate/test/fixtures/date-local-time/zones.json`; the live re-derivation",
      "is `packages/translate/test/date-local-time.test.ts`). Each zone is",
      "`JsDate.Zone.ofTable` of its offset table (ms precision, `Date.UTC(local fields of t) - t`,",
      "1800 to 2040); the rows are the local getters and `getTimezoneOffset` around transitions",
      "and inside overlaps, `UTC(x)` (Node's local constructor) before, inside and after gaps",
      "and overlaps, and every local setter on receivers around transitions, ordinary",
      "instants and NaN. A `getTimezoneOffset` row whose exact value is not an integer (an",
      "LMT offset with seconds) is a V8 FINDING against realm.8's engine half: V8 truncates",
      "§21.4.4.11's `(t - LocalTime(t)) / msPerMinute` to whole minutes; the model keeps the",
      "exact non-integral Number (`frac`) and does not adapt (D-17).",
    ],
    guards,
  }
}

/* ---------------- CLI ---------------- */

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--zone")) {
    const table = offsetTable()
    process.stdout.write(JSON.stringify({ zone: process.env.TZ, table, rows: zoneRows(table).map(encRow) }))
  } else if (process.argv.includes("--snapshot")) {
    // The snapshot on stdout (no script writes a repository path, T-TRK-08): redirect it to the fixture.
    const live = liveSnapshot()
    process.stdout.write(encodeSnapshot({ ...live, zones: live.zones.map((z) => ({ ...z, rows: z.rows.map(decRow) })) }))
    console.error(`date-zones: snapshot from Node ${live.versions.node}, ICU ${live.versions.icu}, tzdata ${live.versions.tz}`)
  } else {
    console.error(`usage: node scripts/grids/date-zones.mjs --snapshot > ${path.relative(ROOT, SNAPSHOT)}`)
    process.exitCode = 2
  }
}
