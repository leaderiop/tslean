import { execFileSync } from "node:child_process"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { programReadsLocalTime, ZONE_VARIABLE } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
// @ts-expect-error -- a plain ES module of the grid generators, with no declaration file
import { readSnapshot, ZONES } from "../../../scripts/grids/date-zones.mjs"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-55 (D-17; ECMA-262 §21.4.1.32, §21.4.3.2): `new Date(s)` and `Date.parse(s)` of a string translate to
 * `TsLean.JsDate.ofString` / `TsLean.JsDate.parse` (`lean/TsLean/Lib/DateParse.lean`) over the zone instance the emitted
 * module binds (`variable [TsLean.JsDate.Zone]`, realm.8). The fixture runs in a child Node per zone of T-P6-54's matrix
 * (`TZ` set; the zones' offset tables are T-P6-54's pinned snapshot, which `date-local-time.test.ts` re-derives from the
 * live Node) and every answer becomes a `#guard` on the emitted Lean through the real compiler:
 *  - IN_FORMAT strings (date-only forms in UTC, date-time forms in local time, `Z` and `±HH:mm` offsets, expanded years,
 *    TimeClip edges, `T24:00`, illegal element values giving NaN) agree with Node;
 *  - per zone, local date-times on both sides of and INSIDE its transitions (gaps and overlaps, ms precision) agree
 *    with Node (§21.4.1.26: the earliest instant in an overlap, the offset before the transition in a gap);
 *  - OUTSIDE strings fail `unsupported`, whatever V8's lenient parse gives (a value or NaN), and so do the ENGINE_DEFINED
 *    ones (a day the month does not have, which V8 rolls over; an offset hour of 24, which V8 answers NaN). */

const DIR = "packages/translate/test/fixtures/date-string-parse"
const REL = `${DIR}/input.ts`

const IN_FORMAT: readonly string[] = [
  "2020", "2020-02", "2020-02-29", "1970-01-01", "1969-12-31", "+000000-01-01", "-000001-12-31", "+010000-06-15",
  "2020T10:00", "2020-02T10:00", "1970-01-01T00:00", "2020-01-01T10:00", "2020-07-01T10:00:05", "2020-07-01T10:00:05.123",
  "1850-03-01T12:00", "2040-12-31T23:59:59.999", "0000-01-01T00:00", "-000100-01-01T00:00",
  "2020-01-01T10:00Z", "2020-02T10:00Z", "2020-07-01T10:00:05.123Z", "2020-01-01T10:00+05:30", "2020-01-01T10:00-23:59",
  "2020-01-01T10:00+00:00", "2020-01-01T10:00-00:00", "2020-01-01T10:00+23:59",
  "2020-01-01T24:00", "2020-02-29T24:00:00.000Z", "2020-12-31T24:00:00",
  "+275760-09-13T00:00:00.000Z", "+275760-09-13T00:00:00.001Z", "-271821-04-20T00:00:00.000Z", "-271821-04-19T23:59:59.999Z",
  // a local date-time at the TimeClip edge: before 1800 every matrix zone's table keeps its first offset, as V8 does
  // (no local `+275760-09-13T00:00`: after 2040 V8 applies DST by an equivalent year, the table its last offset, so the
  // pinned zone is not the host's there; realm.8 states one offset function, the snapshot covers 1800-2040)
  "-271821-04-20T00:00", "-271821-04-19T23:59:59.999",
  "2020-13-01", "2020-00-01", "2020-01-00", "2020-01-32", "2020-01-01T25:00", "2020-01-01T24:01", "2020-01-01T24:00:01", "2020-01-01T24:00:00.001",
  "2020-01-01T23:60", "2020-01-01T23:59:60", "2020-01-01T10:00+05:60",
]
const OUTSIDE: readonly string[] = [
  "2020-1-1", "2020-01-01 10:00", "2020-01-01t10:00", "2020-01-01T10:00:00.000z", "2020-01-01T10:00:00.5",
  "2020-01-01T10:00:00.1234", "2020-01-01T10:00:00.000+0530", "2020-01-01Z", "2020Z", "-000000-01-01", "+2020-01-01",
  " 2020-01-01", "2020-01-01 ", "2020-01-01T10", "2020-01-01T10Z", "2020-01-01T10:00:00.", "20200101", "", "Jan 1 2020",
  "2020-01-01T10:00:00.000+05",
]
const ENGINE_DEFINED: readonly string[] = ["2019-02-29", "2020-04-31", "2020-02-30T10:00", "2020-01-01T10:00+24:00", "2020-01-01T10:00-24:00"]

type Arg = string | number
interface Row {
  readonly fn: string
  readonly args: readonly Arg[]
  readonly unsupported?: true
}
interface Zone {
  readonly zone: string
  readonly table: { readonly o0: number; readonly transitions: readonly (readonly [number, number])[] }
}

/** Local date-time strings (ms precision) around and inside up to four transitions of a zone after 1970 and its first
 * one: a minute before the earlier local time, it, the middle and the last ms of the gap or overlap, and its end. */
function transitionStrings(zone: Zone): string[] {
  const out: string[] = []
  const all = zone.table.transitions.map(([t, o], i) => ({ t, before: i === 0 ? zone.table.o0 : zone.table.transitions[i - 1]![1], after: o }))
  const changes = all.filter((c) => c.after !== c.before)
  const picks = [...changes.slice(0, 1), ...changes.filter((c) => c.t >= 0).slice(0, 4)]
  for (const c of picks) {
    const lo = c.t + Math.min(c.before, c.after)
    const width = Math.abs(c.after - c.before)
    for (const x of [lo - 60000, lo, lo + Math.floor(width / 2), lo + width - 1, lo + width]) out.push(new Date(x).toISOString().slice(0, 23))
  }
  return [...new Set(out)]
}

function rowsOf(zone: Zone): Row[] {
  const rows: Row[] = []
  for (const s of IN_FORMAT) rows.push({ fn: "parseTime", args: [s] }, { fn: "staticParse", args: [s] })
  for (const s of transitionStrings(zone)) rows.push({ fn: "parseTime", args: [s] }, { fn: "localHour", args: [s] }, { fn: "localHour", args: [`${s}Z`] })
  for (const s of [...OUTSIDE, ...ENGINE_DEFINED]) rows.push({ fn: "parseTime", args: [s], unsupported: true }, { fn: "staticParse", args: [s], unsupported: true })
  rows.push({ fn: "fromIso", args: ["2020", "03", "08", "02", 0] }, { fn: "fromIso", args: ["2020", "11", "01", "01", 0] }, { fn: "fromIso", args: ["2020", "06", "15", "12", 19800 + 11] })
  rows.push({ fn: "fromIso", args: ["2020", "13", "01", "00", 0] }, { fn: "fromIso", args: ["2019", "02", "29", "00", 0], unsupported: true })
  return rows
}

function term(v: Arg, type: TsirType): string {
  if (typeof v === "string") {
    expect(type.k).toBe("str")
    return `(TsLean.JsString.ofString ${JSON.stringify(v)})`
  }
  if (type.k !== "num") throw new Error(`no Lean term at ${type.k}`)
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  return `(TsLean.JsNum.int ${v < 0 ? `(${BigInt(v)})` : BigInt(v)})`
}

/** The fixture's answers in a child Node started with `TZ` = `zone`. */
function nodeAnswers(zone: string, rows: readonly Row[]): number[] {
  const script = `
    const m = await import(${JSON.stringify(join(REPO, REL))})
    const rows = JSON.parse(process.argv[1])
    process.stdout.write(JSON.stringify(rows.map((r) => { const v = m[r.fn](...r.args); return Number.isNaN(v) ? "NaN" : v })))`
  const raw = execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", script, JSON.stringify(rows)], {
    env: { ...process.env, TZ: zone },
    encoding: "utf8",
  })
  return (JSON.parse(raw) as unknown[]).map((v) => (v === "NaN" ? Number.NaN : (v as number)))
}

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

const leanName = (zone: string): string => `zone${zone.replace(/[^A-Za-z]/g, "")}`
const int = (n: number): string => (n < 0 ? `(${BigInt(n)})` : `${BigInt(n)}`)
const zoneDef = (zone: Zone): string =>
  `def ${leanName(zone.zone)} : TsLean.JsDate.Zone := TsLean.JsDate.Zone.ofTable ${int(zone.table.o0)} [${zone.table.transitions.map(([t, o]) => `(${int(t)}, ${int(o)})`).join(", ")}]`

describe("the Date Time String Format parse in the real Lean compiler against Node in every zone of the matrix (T-P6-55)", () => {
  it("the emitted module binds the zone and calls ofString / parse", async () => {
    const mod = await fixture()
    expect(programReadsLocalTime([mod])).toBe(true)
    const emitted = moduleText(mod).join("\n")
    expect(emitted).toContain(ZONE_VARIABLE)
    expect(emitted).toMatch(/TsLean\.JsDate\.ofString s/)
    expect(emitted).toMatch(/TsLean\.JsDate\.parse s/)
    const oracle = Object.entries(translate([mod]).files).filter(([path]) => path.endsWith("Oracle.lean"))
    for (const [, text] of oracle) expect(text).toContain(ZONE_VARIABLE)
    // a program whose only Date call is the parse still binds the zone; one without it does not
    for (const name of ["parseTime", "staticParse"]) {
      const parseOnly = { ...mod, functions: mod.functions.filter((f) => f.name === name) }
      expect(parseOnly.functions.length, name).toBe(1)
      expect(programReadsLocalTime([parseOnly]), name).toBe(true)
    }
    expect(programReadsLocalTime([{ ...mod, functions: [] }])).toBe(false)
  })

  it("every row agrees with Node in every zone (in-format, gap and overlap rows); outside the format and engine-defined fail unsupported", { timeout: 1800000 }, async () => {
    const mod = await fixture()
    const snapshot = readSnapshot()
    expect((snapshot.zones as Zone[]).map((z) => z.zone)).toEqual(ZONES)
    const blocks: string[] = []
    let count = 0
    let local = 0
    let lenient = 0
    for (const zone of snapshot.zones as Zone[]) {
      const rows = rowsOf(zone)
      const answers = nodeAnswers(zone.zone, rows)
      blocks.push(zoneDef(zone), "section", `attribute [local instance] ${leanName(zone.zone)}`)
      rows.forEach((row, i) => {
        const fn = mod.functions.find((f) => f.name === row.fn)!
        const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, j) => term(row.args[j]!, p.type)).join(" ")})`
        const head = `-- ${zone.zone}: ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) — Node: ${answers[i]}`
        if (row.unsupported) {
          if (!Number.isNaN(answers[i]!)) lenient += 1
          blocks.push(head, `#guard (match ${call}.run with | some (.error (.model .unsupported)) => true | _ => false)`)
        } else {
          blocks.push(head, `#guard (match ${call}.run with | some (.ok v) => v == ${term(answers[i]!, { k: "num" })} | _ => false)`)
        }
        count += 1
      })
      local += transitionStrings(zone).length
      blocks.push("end")
    }
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${blocks.join("\n")}\n`
    const outcome = await lean(text, { name: "DateStringParseProbe", runTimeoutMs: 1500000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    expect(count).toBeGreaterThan(9 * 100)
    // the transitions of every zone but UTC gave local rows; V8 gave a value (not NaN) for some unsupported strings
    expect(local).toBeGreaterThan(8 * 10)
    expect(lenient).toBeGreaterThan(9 * 10)
  })

  it("control: a guard claiming New York reads a local date-time as UTC is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const zone = (readSnapshot().zones as Zone[]).find((z) => z.zone === "America/New_York")!
    const wrong = [
      zoneDef(zone),
      `attribute [local instance] ${leanName(zone.zone)}`,
      // Node in New York: 1577890800000; UTC would be 1577872800000
      `#guard (match (parseTime (ε := Empty) (TsLean.JsString.ofString "2020-01-01T10:00")).run with | some (.ok v) => v == TsLean.JsNum.int 1577872800000 | _ => false)`,
    ].join("\n")
    const outcome = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${wrong}\n`, { name: "DateStringParseControl" })
    expectRejected(outcome, FALSE_GUARD)
  })
})
