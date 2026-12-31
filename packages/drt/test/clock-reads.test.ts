import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { programTypeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirModule, ValueCodec } from "@ts-lean/tsir"
import { translate } from "../../translate/src/index.ts"
import { prepareWorkspace, processToolchain, readLakefile, resolveLake } from "../../cli/src/lean/index.ts"
import { openDifferentialProbe } from "../src/probe.ts"
import { describeEffectNode } from "../src/effect-gate.ts"
import { runDrt } from "../src/run.ts"
import { clockWarning, describeNode, mergeReports } from "../src/report.ts"
import { literalPools } from "../src/pools.ts"
import type { DrtFunction, DrtOptions, DrtReport, FunctionReport, LiteralPools, OracleCommand } from "../src/index.ts"
import { openTsRunner } from "../src/tsrunner.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const recorded = recordings(import.meta.url)

/* T-P6-60 (H-18 option (a), EL-COMP-009 §8.1): a run that reads the host clock has other reads than the oracle's, so the
 * DRT excludes the case (`outside: clock-read`), compares every other case of the function, and the report states the
 * excluded paths as PROVEN-only. The program is extracted, translated and built into a real `tsl-oracle`. */

const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = "packages/drt/test/fixtures/clock-reads"
const REL = `${FIXTURE}/input.ts`
const ROOT = "TslClock"

let functions: DrtFunction[] = []
let codec: ValueCodec
let literals: ReadonlyMap<string, LiteralPools>
let oracle: OracleCommand
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

beforeAll(async () => {
  const { program, outcomes } = await recorded(`${REPO}/${FIXTURE}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const modules: readonly TsirModule[] = program.modules.filter((m) => m.path === REL)
  const translation = translate(modules, { root: ROOT })
  expect(translation.projectRefusals).toEqual([])
  codec = valueCodec(programTypeTable(modules))
  literals = new Map(modules.map((m) => [m.path as string, literalPools(m)] as const))
  functions = translation.oracle.map((e) => ({
    key: e.key, module: e.module, name: e.name, exportName: e.exportName, kind: e.kind, exported: e.exported, params: e.params,
    result: e.result, throws: e.throws, refused: e.refused, modulePath: join(REPO, e.module), mutatesParams: [], mutatesCaptures: false, async: false,
    // as `corpusFunctions` (packages/cli/src/pipeline/drt-corpus.ts) maps it; `packages/cli/test/clock-reads.test.ts` checks that
    ...(e.readsClock === true ? { readsClock: true } : {}),
  }))
  const dir = mkdtempSync(join(tmpdir(), "tsl-clock-reads-"))
  dirs.push(dir)
  expect(prepareWorkspace(dir, { repository: REPO, packageName: readLakefile(REPO).name!, root: ROOT, oracle: { exe: "tsl-oracle", root: `${ROOT}.Oracle` } })).toBeNull()
  for (const [rel, text] of Object.entries(translation.files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true })
    writeFileSync(join(dir, rel), text)
  }
  const built = processToolchain(resolveLake(), { timeoutMs: 900000 }).build(dir, ["tsl-oracle"])
  expect(built.exit, [...built.diagnostics.map((d) => d.message), ...built.lines].join("\n")).toBe(0)
  oracle = { command: join(dir, ".lake/build/bin/tsl-oracle"), args: [], cwd: dir }
}, 1800000)

const run = (fns: readonly DrtFunction[]): Promise<DrtReport> => {
  const options: DrtOptions = { functions: fns, codec, literals, oracle, profile: "pr", seed: 0x60, casesPerFunction: 120, timeoutMs: 8000, modules: [{ path: REL, tsirHash: "0".repeat(64) }] }
  return runDrt(options)
}
const named = (name: string): DrtFunction => functions.find((f) => f.name === name)!
const row = (report: DrtReport, name: string): FunctionReport => report.functions.find((f) => f.key === `v:${REL}#${name}`)!

describe("the DRT excludes the cases that read the clock (T-P6-60)", () => {
  it("the functions that can read it are marked", () => {
    expect(functions.filter((f) => f.readsClock === true).map((f) => f.name).sort()).toEqual(["age", "atLeast", "dayOf", "late", "orNow"])
  })

  it("clock paths are excluded and stated PROVEN-only, every other case is compared, and the run passes", { timeout: 600000 }, async () => {
    const report = await run(functions)
    expect(report.divergences).toEqual([])
    expect(report.harness).toEqual([])
    expect(report.verdict).toBe("pass")
    for (const name of ["orNow", "dayOf", "atLeast", "late"]) {
      const f = row(report, name)
      const excluded = f.outside["clock-read"]!
      expect(excluded, name).toBeGreaterThan(0)
      expect(f.ok, name).toBeGreaterThan(0)
      expect(report.warnings, name).toContain(clockWarning(f.key, excluded, f.cases))
    }
    // a throw after the read is excluded too, never compared as an agreeing throw
    expect(row(report, "late").throw).toBe(0)
    // every run of `age` reads the clock: nothing was compared, and the report says so
    expect(row(report, "age")).toMatchObject({ ok: 0, throw: 0, outside: { "clock-read": 120 } })
    expect(report.warnings).toContain(`v:${REL}#age: no case agreed on a value (nothing was compared)`)
    expect(row(report, "double").outside["clock-read"]).toBeUndefined()
    expect(report.warnings.filter((w) => w.includes("PROVEN-only")).length).toBe(5)
    expect(clockWarning("k", 3, 9)).toContain("PROVEN-only")
    // the statement survives the merge of `--jobs` shards
    expect(mergeReports([report])).toEqual(report)
  })

  it("a divergence on a path that reads no clock is still found, and minimised", { timeout: 600000 }, async () => {
    const report = await run([{ ...named("orNow"), modulePath: join(REPO, FIXTURE, "broken.ts") }])
    expect(report.verdict).toBe("fail")
    expect(report.divergences.map((d) => [d.kind, d.status, d.minimal !== null])).toEqual([["ok/ok", "confirmed", true]])
    expect(row(report, "orNow").outside["clock-read"]).toBeGreaterThan(0)
  })

  it("a clock read the model does not have is not excused: without the mark the same cases diverge", { timeout: 600000 }, async () => {
    const { readsClock: _, ...unmarked } = named("orNow")
    // `dayOf` is marked, so the module's runner does observe the clock
    const report = await run([unmarked, named("dayOf")])
    expect(report.verdict).toBe("fail")
    expect(report.divergences.map((d) => d.kind)).toEqual(["ok/ok"])
    expect(row(report, "orNow").outside["clock-read"]).toBeUndefined()
  })

  it("the clock is observed whichever function of the module runs first", { timeout: 600000 }, async () => {
    const report = await run([named("double"), named("orNow")])
    expect(report.verdict).toBe("pass")
    expect(row(report, "orNow").outside["clock-read"]).toBeGreaterThan(0)
  })

  it("the differential probe excludes the same case", { timeout: 600000 }, async () => {
    const probe = openDifferentialProbe({ codec, timeoutMs: 8000, oracle }, "per-module")
    try {
      // an unmarked function of the module first: its runner observes nothing, and the marked one still does
      expect((await probe.run(named("double"), [4])).verdict).toEqual({ bucket: "agree", outcome: "ok" })
      const read = await probe.run(named("orNow"), [undefined])
      expect(read.verdict).toEqual({ bucket: "outside", reason: "clock-read" })
      expect(read.node).toEqual({ k: "clock" })
      expect(describeNode(read.node)).toBe("(the run read the host clock: not compared)")
      expect(describeEffectNode({ k: "other", node: { k: "clock" } })).toBe("the run read the host clock")
      expect((await probe.run(named("orNow"), [4])).verdict).toEqual({ bucket: "agree", outcome: "ok" })
    } finally {
      probe.close()
    }
  })
})

describe("the runner's clock observer (T-P6-60)", () => {
  const call = (exportName: string, ...args: unknown[]) => ({ exportName, kind: "function" as const, async: exportName === "awaited", args })
  it("reports exactly the calls that read the clock, however `Date` is reached, and the module cannot tell", { timeout: 60000 }, async () => {
    const runner = openTsRunner(join(REPO, FIXTURE, "observed.ts"), { timeoutMs: 20000, isolation: "per-module", observeClock: true })
    try {
      const outcomes = await runner.run([
        call("none", 5), call("construct"), call("none", 5), call("now"), call("asString"), call("captured"), call("subclass"), call("subclassOf", 9),
        call("identity", 3), call("awaited"), call("fails"), call("deep"), call("none", 6),
      ])
      const read = (o: (typeof outcomes)[number]): boolean => "clockRead" in o && o.clockRead === true
      expect(outcomes.map((o) => [o.k, read(o)])).toEqual([
        ["returned", false], ["returned", true], ["returned", false], ["returned", true], ["returned", true], ["returned", true], ["returned", true], ["returned", false],
        ["returned", false], ["returned", true], ["threw", true], ["stack", true], ["returned", false],
      ])
      const values = outcomes.map((o) => (o.k === "returned" ? o.value : null))
      expect(values).toEqual([5, true, 5, true, true, true, true, true, [true, true, true, true, true, true, false, true], true, null, null, 6])
    } finally {
      runner.close()
    }
  })

  it("is off unless asked for: no outcome says anything about the clock", { timeout: 60000 }, async () => {
    const runner = openTsRunner(join(REPO, FIXTURE, "observed.ts"), { timeoutMs: 20000, isolation: "per-module" })
    try {
      const [o] = await runner.run([call("now")])
      expect(o).toEqual({ k: "returned", value: true, argsAfter: [], erased: [] })
    } finally {
      runner.close()
    }
  })
})
