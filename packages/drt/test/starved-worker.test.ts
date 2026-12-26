import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Worker } from "node:worker_threads"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { openDifferentialProbe } from "../src/probe.ts"
import { mergeReports, runDrt } from "../src/run.ts"
import type { DrtFunction, DrtOptions, DrtReport } from "../src/run.ts"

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

    it(`a settle the runner gave up is a harness failure, not a \`fault\`: the case agrees and the gate fails (${isolation})`, async () => {
      const report = await run("lostSettle", mutatesCaptures, { patienceMs: 400 })
      expect(report.divergences).toEqual([])
      expect(report.harness).toHaveLength(1)
      expect(report.harness[0]).toMatchObject({ key: "v:m.ts#lostSettle", caseIndex: 0, input: [] })
      expect(report.harness[0]!.detail).toContain("whether the module leaves a runner fault is undecided: ")
      expect(report.harness[0]!.detail).toContain("was given up 1500 ms after it started")
      // It belongs to no case: the case counts are those of a run without it.
      expect(report.functions[0]).toMatchObject({ cases: 1, ok: 1, harness: 0, divergences: 0 })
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
