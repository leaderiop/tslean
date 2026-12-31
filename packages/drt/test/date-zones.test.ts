import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../../translate/src/index.ts"
import { prepareWorkspace, processToolchain, readLakefile, resolveLake } from "../../cli/src/lean/index.ts"
import { runDrt } from "../src/run.ts"
import { ZONE_ENV, zonelessProblem, zoneProblem } from "../src/run-zone.ts"
import { mergeReports } from "../src/report.ts"
import type { DrtFunction, OracleCommand } from "../src/run.ts"
import type { DrtReport } from "../src/report.ts"
import { ZONES, tableText } from "../src/zones.ts"
// @ts-expect-error -- a plain ES module of the grid generators, with no declaration file
import { readSnapshot } from "../../../scripts/grids/date-zones.mjs"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const recorded = recordings(import.meta.url)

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

let modules: readonly TsirModule[] = []
let oracle: OracleCommand
let functions: DrtFunction[] = []
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

beforeAll(async () => {
  const { program, outcomes } = await recorded(`${REPO}/${FIXTURE}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  modules = program.modules.filter((m) => m.path === REL)
  const translation = translate(modules, { root: ROOT })
  expect(translation.projectRefusals).toEqual([])
  functions = translation.oracle.map((e) => ({
    key: e.key, module: e.module, name: e.name, exportName: e.exportName, kind: e.kind, exported: e.exported, params: e.params,
    result: e.result, throws: e.throws, refused: e.refused, modulePath: join(REPO, e.module), mutatesParams: [], mutatesCaptures: false, async: false,
    // as `corpusFunctions` (packages/cli/src/pipeline/drt-corpus.ts) maps it
    ...(e.readsLocalTime === true ? { readsLocalTime: true } : {}),
  }))
  expect(functions.every((f) => f.readsLocalTime === true)).toBe(true)
  const dir = mkdtempSync(join(tmpdir(), "tsl-date-zones-"))
  dirs.push(dir)
  const problem = prepareWorkspace(dir, { repository: REPO, packageName: readLakefile(REPO).name!, root: ROOT, oracle: { exe: "tsl-oracle", root: `${ROOT}.Oracle` } })
  expect(problem).toBeNull()
  for (const [rel, text] of Object.entries(translation.files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true })
    writeFileSync(join(dir, rel), text)
  }
  const built = processToolchain(resolveLake(), { timeoutMs: 900000 }).build(dir, ["tsl-oracle"])
  expect(built.exit, [...built.diagnostics.map((d) => d.message), ...built.lines].join("\n")).toBe(0)
  oracle = { command: join(dir, ".lake/build/bin/tsl-oracle"), args: [], cwd: dir }
}, 1800000)

interface RunOptions {
  /** Overrides of the child's environment; `null` removes the variable. */
  readonly env?: Readonly<Record<string, string | null>>
  /** The run states its zone (`DrtOptions.zone`). */
  readonly stated?: boolean
  readonly functions?: readonly DrtFunction[]
}

/** The run ended with another exit code than 0; the message is its stderr. */
class Refused extends Error {}

/** One DRT run in `zone`, in a child Node whose `TZ` and {@link ZONE_ENV} are the zone's (unless `env` overrides them). */
function runInZone(zone: SnapshotZone, options: RunOptions = {}): DrtReport {
  const dir = mkdtempSync(join(tmpdir(), "tsl-date-zone-run-"))
  dirs.push(dir)
  const input = join(dir, "run.json")
  const stated = options.stated ?? true
  writeFileSync(input, JSON.stringify({ functions: options.functions ?? functions, tsir: modules, modules: [{ path: REL, tsirHash: "0".repeat(64) }], oracle, seed: SEED, cases: CASES, timeoutMs: 8000, zone: stated ? { name: zone.zone, table: tableText(zone.table) } : null }))
  const env: Record<string, string | undefined> = { ...process.env, TZ: zone.zone, [ZONE_ENV]: tableText(zone.table) }
  for (const [key, value] of Object.entries(options.env ?? {})) {
    if (value === null) delete env[key]
    else env[key] = value
  }
  const run = runCommand(process.execPath, ["--no-warnings", join(REPO, FIXTURE, "run-zone.ts"), input], { cwd: join(REPO, FIXTURE), env, limitMs: 600_000 })
  if (run.code !== 0) throw new Refused(run.stderr)
  return JSON.parse(run.stdout) as DrtReport
}

/** The stderr of a child run that fails (its `runDrt` throws). */
function refusalOf(run: () => unknown): string {
  try {
    run()
  } catch (failure) {
    if (failure instanceof Refused) return failure.message
    throw failure
  }
  throw new Error("the run was not refused")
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
    // it), and a zone-less run of a program that reads local time with TSL_ZONE set is refused too (zonelessProblem).
    // With the functions' readsLocalTime dropped, which bypasses both guards, a model whose offset function is not
    // Node's must show divergences. This is the DRT rule of spec 007 §10: the oracle's zone is the run's.
    const unflagged = functions.map(({ readsLocalTime: _, ...f }) => f)
    const report = runInZone(utc, { env: { [ZONE_ENV]: tableText(ny.table) }, stated: false, functions: unflagged })
    expect(report.zone).toBeUndefined()
    expect(report.verdict).toBe("fail")
    expect(report.divergences.map((d) => d.key)).toContain(`v:${REL}#hourOf`)
  })
})

describe("a run that states no zone (the CLI's `ts-lean drt`) of a program that reads local time (T-P6-54, review F4)", () => {
  /** A zone-less run in UTC under the name `tz`. */
  const utcRun = (tz: string): DrtReport => runInZone((readSnapshot().zones as SnapshotZone[]).find((z) => z.zone === "UTC")!, { env: { TZ: tz, [ZONE_ENV]: null }, stated: false })

  it("is refused in a process that is not in UTC, or whose TSL_ZONE is set, before anything runs", { timeout: 600000 }, () => {
    const zones = readSnapshot().zones as SnapshotZone[]
    const ny = zones.find((z) => z.zone === "America/New_York")!
    // the host in Berlin, TSL_ZONE unset: the oracle would answer in UTC and Node in Berlin (one spurious divergence
    // per local-time function before the guard)
    expect(refusalOf(() => runInZone(ny, { env: { TZ: "Europe/Berlin", [ZONE_ENV]: null }, stated: false }))).toMatch(/drt: v:\S+ reads local time \(realm\.8\) and the run states no zone: the oracle answers in UTC \(TSL_ZONE unset\) while Node answers in the process's zone Europe\/Berlin/)
    // TZ unset: the host's zone (whatever it is) is resolved, never assumed UTC
    expect(refusalOf(() => runInZone(ny, { env: { TZ: "America/New_York", [ZONE_ENV]: null }, stated: false }))).toMatch(/process's zone America\/New_York/)
    // in UTC but with a table nothing checks
    expect(refusalOf(() => runInZone(ny, { env: { TZ: "UTC" }, stated: false }))).toMatch(/reads local time \(realm\.8\) and the run states no zone, but TSL_ZONE is set/)
  })

  it("runs in UTC with TSL_ZONE unset, agrees with the oracle and reports the zone as UTC", { timeout: 1800000 }, () => {
    for (const tz of ["UTC", "Etc/UTC"]) {
      const report = utcRun(tz)
      expect(report.zone, tz).toBe("UTC")
      expect(report.divergences, tz).toEqual([])
      expect(report.harness, tz).toEqual([])
      expect(report.verdict, tz).toBe("pass")
    }
  })

  it("zonelessProblem: only a program that reads local time needs UTC; GMT's +00:00 counts as UTC", () => {
    const plain = functions.map(({ readsLocalTime: _, ...f }) => f)
    expect(zonelessProblem(plain, { [ZONE_ENV]: "0" }, "Europe/Berlin")).toBeNull()
    expect(zonelessProblem(functions, {}, "Europe/Berlin")).toMatch(/process's zone Europe\/Berlin/)
    expect(zonelessProblem(functions, {}, "Etc/Unknown")).toMatch(/process's zone Etc\/Unknown/)
    for (const z of ["UTC", "Etc/UTC", "Etc/GMT", "GMT", "+00:00"]) expect(zonelessProblem(functions, {}, z), z).toBeNull()
    expect(zonelessProblem(functions, { [ZONE_ENV]: "0" }, "UTC")).toMatch(/TSL_ZONE is set/)
  })

  it("mergeReports keeps the shards' zone and rejects shards of different zones (review F3)", { timeout: 1800000 }, () => {
    const report = utcRun("UTC")
    expect(report.functions.length).toBeGreaterThan(1)
    const half = Math.floor(report.functions.length / 2)
    const a: DrtReport = { ...report, functions: report.functions.slice(0, half) }
    const b: DrtReport = { ...report, functions: report.functions.slice(half) }
    const merged = mergeReports([a, b])
    expect(merged.zone).toBe("UTC")
    expect(merged.functions.map((f) => f.key)).toEqual(report.functions.map((f) => f.key))
    expect(() => mergeReports([a, { ...b, zone: "America/New_York" }])).toThrow("drt: shard reports of different runs")
    const { zone: _a, ...zonelessA } = a
    const { zone: _b, ...zonelessB } = b
    expect(() => mergeReports([a, zonelessB])).toThrow("drt: shard reports of different runs")
    expect(mergeReports([zonelessA, zonelessB]).zone).toBeUndefined()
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
    expect(runCommand(process.execPath, ["-e", script], { env: { ...process.env, TZ: "UTC" } })).toMatchObject({ code: 0, stdout: "[0,19]" })
  })

  it("Object.create(Date.prototype), a Date whose prototype was changed, a cross-realm Date (realm.7 excludes them)", () => {
    expect(() => (Object.create(Date.prototype) as Date).getHours()).toThrow(TypeError)
    const moved = Object.setPrototypeOf(new Date(0), Object.prototype) as Date
    expect(() => moved.getHours()).toThrow(TypeError)
    // a cross-realm Date: not `instanceof Date`, its members are the other realm's %Date.prototype%'s
    const script = `const vm = require("node:vm"); const d = vm.runInNewContext("new Date(0)"); process.stdout.write(JSON.stringify([d instanceof Date, Object.getPrototypeOf(d) === Date.prototype, Date.prototype.getHours.call(d)]))`
    expect(runCommand(process.execPath, ["-e", script], { env: { ...process.env, TZ: "UTC" } })).toMatchObject({ code: 0, stdout: "[false,false,0]" })
  })
})
