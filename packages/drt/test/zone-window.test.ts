import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { fractionText } from "@ts-lean/tsir"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../../translate/src/index.ts"
import { prepareWorkspace, processToolchain, readLakefile, resolveLake } from "../../cli/src/lean/index.ts"
import { ZONE_ENV } from "../src/run-zone.ts"
import type { DrtFunction, OracleCommand } from "../src/run.ts"
import type { DrtReport } from "../src/report.ts"
import type { DrtZone } from "../src/run-zone.ts"
import { GREGORIAN_CYCLE, RANGE_END, ZONES, zoneOf } from "../src/zones.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const recorded = recordings(import.meta.url)

/* T-P6-80: the oracle's zone after the end of its offset table (spec 007 §10 *The window of the table*). A zone that
 * still changes its offset after 2041 is given with the table of the 400 years from there, which `TsLean.JsDate.Zone`
 * repeats: its offsets are Node's up to the last time value, and a run of many cases reports no divergence that is the
 * table's. What it does report in the matrix is V8's truncated `getTimezoneOffset` of an offset with seconds. */

const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = "packages/drt/test/fixtures/date-zones"
const REL = `${FIXTURE}/input.ts`
const ROOT = "TslZoneWindow"
const LAST_TIME = 8.64e15

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

let zones: readonly DrtZone[] = []
let modules: readonly TsirModule[] = []
let functions: readonly DrtFunction[] = []
let oracle: OracleCommand
const lean = processToolchain(resolveLake(), { timeoutMs: 900000 })

beforeAll(async () => {
  zones = await Promise.all(ZONES.map(zoneOf))
  const { program } = await recorded(`${REPO}/${FIXTURE}/tsconfig.json`)
  modules = program.modules.filter((m) => m.path === REL)
  const translation = translate(modules, { root: ROOT })
  functions = translation.oracle.map((e) => ({
    key: e.key, module: e.module, name: e.name, exportName: e.exportName, kind: e.kind, exported: e.exported, params: e.params,
    result: e.result, throws: e.throws, refused: e.refused, modulePath: join(REPO, e.module), mutatesParams: [], mutatesCaptures: false, async: false,
    ...(e.readsLocalTime === true ? { readsLocalTime: true } : {}),
  }))
  const dir = mkdtempSync(join(tmpdir(), "tsl-zone-window-"))
  dirs.push(dir)
  expect(prepareWorkspace(dir, { repository: REPO, packageName: readLakefile(REPO).name!, root: ROOT, oracle: { exe: "tsl-oracle", root: `${ROOT}.Oracle` } })).toBeNull()
  for (const [rel, text] of Object.entries(translation.files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true })
    writeFileSync(join(dir, rel), text)
  }
  const built = lean.build(dir, ["tsl-oracle"])
  expect(built.exit, [...built.diagnostics.map((d) => d.message), ...built.lines].join("\n")).toBe(0)
  oracle = { command: join(dir, ".lake/build/bin/tsl-oracle"), args: [], cwd: dir }
}, 1800000)

/** The start of the tail and its transitions, from the text of a zone; `null` for a zone with no tail. */
function tailOf(zone: DrtZone): { readonly start: number; readonly transitions: readonly number[] } | null {
  const [, start, tail] = zone.table.split("|")
  return tail === undefined ? null : { start: Number(start), transitions: tail.split(";").slice(1).map((e) => Number(e.split(":")[0])) }
}

/** Node's offsets (ms) at `instants` in `zone`. After 2041 every offset is a whole number of minutes, so
 * `getTimezoneOffset` is exact, and it is not what the table was derived from. */
function nodeOffsets(zone: string, instants: readonly number[]): number[] {
  const dir = mkdtempSync(join(tmpdir(), "tsl-zone-window-node-"))
  dirs.push(dir)
  const file = join(dir, "instants.json")
  writeFileSync(file, JSON.stringify(instants))
  const script = `process.stdout.write(JSON.stringify(JSON.parse(require("node:fs").readFileSync(${JSON.stringify(file)}, "utf8")).map((t) => new Date(t).getTimezoneOffset() * -60000 + 0)))`
  return JSON.parse(outputOf(process.execPath, ["-e", script], { env: { ...process.env, TZ: zone } })) as number[]
}

/** The offsets of `TsLean.JsDate.Zone.parse` of `table` at `instants`, per Lean. */
function leanOffsets(table: string, instants: readonly number[]): number[] {
  const text = `import TsLean.Lib.DateZone
def instants : List Int := (${JSON.stringify(instants.join(" "))}.splitOn " ").filterMap String.toInt?
#eval IO.println (match TsLean.JsDate.Zone.parse ${JSON.stringify(table)} with
  | some z => " ".intercalate (instants.map fun t => toString (z.off t))
  | none => "no zone")
`
  const r = lean.elaborate(REPO, { name: "zone-window", file: "ZoneWindow.lean", text })
  const said = [...r.lines, ...r.diagnostics.map((d) => d.message)].join("\n").trim()
  expect(r.exit, said).toBe(0)
  return said.split(" ").map(Number)
}

/** Whether a divergence is the engine finding of spec 007 §10: `getTimezoneOffset` at an instant before the zone's first
 * standard time, whose offset has seconds: Node answers the exact value truncated to whole minutes, Lean a fraction. */
function isTruncatedOffset(zone: DrtZone, d: DrtReport["divergences"][number]): boolean {
  if (d.key !== `v:${REL}#offsetOf`) return false
  const [first, ...transitions] = zone.table.split("|")[0]!.split(";")
  const exact = -Number(first) / 60000
  const [input] = d.minimal!.input as readonly { readonly int: string }[]
  return !Number.isInteger(exact) && Number(input!.int) < Number(transitions[0]!.split(":")[0]) &&
    d.minimal!.node === `ok {"int":"${Math.trunc(exact)}"}` && d.minimal!.lean === `{"ok":{"frac":"${fractionText(exact)}"}}`
}

describe("the zone of a DRT run after 2041 (T-P6-80)", () => {
  it("has a tail exactly where Node still changes the offset, and its text fits the environment", () => {
    expect(zones.filter((z) => tailOf(z) !== null).map((z) => z.name)).toEqual(["America/New_York", "Europe/London", "Australia/Lord_Howe", "Europe/Amsterdam", "Antarctica/Troll"])
    for (const zone of zones) {
      const tail = tailOf(zone)
      if (tail !== null) {
        expect(tail.start).toBe(RANGE_END)
        expect(tail.transitions).toHaveLength(800) // two a year, and none beyond the cycle
        expect(tail.transitions.every((t) => t > RANGE_END && t < RANGE_END + GREGORIAN_CYCLE)).toBe(true)
      }
      expect(zone.table.length, zone.name).toBeLessThan(32768) // Linux allows 128 KiB for one variable
    }
  })

  it("gives Node's offset in every zone of the matrix, from 2041 to the last time value", { timeout: 1800000 }, () => {
    const cycles = Math.floor((LAST_TIME - RANGE_END) / GREGORIAN_CYCLE)
    const spread = Array.from({ length: 2000 }, (_, i) => RANGE_END + Math.floor(((LAST_TIME - RANGE_END) / 1999) * i))
    for (const zone of zones) {
      const near = (tailOf(zone)?.transitions ?? []).flatMap((t, i) => [0, 1 + (i % (cycles - 1)), cycles].flatMap((k) => [t + k * GREGORIAN_CYCLE - 1, t + k * GREGORIAN_CYCLE]))
      // the first two were false divergences of the table that ended in 2041 (New York, London)
      const edges = [1034221125927361, 173194478241583, RANGE_END - 1, RANGE_END, ...[1, 2, cycles].flatMap((k) => [RANGE_END + k * GREGORIAN_CYCLE - 1, RANGE_END + k * GREGORIAN_CYCLE]), LAST_TIME]
      const instants = [...edges, ...near, ...spread].filter((t) => t <= LAST_TIME)
      expect(instants.length).toBeGreaterThan(2000)
      const node = nodeOffsets(zone.name, instants)
      const model = leanOffsets(zone.table, instants)
      expect(model).toHaveLength(instants.length)
      expect(instants.flatMap((t, i) => (model[i] === node[i] ? [] : [`${zone.name} at ${t}: Lean ${model[i]}, Node ${node[i]}`]))).toEqual([])
    }
  })

  it("5000 cases per function in every zone, seeds 2, 3 and 4: the only divergences are V8's truncated getTimezoneOffset", { timeout: 3600000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-zone-window-runs-"))
    dirs.push(dir)
    const others: string[] = []
    let truncated = 0
    for (const seed of [2, 3, 4]) for (const zone of zones) {
      const input = join(dir, "run.json")
      writeFileSync(input, JSON.stringify({ functions, tsir: modules, modules: [{ path: REL, tsirHash: "0".repeat(64) }], oracle, seed, cases: 5000, timeoutMs: 8000, zone }))
      const stdout = outputOf(process.execPath, ["--no-warnings", join(REPO, FIXTURE, "run-zone.ts"), input], { cwd: join(REPO, FIXTURE), env: { ...process.env, TZ: zone.name, [ZONE_ENV]: zone.table }, limitMs: 900_000 })
      const report = JSON.parse(stdout) as DrtReport
      expect(report).toMatchObject({ zone: zone.name, notRun: [], harness: [] })
      expect(report.totals).toMatchObject({ functions: functions.length, cases: 5000 * functions.length })
      for (const d of report.divergences) {
        if (isTruncatedOffset(zone, d)) {
          truncated += 1
          expect(report.verdict).toBe("fail") // a finding is reported as any divergence, never dropped
        } else others.push(`${zone.name}, seed ${seed}: ${JSON.stringify(d)}`)
      }
    }
    expect(others).toEqual([])
    expect(truncated).toBeGreaterThan(0)
  })
})
