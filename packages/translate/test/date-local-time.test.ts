import { execFileSync } from "node:child_process"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { isDateValueType } from "@ts-lean/tsir/builtins"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { programReadsLocalTime, ZONE_VARIABLE } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
// @ts-expect-error -- a plain ES module of the grid generators, with no declaration file
import { encodeSnapshot, liveSnapshot, readSnapshot, ZONES } from "../../../scripts/grids/date-zones.mjs"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-54: local time under realm.8 (spec 007 §10, D-17). The local getters, `getTimezoneOffset` and the local setters
 * translate to `lean/TsLean/Lib/DateZone.lean` over the zone instance the emitted module binds with
 * `variable [TsLean.JsDate.Zone]`, so every definition that reads local time (and every caller of one) is parametric in
 * the zone, and only a test or the DRT instantiates one. UTC-only evidence proves nothing about realm.8, so:
 *  - the pinned multi-zone snapshot (`fixtures/date-local-time/zones.json`: the offset tables at ms precision and the
 *    Node rows of `scripts/grids/date-zones.mjs`, with the Node, ICU and tzdata versions it came from) is re-derived
 *    here from the live Node in every zone of the matrix and must be identical (the Lean grid
 *    `lean/TsLean/Tests/GridDateZones.lean` is rendered from it);
 *  - the fixture's functions run in a child Node per zone (`TZ` set) and every answer becomes a `#guard` on the
 *    emitted Lean, through the real compiler, with that zone's `JsDate.Zone.ofTable` as the local instance: instants on
 *    both sides of transitions, inside overlaps, local setters landing in gaps and overlaps, NaN dates. */

const DIR = "packages/translate/test/fixtures/date-local-time"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly number[]
  readonly fails?: "nonIntegral"
}

interface Zone {
  readonly zone: string
  readonly table: { readonly o0: number; readonly transitions: readonly (readonly [number, number])[] }
  readonly rows: readonly { readonly k: string; readonly t?: number; readonly member?: string; readonly exact?: number; readonly v?: number }[]
}

/** The exact `getTimezoneOffset` (§21.4.4.11) of the instants where it is not an integer (an offset with seconds): V8
 * truncates it to whole minutes, a FINDING against realm.8's engine half (D-17); the model keeps the exact
 * non-integral Number (`frac`) and does not adapt. */
function fractionalOffsets(zone: Zone): Map<number, number> {
  const out = new Map<number, number>()
  for (const row of zone.rows) {
    if (row.k === "get" && row.member === "getTimezoneOffset" && typeof row.exact === "number" && !Number.isInteger(row.exact)) {
      expect(row.v, `${zone.zone} at ${row.t}: V8 truncates`).toBe(Math.trunc(row.exact))
      out.set(row.t!, row.exact)
    }
  }
  return out
}

/** The instants of a zone's rows: the ordinary ones, and those on both sides of its first transitions (the snapshot's
 * own picks), NaN last. */
function instantsOf(zone: Zone): number[] {
  const seen = new Set<number>()
  for (const row of zone.rows) if (row.k === "get" && row.member === "getHours" && typeof row.t === "number" && !Number.isNaN(row.t)) seen.add(row.t)
  return [...seen].slice(0, 20).concat([Number.NaN])
}

function rowsOf(zone: Zone): Row[] {
  const rows: Row[] = []
  for (const t of instantsOf(zone)) {
    rows.push({ fn: "hourOf", args: [t] }, { fn: "localFields", args: [t] }, { fn: "offsetOf", args: [t] }, { fn: "viaHelper", args: [t] })
    rows.push({ fn: "setMs", args: [t, 999] }, { fn: "setSec2", args: [t, 59, 1000] }, { fn: "setMin1", args: [t, 90] })
    rows.push({ fn: "setHours1", args: [t, 2] }, { fn: "setHours4", args: [t, 1, 30, 0, 0] }, { fn: "setDay", args: [t, 31] })
    rows.push({ fn: "setMonth2", args: [t, 2, 29] }, { fn: "setYear1", args: [t, 2024] }, { fn: "setYear3", args: [t, 1999, 11, 31] })
    rows.push({ fn: "addDay", args: [t, 1] }, { fn: "addDay", args: [t, -1] }, { fn: "monthEnd", args: [t] })
  }
  rows.push({ fn: "setHours1", args: [0, 1.5], fails: "nonIntegral" })
  return rows
}

function term(v: number, type: TsirType): string {
  if (isDateValueType(type)) return Number.isNaN(v) ? "TsLean.JsDate.nanCell" : `(TsLean.JsDate.cellOfInt ${v < 0 ? `(${BigInt(v)})` : BigInt(v)})`
  if (type.k !== "num") throw new Error(`no Lean term at ${type.k}`)
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (v === Number.POSITIVE_INFINITY) return "TsLean.JsNum.posInf"
  if (v === Number.NEGATIVE_INFINITY) return "TsLean.JsNum.negInf"
  if (!Number.isInteger(v)) return "TsLean.JsNum.frac"
  return `(TsLean.JsNum.int ${v < 0 ? `(${BigInt(v)})` : BigInt(v)})`
}

function result(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(result).join(", ")}]`
  return term(v as number, { k: "num" })
}

/** The fixture's answers in a child Node started with `TZ` = `zone` (one process per zone: the zone is the process's). */
function nodeAnswers(zone: string, rows: readonly Row[], dateParams: Readonly<Record<string, readonly number[]>>): unknown[] {
  const script = `
    const m = await import(${JSON.stringify(join(REPO, REL))})
    const rows = JSON.parse(process.argv[1])
    const dates = JSON.parse(process.argv[2])
    const dec = (v) => (v === "NaN" ? NaN : v)
    const enc = (v) => (Array.isArray(v) ? v.map(enc) : Number.isNaN(v) ? "NaN" : v)
    const out = rows.map((r) => enc(m[r.fn](...r.args.map(dec).map((a, i) => ((dates[r.fn] ?? []).includes(i) ? new Date(a) : a)))))
    process.stdout.write(JSON.stringify(out))`
  const encRows = rows.map((r) => ({ fn: r.fn, args: r.args.map((a) => (Number.isNaN(a) ? "NaN" : a)) }))
  const raw = execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", script, JSON.stringify(encRows), JSON.stringify(dateParams)], {
    env: { ...process.env, TZ: zone },
    encoding: "utf8",
  })
  const dec = (v: unknown): unknown => (Array.isArray(v) ? v.map(dec) : v === "NaN" ? Number.NaN : v)
  return (JSON.parse(raw) as unknown[]).map(dec)
}

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

const leanName = (zone: string): string => `zone${zone.replace(/[^A-Za-z]/g, "")}`
const int = (n: number): string => (n < 0 ? `(${BigInt(n)})` : `${BigInt(n)}`)

describe("local time (realm.8) in the real Lean compiler against Node in every zone of the matrix (T-P6-54)", () => {
  it("the pinned snapshot is what the live Node gives in every zone (offset tables at ms precision, every row)", () => {
    const snapshot = readSnapshot()
    expect(snapshot.zones.map((z: Zone) => z.zone)).toEqual(ZONES)
    expect(Object.keys(snapshot.versions).sort()).toEqual(["icu", "node", "tz"])
    const live = liveSnapshot()
    for (let i = 0; i < ZONES.length; i++) {
      const pinned = JSON.parse(encodeSnapshot({ ...snapshot, zones: [snapshot.zones[i]] })).zones[0]
      const now = JSON.parse(encodeSnapshot({ ...live, zones: [{ ...live.zones[i], rows: [] }] })).zones[0]
      const where = `${ZONES[i]}: snapshot from Node ${snapshot.versions.node} / ICU ${snapshot.versions.icu} / tzdata ${snapshot.versions.tz}, live Node ${live.versions.node} / ICU ${live.versions.icu} / tzdata ${live.versions.tz}`
      expect(now.table, where).toEqual(pinned.table)
      expect(live.zones[i].rows, where).toEqual(pinned.rows)
    }
  })

  it("the emitted module binds the zone; a program that reads no local time is emitted without it", async () => {
    const mod = await fixture()
    expect(programReadsLocalTime([mod])).toBe(true)
    const emitted = moduleText(mod).join("\n")
    expect(emitted).toContain(ZONE_VARIABLE)
    expect(emitted).toMatch(/TsLean\.JsDate\.getHours/)
    expect(emitted).toMatch(/TsLean\.JsDate\.setHours [^\n]* h \(some m\) \(some s\) \(some ms\)/)
    expect(emitted).toMatch(/TsLean\.JsDate\.setHours [^\n]* h none none none/)
    // the rebinding of a local setter: the cell of the new time value
    expect(emitted).toContain("TsLean.JsDate.ofTime =<< TsLean.JsDate.setDate")
    const utcOnly = { ...mod, functions: [] }
    expect(programReadsLocalTime([utcOnly])).toBe(false)
    expect(moduleText(utcOnly).join("\n")).not.toContain(ZONE_VARIABLE)
    // the oracle binds it too, and its `main` reads the DRT's offset table
    const translation = translate([mod])
    const oracle = Object.entries(translation.files).filter(([path]) => path.endsWith("Oracle.lean"))
    expect(oracle.length).toBe(2)
    for (const [, text] of oracle) expect(text).toContain(ZONE_VARIABLE)
    expect(translation.files[`${translation.root}/Oracle.lean`]).toContain("let zone ← TsLean.JsDate.Zone.ofEnv")
  })

  it("each declaration's leanLine is its `def` line in a module that binds the zone (the zone line shifts the block)", async () => {
    const mod = await fixture()
    const translation = translate([mod])
    const file = translation.modules.get(REL)!.file
    const lines = translation.files[file]!.split("\n")
    expect(lines).toContain(ZONE_VARIABLE)
    const decls = [...translation.declarations.values()].filter((d) => d.module === REL && d.kind === "function")
    expect(decls.length).toBe(mod.functions.length)
    for (const d of decls) {
      const name = d.id.slice(d.id.indexOf("#") + 1)
      expect(lines[d.leanLine - 1], `${name} at line ${d.leanLine}`).toMatch(new RegExp(`^\\s*def ${name}(?![\\w'])`))
    }
  })

  it("every row agrees with Node in every zone of the matrix (gap and overlap rows included)", { timeout: 1800000 }, async () => {
    const mod = await fixture()
    const snapshot = readSnapshot()
    const dateParams = Object.fromEntries(mod.functions.map((f) => [f.name, f.params.flatMap((p, i) => (isDateValueType(p.type) ? [i] : []))]))
    const blocks: string[] = []
    let count = 0
    let findings = 0
    for (const zone of snapshot.zones as Zone[]) {
      const rows = rowsOf(zone)
      const answers = nodeAnswers(zone.zone, rows, dateParams)
      const name = leanName(zone.zone)
      const fractional = fractionalOffsets(zone)
      blocks.push(`def ${name} : TsLean.JsDate.Zone := TsLean.JsDate.Zone.ofTable ${int(zone.table.o0)} [${zone.table.transitions.map(([t, o]) => `(${int(t)}, ${int(o)})`).join(", ")}]`)
      blocks.push("section", `attribute [local instance] ${name}`)
      rows.forEach((row, i) => {
        const fn = mod.functions.find((f) => f.name === row.fn)!
        const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, j) => term(row.args[j]!, p.type)).join(" ")})`
        const head = `-- ${zone.zone}: ${row.fn}(${row.args.join(", ")}) — Node: ${JSON.stringify(answers[i])}`
        const exact = row.fn === "offsetOf" ? fractional.get(row.args[0]!) : undefined
        if (exact !== undefined) {
          expect(answers[i], `${zone.zone} offsetOf(${row.args[0]})`).toBe(Math.trunc(exact))
          blocks.push(`${head} — V8 FINDING: §21.4.4.11 gives ${exact}`, `#guard (match ${call}.run with | some (.ok v) => v == TsLean.JsNum.frac | _ => false)`)
          findings += 1
        } else if (row.fails !== undefined) blocks.push(head, `#guard (match ${call}.run with | some (.error (.model .${row.fails})) => true | _ => false)`)
        else blocks.push(head, `#guard (match ${call}.run with | some (.ok v) => v == ${result(answers[i])} | _ => false)`)
        count += 1
      })
      blocks.push("end")
    }
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${blocks.join("\n")}\n`
    const outcome = await lean(text, { name: "DateLocalTimeProbe", runTimeoutMs: 1500000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    expect(count).toBeGreaterThan(9 * 100)
    // the LMT-era rows of the zones whose first offset has seconds (New York, London, Lord Howe, Apia, Amsterdam, …)
    expect(findings).toBeGreaterThan(0)
  })

  it("control: a guard claiming New York's epoch hour is UTC's is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const zone = (readSnapshot().zones as Zone[]).find((z) => z.zone === "America/New_York")!
    const wrong = [
      `def zoneNY : TsLean.JsDate.Zone := TsLean.JsDate.Zone.ofTable ${int(zone.table.o0)} [${zone.table.transitions.map(([t, o]) => `(${int(t)}, ${int(o)})`).join(", ")}]`,
      "attribute [local instance] zoneNY",
      "#guard (match (hourOf (ε := Empty) (TsLean.JsNum.int 0)).run with | some (.ok v) => v == TsLean.JsNum.int 0 | _ => false)",
    ].join("\n")
    const outcome = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${wrong}\n`, { name: "DateLocalTimeControl" })
    expectRejected(outcome, FALSE_GUARD)
  })
})
