import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { translate } from "../../translate/src/translation.ts"
import { prepareWorkspace, processToolchain, readLakefile, resolveLake } from "../../cli/src/lean/index.ts"
import { ZONE_ENV, runDrt, zoneProblem } from "../src/run.ts"
import type { DrtFunction, DrtReport, OracleCommand } from "../src/run.ts"
// @ts-expect-error -- a plain ES module of the grid generators, with no declaration file
import { readSnapshot, ZONES } from "../../../scripts/grids/date-zones.mjs"

/* T-P6-54: the DRT runs a Date program that reads local time once per zone of D-17's TZ matrix (UTC, New York,
 * London, Lord Howe, Kathmandu, Apia, Sao Paulo, Amsterdam, Troll). The zone is the PROCESS's (realm.8: one host
 * offset function per run, `TZ` never reassigned), so each zone is a run in a child process started with `TZ` = the
 * zone and `TSL_ZONE` = its offset table at ms precision (the pinned `zones.json`, re-derived from the live Node by
 * `packages/translate/test/date-local-time.test.ts`); the real `tsl-oracle`, built once, instantiates
 * `TsLean.JsDate.Zone` from it (`Zone.ofEnv`). Each report records its zone; the test lists the zones covered. The
 * canaries show, in Node, the inputs realm.7 and realm.8 exclude. */

const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = "packages/drt/test/fixtures/date-zones"
const REL = `${FIXTURE}/input.ts`
const ROOT = "TslZones"
const SEED = 0x7e0f0654
const CASES = 60

interface SnapshotZone {
  readonly zone: string
  readonly table: { readonly o0: number; readonly transitions: readonly (readonly [number, number])[] }
}

/** A zone's offset table in the {@link ZONE_ENV} form `o0;t1:o1;…`. */
export const tableText = (z: SnapshotZone): string => [String(z.table.o0), ...z.table.transitions.map(([t, o]) => `${t}:${o}`)].join(";")

let modules: readonly TsirModule[] = []
let oracle: OracleCommand
let functions: DrtFunction[] = []
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

beforeAll(async () => {
  const { program, outcomes } = await extractTypeValid(`${REPO}/${FIXTURE}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  modules = program.modules.filter((m) => m.path === REL)
  const translation = translate(modules, { root: ROOT })
  expect(translation.projectRefusals).toEqual([])
  functions = translation.oracle.map((e) => ({
    key: e.key, module: e.module, name: e.name, exportName: e.exportName, kind: e.kind, exported: e.exported, params: e.params,
    result: e.result, throws: e.throws, refused: e.refused, modulePath: join(REPO, e.module), mutatesParams: [], mutatesCaptures: false, async: false,
  }))
  const dir = mkdtempSync(join(tmpdir(), "tsl-date-zones-"))
  dirs.push(dir)
  const problem = prepareWorkspace(dir, { repository: REPO, packageName: readLakefile(REPO).name!, root: ROOT, proofs: null, oracle: { exe: "tsl-oracle", root: `${ROOT}.Oracle` } })
  expect(problem).toBeNull()
  for (const [rel, text] of Object.entries(translation.files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true })
    writeFileSync(join(dir, rel), text)
  }
  const built = processToolchain(resolveLake(), { timeoutMs: 900000 }).build(dir, ["tsl-oracle"])
  expect(built.exit, [...built.diagnostics.map((d) => d.message), ...built.lines].join("\n")).toBe(0)
  oracle = { command: join(dir, ".lake/build/bin/tsl-oracle"), args: [], cwd: dir }
}, 1800000)

/** One DRT run in `zone`, in a child Node whose `TZ` and {@link ZONE_ENV} are the zone's. */
function runInZone(zone: SnapshotZone, env: Readonly<Record<string, string>> = {}, stated = true): DrtReport {
  const dir = mkdtempSync(join(tmpdir(), "tsl-date-zone-run-"))
  dirs.push(dir)
  const input = join(dir, "run.json")
  writeFileSync(input, JSON.stringify({ functions, tsir: modules, modules: [{ path: REL, tsirHash: "0".repeat(64) }], oracle, seed: SEED, cases: CASES, timeoutMs: 8000, zone: stated ? { name: zone.zone, table: tableText(zone) } : null }))
  const out = execFileSync(process.execPath, ["--no-warnings", join(REPO, FIXTURE, "run-zone.ts"), input], {
    cwd: join(REPO, FIXTURE),
    env: { ...process.env, TZ: zone.zone, [ZONE_ENV]: tableText(zone), ...env },
    encoding: "utf8",
  })
  return JSON.parse(out) as DrtReport
}

describe("the DRT runs a local-time Date program once per zone of the matrix (T-P6-54)", () => {
  it("every zone: every function run, 0 divergences, the report records the zone; the zones covered are the matrix", { timeout: 3600000 }, () => {
    const zones = readSnapshot().zones as SnapshotZone[]
    expect(zones.map((z) => z.zone)).toEqual(ZONES)
    const covered: string[] = []
    for (const zone of zones) {
      const report = runInZone(zone)
      expect(report.zone).toBe(zone.zone)
      expect(report.notRun, zone.zone).toEqual([])
      expect(report.divergences, zone.zone).toEqual([])
      expect(report.harness, zone.zone).toEqual([])
      expect(report.totals.functions).toBe(functions.length)
      // every function agreed on values (a run that compares nothing proves nothing)
      for (const f of report.functions) expect(f.ok, `${zone.zone} ${f.key}`).toBeGreaterThan(0)
      expect(report.verdict, zone.zone).toBe("pass")
      covered.push(report.zone!)
    }
    // the zones covered (the acceptance line asks the run to list them)
    console.log(`date-zones: DRT zones covered: ${covered.join(", ")}`)
    expect(covered).toEqual(ZONES)
  })

  it("an oracle of the wrong zone is caught: New York's table under TZ=UTC diverges", { timeout: 1800000 }, () => {
    const zones = readSnapshot().zones as SnapshotZone[]
    const ny = zones.find((z) => z.zone === "America/New_York")!
    const utc = zones.find((z) => z.zone === "UTC")!
    // Node is in UTC but the oracle inherits New York's table, so the run cannot state a zone (zoneProblem refuses
    // it): a model whose offset function is not Node's must show divergences. This is the DRT rule of spec 007 §10:
    // the oracle's zone is the run's.
    const report = runInZone(utc, { [ZONE_ENV]: tableText(ny) }, false)
    expect(report.zone).toBeUndefined()
    expect(report.verdict).toBe("fail")
    expect(report.divergences.map((d) => d.key)).toContain(`v:${REL}#hourOf`)
  })
})

describe("realm.8 runs one zone per process; the canaries are the inputs realm.7 and realm.8 exclude (Node witnesses)", () => {
  it("a run whose process is not in its zone is refused before anything runs (TZ or the table differs)", async () => {
    const zone = { name: "America/New_York", table: "0" }
    expect(zoneProblem(zone, { TZ: "America/New_York", [ZONE_ENV]: "0" })).toBeNull()
    expect(zoneProblem(zone, { TZ: "UTC", [ZONE_ENV]: "0" })).toMatch(/TZ is UTC/)
    expect(zoneProblem(zone, { [ZONE_ENV]: "0" })).toMatch(/TZ is unset/)
    expect(zoneProblem(zone, { TZ: "America/New_York", [ZONE_ENV]: "1" })).toMatch(/TSL_ZONE/)
    expect(zoneProblem(zone, { TZ: "America/New_York" })).toMatch(/TSL_ZONE/)
    await expect(runDrt({ functions: [], codec: undefined as never, oracle: { command: "true", args: [], cwd: REPO }, modules: [], seed: 1, casesPerFunction: 1, timeoutMs: 1000, profile: "test", zone })).rejects.toThrow(/drt: a run in zone America\/New_York/)
  })

  it("TZ reassigned mid-run: one process answers two offset functions (realm.8 excludes it; reported, not enforced)", () => {
    const script = `const a = new Date(0).getHours(); process.env.TZ = "America/New_York"; const b = new Date(0).getHours(); process.stdout.write(JSON.stringify([a, b]))`
    const out = JSON.parse(execFileSync(process.execPath, ["-e", script], { env: { ...process.env, TZ: "UTC" }, encoding: "utf8" })) as number[]
    expect(out).toEqual([0, 19])
  })

  it("Object.create(Date.prototype), a Date whose prototype was changed, a cross-realm Date (realm.7 excludes them)", () => {
    expect(() => (Object.create(Date.prototype) as Date).getHours()).toThrow(TypeError)
    const moved = Object.setPrototypeOf(new Date(0), Object.prototype) as Date
    expect(() => moved.getHours()).toThrow(TypeError)
    // a cross-realm Date: not `instanceof Date`, its members are the other realm's %Date.prototype%'s
    const script = `const vm = require("node:vm"); const d = vm.runInNewContext("new Date(0)"); process.stdout.write(JSON.stringify([d instanceof Date, Object.getPrototypeOf(d) === Date.prototype, Date.prototype.getHours.call(d)]))`
    expect(JSON.parse(execFileSync(process.execPath, ["-e", script], { env: { ...process.env, TZ: "UTC" }, encoding: "utf8" }))).toEqual([false, false, 0])
  })
})
