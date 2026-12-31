import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { Worker } from "node:worker_threads"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { whenEnded } from "../src/left-threads.ts"
import { openDifferentialProbe } from "../src/probe.ts"
import { generateCases, openCaseProbe, runDrt } from "../src/run.ts"
import { mergeReports } from "../src/report.ts"
import type { DrtFunction, DrtOptions } from "../src/run.ts"
import type { DrtReport } from "../src/report.ts"

/* T-P6-281: what the DRT gate reports when the runner's worker gets no processor time. A park (`Atomics.wait` with a
 * bound) is such a worker on any machine. The gate agrees when the worker comes back, and when it does not the run has
 * failed (a `harness` record): nothing is known about the module, so there is no `divergence` in either case.
 * The rows need `Worker.cpuUsage` (Node 24.6); without it the runner measures by the clock on the wall (tsrunner.test.ts). */
const MODULE = `
const park = (ms: number): void => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms) }
export function lateSettle(): number { setTimeout(() => park(1700), 0); return 7 }
export function lateCall(): number { park(2500); return 7 }
export function lostSettle(): number { setTimeout(() => park(Infinity), 0); return 7 }
export function lostCall(): number { park(Infinity); return 7 }
export function loops(): number { for (;;) { /* uses the processor */ } }
export function loopsLater(): number { setTimeout(() => { for (;;) { /* uses the processor */ } }, 0); return 7 }
`
/** A faithful oracle: every function of the module answers 7; the synchronization probe (EL-COMP-009 §7.1) an error that names it. */
const ORACLE = `
let buffer = ""
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  buffer += chunk
  for (let nl = buffer.indexOf("\\n"); nl >= 0; nl = buffer.indexOf("\\n")) {
    const { fn } = JSON.parse(buffer.slice(0, nl))
    buffer = buffer.slice(nl + 1)
    process.stdout.write(JSON.stringify(fn.startsWith("v:m.ts#") ? { ok: { int: "7" } } : { error: "unknown function " + fn }) + "\\n")
  }
})
`
const execPath = (process as unknown as { execPath: string }).execPath

describe.runIf(typeof (Worker.prototype as unknown as { cpuUsage?: unknown }).cpuUsage === "function")("the DRT gate and a worker without processor time (T-P6-281)", () => {
  const NUM: TsirType = { k: "num" }
  const codec = valueCodec(typeTable([]))
  let dir: string
  let oracle: { command: string; args: string[]; cwd: string }
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "tsl-starved-"))
    writeFileSync(join(dir, "m.ts"), MODULE)
    writeFileSync(join(dir, "oracle.mjs"), ORACLE)
    oracle = { command: execPath, args: [join(dir, "oracle.mjs")], cwd: dir }
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  // A row leaves a parked thread behind that was told to stop. The next one starts nothing of the same module beside it, and would wait for its end only as
  // long as its short patience. So its end is waited for here, with a time of its own.
  beforeEach(async () => expect(await whenEnded(pathToFileURL(join(dir, "m.ts")).href, 60_000), "a thread that an earlier row left at m.ts has not ended 60 s after it was told to stop").toBeNull(), 70_000)

  const fnOf = (name: string, mutatesCaptures: boolean): DrtFunction => ({
    key: `v:m.ts#${name}`, module: "m.ts", name, kind: "function", exported: true, params: [], result: NUM, throws: null, refused: null,
    modulePath: join(dir, "m.ts"), mutatesParams: [], mutatesCaptures, async: false,
  })
  const run = (name: string, mutatesCaptures: boolean, over: Partial<DrtOptions> = {}): Promise<DrtReport> =>
    runDrt({ functions: [fnOf(name, mutatesCaptures)], codec, oracle, modules: [], seed: 1, casesPerFunction: 1, timeoutMs: 1000, profile: "test", ...over })

  for (const [isolation, mutatesCaptures] of [["a shared worker", false], ["a worker per call", true]] as const) {
    it(`a worker that comes back late, in a call or in a settle, agrees (${isolation})`, async () => {
      for (const name of ["lateCall", "lateSettle"]) {
        const report = await run(name, mutatesCaptures)
        expect(report.divergences, name).toEqual([])
        expect(report.harness, name).toEqual([])
        expect(report.totals, name).toMatchObject({ cases: 1, ok: 1 })
        expect(report.verdict, name).toBe("pass")
      }
    }, 60000)

    it(`a settle the runner gave up is a harness failure, not a \`fault\`: the function is not judged and the gate fails (${isolation})`, async () => {
      const report = await run("lostSettle", mutatesCaptures, { patienceMs: 400 })
      expect(report.divergences).toEqual([])
      expect(report.harness).toHaveLength(1)
      expect(report.harness[0]).toMatchObject({ key: "v:m.ts#lostSettle", caseIndex: 0, input: [] })
      expect(report.harness[0]!.detail).toContain("whether the module leaves a runner fault is undecided: ")
      expect(report.harness[0]!.detail).toContain("was given up 1500 ms after it started")
      // It may be this function's fault, so its case does not count as agreeing (T-P6-604).
      expect(report.functions[0]).toMatchObject({ cases: 1, ok: 0, harness: 1, divergences: 0 })
      expect(report.totals).toMatchObject({ harness: 1, divergences: 0 })
      expect(report.verdict).toBe("fail")
      expect(mergeReports([report])).toEqual(report)
    }, 60000)

    it(`a call the runner gave up is a harness failure, not \`timeout/ok\` (${isolation})`, async () => {
      const report = await run("lostCall", mutatesCaptures, { patienceMs: 400 })
      expect(report.divergences).toEqual([])
      expect(report.harness).toHaveLength(1)
      expect(report.harness[0]!.detail).toContain("node runner: the call was given up 1400 ms after it started")
      expect(report.functions[0]).toMatchObject({ harness: 1, divergences: 0 })
      expect(report.verdict).toBe("fail")
    }, 60000)

    it(`a module that uses the processor for ever is a divergence, as before: \`timeout/ok\` in a call, \`fault\` in a settle (${isolation})`, async () => {
      const looping = await run("loops", mutatesCaptures)
      expect(looping.divergences.map((d) => [d.kind, d.status])).toEqual([["timeout/ok", "confirmed"]])
      const blocked = await run("loopsLater", mutatesCaptures)
      expect(blocked.divergences.map((d) => d.kind)).toEqual(["fault"])
      expect(blocked.divergences[0]!.detail).toContain("blocked the worker for more than")
      expect([...looping.harness, ...blocked.harness]).toEqual([])
    }, 120000)
  }

  /** The worker's `n`-th run of the function parks for ever; the runs before it loop. The count outlives the worker. */
  const loopsUntil = (n: number): string => {
    const name = `loopsUntil${n}`
    writeFileSync(join(dir, `${name}.ts`), `
import { appendFileSync, readFileSync } from "node:fs"
export function ${name}(): number {
  appendFileSync(${JSON.stringify(join(dir, `${name}.log`))}, "x")
  if (readFileSync(${JSON.stringify(join(dir, `${name}.log`))}, "utf8").length >= ${n}) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0)
  for (;;) { /* uses the processor */ }
}
`)
    return name
  }
  it("the re-run of a time-sensitive case and the confirmation of a divergence keep the run's patience", async () => {
    for (const n of [2, 3]) {
      const name = loopsUntil(n)
      const report = await runDrt({
        functions: [{ ...fnOf(name, false), modulePath: join(dir, `${name}.ts`) }], codec, oracle, modules: [], seed: 1, casesPerFunction: 1, timeoutMs: 500, patienceMs: 5000, profile: "test",
      })
      // The patience is long enough for a loaded machine to give a loop its 3000 ms, and shorter than the default by far.
      // Parked in the re-run (six times the budget), it is a harness failure; parked in the confirmation, the divergence did not reproduce.
      expect(report.harness.map((h) => h.detail.includes("the call was given up 8000 ms after it started")), name).toEqual(n === 2 ? [true] : [])
      expect(report.divergences.map((d) => [d.kind, d.status]), name).toEqual(n === 2 ? [] : [["timeout/ok", "flaky"]])
      expect(report.verdict, name).toBe("fail")
    }
  }, 50000)

  it("a probe of an Effect function passes its patience on: a run given up is a harness failure", async () => {
    mkdirSync(join(dir, "node_modules"))
    symlinkSync(dirname(createRequire(import.meta.url).resolve("effect/package.json")), join(dir, "node_modules", "effect"))
    writeFileSync(join(dir, "e.ts"), `
import { Effect } from "effect"
export const lost = (): Effect.Effect<number> => Effect.sync(() => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0); return 7 })
`)
    const never: TsirType = { k: "lib", model: "lib:ts/never#type", args: [] } as unknown as TsirType
    const fn: DrtFunction = { ...fnOf("lost", false), modulePath: join(dir, "e.ts"), effect: { success: NUM, failure: never, ports: [] } }
    const probe = openCaseProbe({ codec, timeoutMs: 1000, patienceMs: 400, oracle }, "per-call")
    try {
      const { verdict } = await probe.runCase(fn, generateCases(fn, 1, 1, codec, undefined)[0]!)
      expect(verdict).toMatchObject({ bucket: "harness" })
      expect((verdict as { detail: string }).detail).toContain("starved: the call was given up 1400 ms after it started")
    } finally {
      probe.close()
    }
  }, 40000)

  it("a probe passes its patience on, and its run carries the undecided settle apart from a fault", async () => {
    const probe = openDifferentialProbe({ codec, timeoutMs: 500, patienceMs: 400, oracle }, "per-call")
    try {
      const { ts, faults } = await probe.run(fnOf("lostSettle", false), [])
      expect(ts).toMatchObject({ k: "returned", value: 7 })
      expect(faults).toMatchObject([{ undecided: true }])
    } finally {
      probe.close()
    }
  }, 60000)
})
