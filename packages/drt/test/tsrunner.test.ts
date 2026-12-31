import * as nodeFs from "node:fs"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { Worker } from "node:worker_threads"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { DEFAULT_LOAD_TIMEOUT_MS, DEFAULT_PATIENCE_MS, openTsRunner } from "../src/tsrunner.ts"
import { DEFAULT_SETTLE_MS } from "../src/given-time.ts"
import type { ObjectAt, ObjectCall, TsCall, TsOutcome, TsRunnerOptions } from "../src/tsrunner.ts"
import { FIXTURES } from "./tsrunner.fixtures.ts"
import { measuredStretch, stretchOf } from "./support/stretch.ts"

// The runner interface (D-06): one table covers every outcome. Fixture
// modules live in a per-run temp directory; the runner imports the real `.ts`
// files under Node type stripping, exactly like the corpus.
const fixtureDir = mkdtempSync(path.join(tmpdir(), "tsl-tsrunner-"))
for (const fixture of FIXTURES) writeFileSync(path.join(fixtureDir, fixture.name), fixture.source)
const fixturePath = (name: string): string => path.join(fixtureDir, name)
const BEHAVIOURS = fixturePath("behaviours.ts")

// The repository's Node typings are a narrow shim; the marker-file tests read through this view.
const { existsSync, readFileSync } = nodeFs as unknown as { existsSync(p: string): boolean; readFileSync(p: string, encoding: string): string }

// T-TRK-24: every bound this file puts on the runner's clock (a call budget, a settle bound, a sleep, a timer chain) is
// stretched by ONE factor, so the ORDER the test depends on survives a loaded machine (a 1-minute load of 200 on 12 cores
// stalls a worker thread for hundreds of ms). The factor is measured at file start (`support/stretch.ts`), between a generous floor of 4
// and a cap of 16. A runner and its timers are scaled together, never one without the other: a window that is only widened
// moves the flake to a higher load. Where a test can wait for an event (a fault recorded, a worker's death seen) it waits for
// the event, with `HANG_BOUND_MS` as the bound on a hang only.
const LOAD_FACTOR = await measuredStretch()
const scaled = (ms: number): number => ms * LOAD_FACTOR
// T-P6-193: the settle bound is a clock too, and scaling it with the timers was not enough: the second link of a chain is armed only when the worker
// gets to run the first, so a stall of the worker longer than the rest of the bound cut the chain (the load flakes of the chain and of the nested exit).
// A settle ends as soon as nothing is pending, so where a test wants a timer to be OBSERVED the bound is HANG_BOUND_MS and costs nothing.
// A small settle bound stays only where the test is about the bound itself (LIMIT, F7, F8, pendingAtBound, a spinning timer).
/** The bound on a hang (not a measurement): an event that has not happened by then never will. */
const HANG_BOUND_MS = scaled(20000)

describe("the factor of the bounds (support/stretch.ts)", () => {
  it.each([[[13, 20, 15], 4], [[13, 80, 15], 4], [[81, 13, 15], 5], [[13, 15, 300], 15], [[340, 5000, 300], 16]])("workers that answer after %j ms: %i", (answers, factor) => {
    expect(stretchOf(answers)).toBe(factor)
  })
  it("is measured on workers that answer", async () => {
    const factor = await measuredStretch()
    expect(factor).toBeGreaterThanOrEqual(4)
    expect(factor).toBeLessThanOrEqual(16)
  })
})

interface Emitter {
  on(event: string, listener: (e: unknown) => void): void
  off(event: string, listener: (e: unknown) => void): void
}
const proc = process as unknown as Emitter

const call = (exportName: string, ...args: unknown[]): TsCall => ({ exportName, kind: "function", async: false, args })
const asyncCall = (exportName: string, ...args: unknown[]): TsCall => ({ exportName, kind: "function", async: true, args })
const constant = (exportName: string): TsCall => ({ exportName, kind: "constant", async: false, args: [] })

// Every run in a loop is raced against a watchdog, so a runner that loses a reply fails an assertion naming the iteration instead of hanging the suite.
async function watched<T>(work: Promise<T>, label: string, ms = HANG_BOUND_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const dog = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`watchdog: ${label} did not resolve within ${ms} ms`)), ms) })
  try {
    return await Promise.race([work, dog])
  } finally {
    clearTimeout(timer)
  }
}

/** Poll (every `every` ms) until `done()`, an event the runner will produce; the bound is on a hang only. */
async function until(what: string, done: () => boolean, ms = HANG_BOUND_MS, every = 5): Promise<void> {
  const deadline = Date.now() + ms
  while (!done()) {
    if (Date.now() > deadline) throw new Error(`watchdog: ${what} did not happen within ${ms} ms`)
    await new Promise((resolve) => setTimeout(resolve, every))
  }
}
/** A runner's worker is dropped (`null`) once it died while idle: the death has been seen and the next run starts a fresh one. */
const workerGone = (runner: object): boolean => (runner as { worker: unknown }).worker === null

// T-TRK-33: every worker the runner terminates, as the promise `terminate()` returned. That promise settles on the worker's 'exit' event,
// which is delivered after every message and error the worker still had queued for the host, so "the worker is gone and nothing it said
// reached the host as an uncaught exception" is an EVENT to wait for, not a sleep to guess (the totality rows used a fixed 50 ms grace).
// The wrapper is installed by the beforeAll of the one describe that needs it and restored by the afterAll of the same describe (T-TRK-33 review:
// at file scope it was installed on import and restored by a file-level afterAll, which vitest does not run when `-t` skips every test of the
// file; the unit project runs with `isolate: false` on threads, so the wrapper then stayed on `Worker.prototype` for the next file of the thread).
const terminations: Promise<unknown>[] = []
const realTerminate = Worker.prototype.terminate
function recordTerminations(): void {
  terminations.splice(0)
  Worker.prototype.terminate = function (this: Worker): Promise<number> {
    const done = realTerminate.call(this)
    terminations.push(done)
    return done
  }
}
function stopRecordingTerminations(): void {
  Worker.prototype.terminate = realTerminate
  terminations.splice(0)
}
async function terminationsDelivered(): Promise<void> {
  await watched((async () => {
    while (terminations.length > 0) await Promise.all(terminations.splice(0))
    // One more turn of the loop: whatever an exit queued for the host (an 'error', a rejected promise) has been dispatched.
    await new Promise((resolve) => setTimeout(resolve, 0))
  })(), "the exit of the terminated workers")
}

/** `marks-on-load.ts` in a directory of its own: the module appends a line to ITS log on every load, so a test counts the loads of its module only. */
function markedModule(label: string): { readonly path: string; loads(): number } {
  const dir = path.join(fixtureDir, label)
  mkdirSync(dir)
  const source = FIXTURES.find((f) => f.name === "marks-on-load.ts")!.source
  writeFileSync(path.join(dir, "marks-on-load.ts"), source)
  const log = path.join(dir, "marks-on-load.log")
  return { path: path.join(dir, "marks-on-load.ts"), loads: () => (existsSync(log) ? readFileSync(log, "utf8").split("\n").filter((l) => l === "loaded").length : 0) }
}
/**
 * The positive control of a "starts no worker" proof. A regressed `run()` starts its worker synchronously, before it returns; this is called
 * AFTER that point. A second runner does a full round trip (start a thread, import a module, reply, a marker line written): the host loop has
 * turned over many times, and a worker started before it had at least the same head start. Its own marker is asserted, so a marker mechanism
 * that saw nothing would fail here instead of vouching for an absence.
 */
let controls = 0
async function controlRoundTrip(): Promise<void> {
  const control = markedModule(`control-${controls++}`)
  const runner = openTsRunner(control.path, { timeoutMs: HANG_BOUND_MS, isolation: "per-module" })
  opened.push(runner)
  expect(await runner.run([call("ping")]), "the control runner").toMatchObject([{ k: "returned", value: 1 }])
  expect(control.loads(), "the marker mechanism sees a real load").toBe(1)
}

const opened: { close(): void }[] = []
async function runOnce(modulePath: string, calls: readonly TsCall[], options: Partial<TsRunnerOptions> = {}): Promise<TsOutcome[]> {
  const runner = openTsRunner(modulePath, { timeoutMs: HANG_BOUND_MS, isolation: "per-module", ...options })
  opened.push(runner)
  return runner.run(calls)
}
const one = async (c: TsCall, options: Partial<TsRunnerOptions> = {}): Promise<TsOutcome> => (await runOnce(BEHAVIOURS, [c], options))[0]!
afterAll(() => {
  for (const r of opened) r.close()
})

describe("openTsRunner: returned and threw", () => {
  it("returns a number with the arguments as the callee saw them", async () => {
    expect(await one(call("add", 2, 3))).toEqual({ k: "returned", value: 5, argsAfter: [2, 3], erased: [] })
  })

  it("returns -0 and a constant", async () => {
    const out = await one(call("negZero"))
    expect(out.k === "returned" && Object.is(out.value, -0)).toBe(true)
    expect(await one(constant("answer"))).toMatchObject({ k: "returned", value: 42 })
  })

  it("lets a bigint result and a bigint argument through the clone (no erased fact)", async () => {
    expect(await one(call("big"))).toEqual({ k: "returned", value: 2n ** 70n, argsAfter: [], erased: [] })
    expect(await one(call("bigIn", 41n))).toEqual({ k: "returned", value: 42n, argsAfter: [41n], erased: [] })
  })

  it("reports a symbol, a function or a throwing accessor result as runner: uncloneable", async () => {
    for (const name of ["symbolResult", "functionResult", "getterThrows"]) {
      const out = await one(call(name))
      expect(out, name).toMatchObject({ k: "runner", cause: "uncloneable" })
    }
  })

  it("returns a class instance with the erased fact naming its class", async () => {
    const out = await one(call("instance"))
    expect(out).toMatchObject({ k: "returned", value: { x: 1 }, erased: [{ path: "$", what: "instance", detail: "Point" }] })
  })

  it("records an accessor, symbol keys and an array hole as erased facts", async () => {
    expect(await one(call("accessor"))).toMatchObject({ k: "returned", erased: [{ path: "$.x", what: "accessor" }] })
    expect(await one(call("symbolKeys"))).toMatchObject({ k: "returned", erased: [{ path: "$", what: "symbol-keys" }] })
    expect(await one(call("hole"))).toMatchObject({ k: "returned", erased: [{ path: "$[1]", what: "hole" }] })
  })

  it("reports a thrown Error with its constructor, name and message", async () => {
    expect(await one(call("typeBoom"))).toMatchObject({ k: "threw", thrown: { k: "error", error: { ctor: "TypeError", name: "TypeError", message: "bad type" } } })
    expect(await one(call("boom", "kaput"))).toMatchObject({ k: "threw", thrown: { k: "error", error: { ctor: "Error", message: "kaput" } } })
  })

  it("reports a thrown primitive by value, and an uncloneable thrown value as runner: uncloneable", async () => {
    expect(await one(call("throwValue", "text"))).toMatchObject({ k: "threw", thrown: { k: "value", value: "text" } })
    expect(await one(call("throwValue", { a: 1 }))).toMatchObject({ k: "threw", thrown: { k: "value", value: { a: 1 } } })
    expect(await one(call("throwFunction"))).toMatchObject({ k: "runner", cause: "uncloneable" })
  })

  it("shows a mutation of an argument in argsAfter, also when the call then throws", async () => {
    expect(await one(call("bump", { count: 1 }))).toMatchObject({ k: "returned", value: 2, argsAfter: [{ count: 2 }] })
    expect(await one(call("bumpThenThrow", { count: 1 }))).toMatchObject({ k: "threw", argsAfter: [{ count: 99 }] })
  })

  it("awaits an async return and an async throw", async () => {
    expect(await one(asyncCall("twice", 21))).toMatchObject({ k: "returned", value: 42 })
    expect(await one(asyncCall("asyncBoom", "late"))).toMatchObject({ k: "threw", thrown: { k: "error", error: { message: "late" } } })
  })

  it("reports a shared instance at every path it is reached by (a cycle cut, not a de-duplication)", async () => {
    const out = await one(call("sharedInstance"))
    expect(out).toMatchObject({ k: "returned", erased: [{ path: "$[0]", what: "instance", detail: "Point" }, { path: "$[1]", what: "instance", detail: "Point" }] })
  })

  it("walks a thrown non-Error value and the arguments the call left behind for erased facts", async () => {
    expect(await one(call("throwInstance"))).toMatchObject({ k: "threw", thrown: { k: "value", value: { x: 3 } }, erased: [{ path: "$<thrown>", what: "instance", detail: "Point" }] })
    expect(await one(call("mutateInstance", { x: 0 }))).toMatchObject({ k: "returned", erased: [{ path: "$arg0.x", what: "instance", detail: "Point" }] })
  })

  it("reports at most nine erased facts per call, and looks 64 levels deep", async () => {
    const many = await one(call("manyInstances"))
    expect(many.k === "returned" && many.erased.length).toBe(9)
    expect(await one(call("deepInstance"))).toMatchObject({ k: "returned", erased: [] })
  })

  it("an uncaught exception raised while a call that never resolves is pending belongs to no call: the call times out on its own, and the exception is a fault", async () => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: scaled(400), isolation: "per-module" })
    opened.push(runner)
    const outs = await runner.run([asyncCall("asyncCrash")])
    expect(outs).toEqual([{ k: "timeout", ms: scaled(400) }])
    expect(runner.faults()).toEqual([{ message: "kaput", afterCall: -1, call: 0 }])
  })

  it("a plain Error with the call-stack message is a throw, not stack (only a RangeError is the engine's overflow)", async () => {
    expect(await one(call("fakeStack"))).toMatchObject({ k: "threw", thrown: { k: "error", error: { ctor: "Error", message: "Maximum call stack size exceeded" } } })
  })

  it("reports the engine's call-stack RangeError as stack", async () => {
    expect(await one(call("recurse", 0))).toEqual({ k: "stack" })
  })
})

describe("openTsRunner: faults", () => {
  it("terminates a hang as timeout, and the next call succeeds after the restart", async () => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: scaled(400), isolation: "per-module" })
    opened.push(runner)
    const outs = await runner.run([call("add", 1, 1), call("hang"), call("add", 2, 2)])
    expect(outs.map((o) => o.k)).toEqual(["returned", "timeout", "returned"])
    expect(outs[1]).toEqual({ k: "timeout", ms: scaled(400) })
    expect(outs[2]).toMatchObject({ value: 4 })
    expect(runner.restarts).toBe(1)
    // And in a later run on the same runner.
    expect(await runner.run([call("add", 5, 5)])).toMatchObject([{ k: "returned", value: 10 }])
  })

  it("reports a missing module, a syntax error and a top-level throw as runner: load", async () => {
    for (const name of ["does-not-exist.ts", "syntax-error.ts", "throws-on-load.ts"]) {
      const outs = await runOnce(fixturePath(name), [call("f"), call("f")])
      expect(outs, name).toMatchObject([{ k: "runner", cause: "load" }, { k: "runner", cause: "load" }])
      expect((outs[0] as { message: string }).message).toContain("cannot load module")
    }
  })

  it("reports a load that exceeds loadTimeoutMs as runner: load-timeout, for every queued call", async () => {
    const started = Date.now()
    const outs = await runOnce(fixturePath("hangs-on-load.ts"), [call("f"), call("f")], { loadTimeoutMs: 200 })
    expect(outs).toMatchObject([{ k: "runner", cause: "load-timeout" }, { k: "runner", cause: "load-timeout" }])
    // The option was honoured, not the 60 s default: a bound on a hang, with room for a loaded machine.
    expect(Date.now() - started).toBeLessThan(DEFAULT_LOAD_TIMEOUT_MS / 3)
  })

  it("reports a non-function export as runner: not-callable, and keeps serving", async () => {
    const outs = await runOnce(BEHAVIOURS, [call("notCallable"), call("missing"), call("add", 1, 2)])
    expect(outs).toMatchObject([{ k: "runner", cause: "not-callable" }, { k: "runner", cause: "not-callable" }, { k: "returned", value: 3 }])
  })

  it("reports process.exit in the module, at load or in a call, as runner: died", async () => {
    expect(await one(call("exit"))).toMatchObject({ k: "runner", cause: "died" })
    expect(await runOnce(fixturePath("exits-on-load.ts"), [call("f")])).toMatchObject([{ k: "runner", cause: "died" }])
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation: "per-module" })
    opened.push(runner)
    expect(await runner.run([call("exit"), call("add", 1, 1)])).toMatchObject([{ k: "runner", cause: "died" }, { k: "returned", value: 2 }])
  })

  it("a module that exits at top level resolves three queued calls to died and replaces the worker once", async () => {
    const runner = openTsRunner(fixturePath("exits-on-load.ts"), { timeoutMs: HANG_BOUND_MS, isolation: "per-module" })
    opened.push(runner)
    const outs = await runner.run([call("f"), call("f"), call("f")])
    expect(outs).toMatchObject([{ k: "runner", cause: "died" }, { k: "runner", cause: "died" }, { k: "runner", cause: "died" }])
    expect(runner.restarts).toBe(1)
  })

  it("run([]) resolves to [] and starts no worker", async () => {
    const marked = markedModule("empty-run")
    const runner = openTsRunner(marked.path, { timeoutMs: HANG_BOUND_MS, isolation: "per-module" })
    opened.push(runner)
    expect(await runner.run([])).toEqual([])
    // EVENT proof (T-TRK-33; a fixed 700 ms sleep used to stand here and passed on a stalled host whatever the runner did): `run()` starts its
    // worker synchronously, before it returns, so a runner that starts one for an empty batch has it set by the time this promise resolved.
    // Nothing is waited for, so there is no window a loaded host could miss.
    expect(workerGone(runner)).toBe(true)
    expect(runner.restarts).toBe(0)
    // The marker as well, behind a positive control sequenced after that point (see controlRoundTrip).
    await controlRoundTrip()
    expect(marked.loads()).toBe(0)
    // And the marker does see a load of this very module: one real run on this runner is exactly one load.
    expect(await runner.run([call("ping")])).toMatchObject([{ k: "returned", value: 1 }])
    expect(marked.loads()).toBe(1)
  })

  it("reports arguments the clone cannot carry as runner: uncloneable for that call only", async () => {
    const outs = await runOnce(BEHAVIOURS, [call("add", 1, 2), call("add", () => 1, 2), call("add", 3, 4)])
    expect(outs).toMatchObject([{ k: "returned", value: 3 }, { k: "runner", cause: "uncloneable" }, { k: "returned", value: 7 }])
  })

  it("resolves the pending calls of a closed runner instead of leaving them hanging", async () => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation: "per-module" })
    const pending = runner.run([call("hang")])
    runner.close()
    expect(await pending).toMatchObject([{ k: "runner", cause: "died" }])
  })
})

describe("openTsRunner: isolation", () => {
  it("keeps module state across calls per-module, and resets it per-call", async () => {
    const shared = await runOnce(BEHAVIOURS, [call("countCall"), call("countCall"), call("countCall")], { isolation: "per-module" })
    expect(shared.map((o) => (o as { value: number }).value)).toEqual([1, 2, 3])
    const isolated = await runOnce(BEHAVIOURS, [call("countCall"), call("countCall"), call("countCall")], { isolation: "per-call" })
    expect(isolated.map((o) => (o as { value: number }).value)).toEqual([1, 1, 1])
  })

  it("returns outcomes in call order for a pipelined batch", async () => {
    const calls = Array.from({ length: 50 }, (_, i) => call("add", i, 1))
    const outs = await runOnce(BEHAVIOURS, calls)
    expect(outs.map((o) => (o as { value: number }).value)).toEqual(calls.map((_, i) => i + 1))
  })
})

// Review round 1: the runner's own faults and the exotic values a program can
// build. Every row resolves to an outcome, the host sees no uncaught exception,
// and a value the worker cannot describe does not cost the worker its state.
describe("openTsRunner: the runner's own faults", () => {
  const countOf = (o: TsOutcome | undefined): unknown => (o?.k === "returned" ? o.value : o)

  it("a call whose arguments cannot be cloned leaves no timer behind: the idle worker is not killed and keeps its state", async () => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: scaled(250), isolation: "per-module" })
    opened.push(runner)
    expect(countOf((await runner.run([call("countCall")]))[0])).toBe(1)
    expect(await runner.run([call("add", () => 1, 2)])).toMatchObject([{ k: "runner", cause: "uncloneable" }])
    // RATIO proof: a stale budget timer (armed with the first run, due `scaled(250)` later) fires before this sleep ends (`scaled(900)`): timers fire
    // in expiry order however loaded the host is. The positive control is the run after it: the worker is alive, keeps its state and was never restarted.
    await new Promise((resolve) => setTimeout(resolve, scaled(900)))
    expect(countOf((await runner.run([call("countCall")]))[0])).toBe(2)
    expect(runner.restarts).toBe(0)
  })

  it("a timer that fires with an empty queue is a no-op: fault() never kills an idle, healthy worker", async () => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation: "per-module" })
    opened.push(runner)
    expect(countOf((await runner.run([call("countCall")]))[0])).toBe(1)
    ;(runner as unknown as { fault(o: TsOutcome): void }).fault({ k: "timeout", ms: 5000 })
    expect(runner.restarts).toBe(0)
    expect(countOf((await runner.run([call("countCall")]))[0])).toBe(2)
  })

  it("a second run joining a pending head does not restart the head's clock", async () => {
    const budget = scaled(150)
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: budget, isolation: "per-module" })
    opened.push(runner)
    await runner.run([call("countCall")])
    let firstDone = false
    const first = runner.run([call("hang")]).then((outs) => { firstDone = true; return outs })
    // Order, not elapsed time: a call joins every third of the budget until the head is done. A join that restarted the head's clock would always come
    // before that clock ends, so the head would never time out. How long a loaded machine takes to give the loop its budget does not matter (T-P6-281).
    const joined: Promise<TsOutcome[]>[] = []
    await until("the timeout of the head on its original clock", () => {
      if (!firstDone) joined.push(runner.run([call("countCall")]))
      return firstDone
    }, HANG_BOUND_MS, budget / 3)
    expect(await first).toEqual([{ k: "timeout", ms: budget }])
    expect((await Promise.all(joined)).flat().map((o) => o.k)).toEqual(joined.map(() => "returned"))
  })

  it("an uncloneable head in a pipelined batch hands the clock to the next call, which then times out on its own budget", async () => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: scaled(300), isolation: "per-module" })
    opened.push(runner)
    await runner.run([call("countCall")])
    const outs = await runner.run([call("add", () => 1, 2), call("hang"), call("countCall")])
    expect(outs.map((o) => o.k)).toEqual(["runner", "timeout", "returned"])
    expect(runner.restarts).toBe(1)
  })

  it("a run after close() resolves to died without starting a worker", async () => {
    const marked = markedModule("run-after-close")
    const runner = openTsRunner(marked.path, { timeoutMs: HANG_BOUND_MS, isolation: "per-module" })
    expect(await runner.run([call("ping")])).toMatchObject([{ k: "returned", value: 1 }])
    runner.close()
    expect(marked.loads()).toBe(1)
    expect(await runner.run([call("ping"), call("ping")])).toMatchObject([{ k: "runner", cause: "died", message: "the runner was closed" }, { k: "runner", cause: "died" }])
    // EVENT proof (T-TRK-33; was a fixed 700 ms sleep): close() dropped the worker, and a `run()` on a closed runner that starts one does it
    // synchronously, so it is set by now. Then the marker, behind a positive control sequenced after that run() (see controlRoundTrip).
    expect(workerGone(runner)).toBe(true)
    await controlRoundTrip()
    expect(marked.loads()).toBe(1)
    runner.close()
    expect(await runner.run([call("ping")])).toMatchObject([{ k: "runner", cause: "died" }])
    expect(workerGone(runner)).toBe(true)
    expect(runner.restarts).toBe(0)
  })

  it("a run on a runner closed before its first run resolves to died and never loads the module", async () => {
    const marked = markedModule("closed-before-first-run")
    const runner = openTsRunner(marked.path, { timeoutMs: HANG_BOUND_MS, isolation: "per-call" })
    runner.close()
    expect(await runner.run([call("ping")])).toMatchObject([{ k: "runner", cause: "died" }])
    // EVENT proof (T-TRK-33; was a fixed 700 ms sleep): no worker exists after the run() that a regressed runner would have started it in,
    // then the marker behind a positive control sequenced after that run() (see controlRoundTrip).
    expect(workerGone(runner)).toBe(true)
    await controlRoundTrip()
    expect(marked.loads()).toBe(0)
  })
})

describe("openTsRunner: exotic values and faults (D-06 totality table)", () => {
  beforeAll(recordTerminations)
  afterAll(stopRecordingTerminations)

  interface Row {
    readonly name: string
    readonly call: TsCall
    readonly expect: Record<string, unknown>
    /** `kept`: the worker survives (no restart) and the module counter goes on; `fresh`: the worker was replaced. */
    readonly state: "kept" | "fresh"
  }
  const rows: readonly Row[] = [
    { name: "an Error whose name getter throws", call: call("nameGetterThrows"), expect: { k: "runner", cause: "uncloneable" }, state: "kept" },
    { name: "an Error whose message getter throws", call: call("messageGetterThrows"), expect: { k: "runner", cause: "uncloneable" }, state: "kept" },
    { name: "a thrown Proxy with throwing traps", call: call("throwProxy"), expect: { k: "runner", cause: "uncloneable" }, state: "kept" },
    { name: "a thrown Proxy of an Error with throwing traps", call: call("throwErrorProxy"), expect: { k: "runner", cause: "uncloneable" }, state: "kept" },
    { name: "a returned Proxy with throwing traps", call: call("returnProxy"), expect: { k: "runner", cause: "uncloneable" }, state: "kept" },
    { name: "a Proxy nested in a returned array", call: call("returnProxyInArray"), expect: { k: "runner", cause: "uncloneable" }, state: "kept" },
    { name: "a returned revoked Proxy", call: call("returnRevoked"), expect: { k: "runner", cause: "uncloneable" }, state: "kept" },
    { name: "a circular return (with shared references)", call: call("retCircular"), expect: { k: "returned" }, state: "kept" },
    { name: "a cycle holding an accessor (one fact, not one per lap)", call: call("cycleWithAccessor"), expect: { k: "returned", erased: [{ path: "$.acc", what: "accessor" }] }, state: "kept" },
    { name: "a 60-level diamond (2^60 paths)", call: call("diamond"), expect: { k: "returned" }, state: "kept" },
    { name: "a 100000-deep array", call: call("deepArray"), expect: { k: "stack" }, state: "kept" },
    { name: "a 30 MB string", call: call("hugeString"), expect: { k: "returned" }, state: "kept" },
    { name: "a 2-million element array", call: call("hugeArray"), expect: { k: "returned" }, state: "kept" },
    { name: "a 3-million hole sparse array", call: call("sparseArray"), expect: { k: "returned", erased: expect.arrayContaining([{ path: "$[0]", what: "hole" }]) }, state: "kept" },
    { name: "2 MB written to stdout", call: call("hugeStdout"), expect: { k: "returned", value: 1 }, state: "kept" },
    { name: "a synchronous infinite loop", call: call("hang"), expect: { k: "timeout" }, state: "fresh" },
    { name: "an async microtask infinite loop", call: asyncCall("asyncLoop"), expect: { k: "timeout" }, state: "fresh" },
    { name: "an async macrotask infinite loop", call: asyncCall("asyncLoopMacro"), expect: { k: "timeout" }, state: "fresh" },
    { name: "a never-resolving promise", call: asyncCall("neverResolves"), expect: { k: "timeout" }, state: "fresh" },
    { name: "a thenable, awaited", call: asyncCall("thenable"), expect: { k: "returned", value: 5 }, state: "kept" },
    { name: "a thenable, returned without await", call: call("thenable"), expect: { k: "runner", cause: "uncloneable" }, state: "kept" },
    { name: "a thenable whose then throws", call: asyncCall("thenableThrows"), expect: { k: "threw", thrown: { k: "error", error: { message: "then threw" } } }, state: "kept" },
    { name: "an async stack overflow", call: asyncCall("asyncStack", 0), expect: { k: "stack" }, state: "kept" },
    { name: "an argument mutated to a bigint", call: call("mutateBigint", { x: 0 }), expect: { k: "returned", argsAfter: [{ x: 1n }] }, state: "kept" },
    { name: "an argument mutated to a function", call: call("mutateFunction", { x: 0 }), expect: { k: "runner", cause: "uncloneable" }, state: "kept" },
    { name: "a Date", call: call("dateResult"), expect: { k: "returned", erased: [{ path: "$", what: "instance", detail: "Date" }] }, state: "kept" },
    { name: "a RegExp", call: call("regexpResult"), expect: { k: "returned", erased: [{ path: "$", what: "instance", detail: "RegExp" }] }, state: "kept" },
    { name: "a null-prototype object", call: call("nullProto"), expect: { k: "returned", value: { x: 1 }, erased: [] }, state: "kept" },
    { name: "process.emit(uncaughtException) inside the worker", call: call("emitUncaught"), expect: { k: "returned", value: 1 }, state: "kept" },
    { name: "process.exit in the call", call: call("exit"), expect: { k: "runner", cause: "died" }, state: "fresh" },
  ]

  for (const row of rows) {
    it(`${row.name}: resolves to an outcome in a pipelined batch${row.state === "kept" ? ", the worker and its state survive" : ", the worker is replaced"}`, async () => {
      const uncaught: unknown[] = []
      const onUncaught = (e: unknown): void => { uncaught.push(e) }
      proc.on("uncaughtException", onUncaught)
      proc.on("unhandledRejection", onUncaught)
      try {
        const runner = openTsRunner(BEHAVIOURS, { timeoutMs: row.state === "fresh" ? scaled(500) : 20000, isolation: "per-module" })
        opened.push(runner)
        const outs = await runner.run([call("countCall"), row.call, call("countCall")])
        expect(outs).toHaveLength(3)
        expect(countOf(outs[0])).toBe(1)
        expect(outs[1]).toMatchObject(row.expect)
        expect(countOf(outs[2])).toBe(row.state === "kept" ? 2 : 1)
        expect(runner.restarts).toBe(row.state === "kept" ? 0 : 1)
        // The same row on a per-call runner is as total.
        const isolated = openTsRunner(BEHAVIOURS, { timeoutMs: row.state === "fresh" ? scaled(500) : 20000, isolation: "per-call" })
        opened.push(isolated)
        expect(await isolated.run([row.call])).toMatchObject([row.expect])
        // EVENT proof (T-TRK-33; was a fixed 50 ms grace, which a stalled host reached before a late escape could): every worker the runners
        // above terminated (the per-call one, the replaced per-module one) has delivered its exit, and with it everything it had queued for the host.
        await terminationsDelivered()
      } finally {
        proc.off("uncaughtException", onUncaught)
        proc.off("unhandledRejection", onUncaught)
      }
      expect(uncaught).toEqual([])
    }, scaled(60000))
  }

  function countOf(o: TsOutcome | undefined): unknown {
    return o?.k === "returned" ? o.value : o
  }

  it("a process.exit from a later timer after the return is not lost: the next run still resolves on a fresh worker", async () => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation: "per-module" })
    opened.push(runner)
    expect(await runner.run([call("exitLater", scaled(20))])).toMatchObject([{ k: "returned", value: 1 }])
    // Wait for the exit itself (the idle worker's death, seen by the runner), not for a guess of how long a 20 ms timer takes.
    await until("the exit of the idle worker", () => workerGone(runner))
    expect(await runner.run([call("add", 1, 2)])).toMatchObject([{ k: "returned", value: 3 }])
    // T-P6-196: this said `faults()` is empty. An idle death was dropped, so the DRT gate passed a module that exits after its last case whenever
    // the exit came before the gate asked for the settle. It is a fault, placed after the last reply before it; the next run adds none.
    expect(runner.faults()).toHaveLength(1)
    expect(runner.faults()[0]!.message).toMatch(/killed the worker .*exited with code 5.* after a call returned/)
    expect(runner.faults()[0]).toMatchObject({ afterCall: 0 })
    // `restarts` counts the workers replaced while something was queued; an idle one is replaced by the next run, as before.
    expect(runner.restarts).toBe(0)
  })

  it("T-P6-196: the settle after an idle death resolves at once, and the death is one fault after the last of the calls", async () => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation: "per-module", settleMs: HANG_BOUND_MS })
    opened.push(runner)
    expect(await runner.run([call("add", 1, 2), call("add", 3, 4), call("exitLater", scaled(20))])).toMatchObject([{ value: 3 }, { value: 7 }, { value: 1 }])
    await until("the exit of the idle worker", () => workerGone(runner))
    await watched(runner.settle(), "the settle after an idle death")
    expect(runner.faults()).toHaveLength(1)
    expect(runner.faults()[0]).toMatchObject({ afterCall: 2 })
  })

  // The report quotes the text, and the confirmation of a `fault` looks for the same one on a fresh worker that settles (spec 009 section 8.3: "with the same text").
  it("T-P6-196: every idle death is a fault of its own, with the text of the same death in the final settle", async () => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation: "per-module", settleMs: HANG_BOUND_MS })
    opened.push(runner)
    for (const _ of [0, 1]) {
      expect(await runner.run([call("exitLater", scaled(20))])).toMatchObject([{ k: "returned", value: 1 }])
      await until("the exit of the idle worker", () => workerGone(runner))
    }
    // Queued behind the call, so the third worker dies in the settle and never idle.
    const running = runner.run([call("exitLater", scaled(20))])
    await watched(runner.settle(), "the settle the exit ends")
    expect(await running).toMatchObject([{ k: "returned", value: 1 }])
    const text = runner.faults()[0]!.message
    expect(runner.faults()).toEqual([{ message: text, afterCall: 0 }, { message: text, afterCall: 1 }, { message: text, afterCall: 2 }])
    expect(runner.restarts, "the third death, and only it, was in the settle").toBe(1)
  })

  it("T-P6-196, T-P6-604: past the bound of the fault log an idle death is kept once: it is all that is known of it", async () => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation: "per-module" })
    opened.push(runner)
    const log = (runner as unknown as { faultLog: { message: string; afterCall: number; call?: number }[] }).faultLog
    for (let i = 0; i < 1000; i += 1) log.push({ message: "earlier", afterCall: -1, call: 0 })
    expect(await runner.run([call("exitLater", scaled(20))])).toMatchObject([{ k: "returned", value: 1 }])
    await until("the exit of the idle worker", () => workerGone(runner))
    expect(runner.faults()).toHaveLength(1001)
    expect(runner.faults()[1000]!.message).toContain("killed the worker")
    expect(await runner.run([call("exitLater", scaled(20))])).toMatchObject([{ k: "returned", value: 1 }])
    await until("the second exit of an idle worker", () => workerGone(runner))
    expect(runner.faults()).toHaveLength(1001)
  })

  it("T-P6-196: a worker the runner stops itself (close, a recycle, a timeout) leaves no fault when its exit arrives", async () => {
    const closed = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation: "per-module" })
    const recycled = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation: "per-call" })
    const timedOut = openTsRunner(BEHAVIOURS, { timeoutMs: scaled(500), isolation: "per-module" })
    opened.push(closed, recycled, timedOut)
    expect(await closed.run([call("add", 1, 2)])).toMatchObject([{ k: "returned" }])
    closed.close()
    expect(await recycled.run([call("add", 1, 2)])).toMatchObject([{ k: "returned" }])
    expect(await timedOut.run([asyncCall("neverResolves")])).toMatchObject([{ k: "timeout" }])
    await terminationsDelivered() // each worker's exit has been delivered to its runner
    expect([closed.faults(), recycled.faults(), timedOut.faults()]).toEqual([[], [], []])
  })

  it("a sparse array of 3 million holes yields at most nine erased facts, not three million", async () => {
    const out = await one(call("sparseArray"), { timeoutMs: 20000 })
    expect(out.k === "returned" && out.erased.length).toBeLessThanOrEqual(9)
  })

  it("concurrent runs on one runner and on several runners each resolve in their own order", async () => {
    const shared = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation: "per-module" })
    opened.push(shared)
    const batches = Array.from({ length: 6 }, (_, b) => Array.from({ length: 5 }, (_, i) => call("add", b * 10, i)))
    const sharedOuts = await Promise.all(batches.map((batch) => shared.run(batch)))
    sharedOuts.forEach((outs, b) => expect(outs.map(countOf)).toEqual([0, 1, 2, 3, 4].map((i) => b * 10 + i)))
    const several = batches.map(() => {
      const r = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation: "per-call" })
      opened.push(r)
      return r
    })
    const severalOuts = await Promise.all(batches.map((batch, b) => several[b]!.run(batch)))
    severalOuts.forEach((outs, b) => expect(outs.map(countOf)).toEqual([0, 1, 2, 3, 4].map((i) => b * 10 + i)))
  })
})

// D-06 Amendment A1: a fault that belongs to no call. The reproduction of C06.8
// and its variants. Outcomes are exact, never "returned or runner".
describe("openTsRunner: a fault that belongs to no call (D-06 A1, C06.8)", () => {
  const values = (outs: readonly TsOutcome[]): unknown[] => outs.map((o) => (o.k === "returned" ? o.value : o.k))
  const open = (isolation: "per-call" | "per-module", timeoutMs = HANG_BOUND_MS): ReturnType<typeof openTsRunner> => {
    // Not the default settle bound: with it, a worker that is not scheduled for DEFAULT_SETTLE_MS + SETTLE_SLACK_MS is reported as blocked, one fault too many.
    const r = openTsRunner(BEHAVIOURS, { timeoutMs, isolation, settleMs: HANG_BOUND_MS })
    opened.push(r)
    return r
  }

  const openSettling = (isolation: "per-call" | "per-module"): ReturnType<typeof openTsRunner> => {
    const r = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation, settleMs: HANG_BOUND_MS })
    opened.push(r)
    return r
  }

  it("a call's own timeoutMs replaces the runner's budget for that call only (no call: a fault, so it sits in this describe)", async () => {
    const runner = open("per-module", 60000)
    const outs = await watched(runner.run([call("countCall"), { ...call("hang"), timeoutMs: 200 }, call("countCall")]), "per-call budget")
    expect(outs[1]).toEqual({ k: "timeout", ms: 200 })
    expect(values([outs[0]!, outs[2]!])).toEqual([1, 1])
  }, scaled(30000))

  for (const isolation of ["per-module", "per-call"] as const) {
    it(`[count, leaky, count, count] gives the real results in 200 of 200 runs (${isolation}), and one fault naming the rejection per run`, async () => {
      const expected = isolation === "per-module" ? [1, 9, 2, 3] : [1, 9, 1, 1]
      for (let i = 0; i < 200; i += 1) {
        const runner = open(isolation)
        const outs = await watched(runner.run([call("countCall"), call("leaky"), call("countCall"), call("countCall")]), `iteration ${i} (${isolation})`)
        expect(values(outs), `iteration ${i}`).toEqual(expected)
        // The fault precedes the reply of the call that raised it (one macrotask), so it is already recorded: after call 0, before call 1's reply.
        expect(runner.faults(), `iteration ${i}`).toEqual([{ message: "rej", afterCall: 0, call: 1 }])
        expect(runner.restarts).toBe(0)
        runner.close()
      }
    }, scaled(90000))
  }

  it("a timer that throws after the call returned is a fault, not the death of the next call (per-module)", async () => {
    const runner = open("per-module")
    const outs = await runner.run([call("countCall"), call("leakyTimer"), call("countCall"), call("countCall")])
    expect(values(outs)).toEqual([1, 9, 2, 3])
    // The timer (0 ms) fires on the worker's own schedule, in band with the replies: wait for the fault, not for a sleep.
    await until("the fault of the timer", () => runner.faults().length >= 1)
    // No duplicate: EVENT proof (T-TRK-33; was a 150 ms grace). Faults travel on the replies' channel, so a duplicate the worker had raised is
    // posted before the reply of the next call; the reply of a round trip made after the first fault was seen is the control.
    expect(values(await runner.run([call("countCall")]))).toEqual([4])
    expect(runner.faults().map((f) => f.message)).toEqual(["t"])
    expect(runner.restarts).toBe(0)
  })

  it("a timer that throws in a per-call worker is a fault of its call's window, never a call outcome (the worker settles before its reply)", async () => {
    for (let i = 0; i < 20; i += 1) {
      const runner = openSettling("per-call")
      const outs = await runner.run([call("countCall"), call("leakyTimer"), call("countCall"), call("countCall")])
      expect(values(outs), `iteration ${i}`).toEqual([1, 9, 1, 1])
      expect(runner.faults(), `iteration ${i}`).toEqual([{ message: "t", afterCall: 0, call: 1 }])
      runner.close()
    }
  }, scaled(30000))

  // T-RUN-03 review F1: the settle. Real timers firing well after the old 10 ms window; the exact limit is pinned.
  describe("the settle: what is observable after a call returned", () => {
    const leak = (name: string, ms?: number): TsCall[] => [call("countCall"), call(name, ...(ms === undefined ? [] : [ms])), call("countCall")]
    for (const isolation of ["per-module", "per-call"] as const) {
      for (const [name, ms, message] of [["leakyTimerIn", 15, "late 15"], ["leakyTimerIn", 50, "late 50"], ["leakyRejectIn", 30, "late rejection 30"], ["leakyRejectIn", 90, "late rejection 90"]] as const) {
        it(`${name}(${ms}) is observed (${isolation}): a fault after the call, results unchanged`, async () => {
          const runner = openSettling(isolation)
          const outs = await runner.run(leak(name, ms))
          await runner.settle()
          expect(values(outs)).toEqual(isolation === "per-module" ? [1, 9, 2] : [1, 9, 1])
          expect(runner.faults().map((f) => f.message)).toEqual([message])
          expect(runner.restarts).toBe(0)
          runner.close()
        })
      }
      it(`a chain of two timers (20 ms each) is one wait, observed (${isolation})`, async () => {
        // The second timer is armed by the first, when the worker gets to run it: however late that is, the settle waits for it (its bound is on a hang only).
        const runner = openSettling(isolation)
        await runner.run(leak("leakyChain", scaled(20)))
        await runner.settle()
        expect(runner.faults().map((f) => f.message)).toEqual(["chained"])
        runner.close()
      })
    }

    // The tests of this describe pass their own settle bound, so the default is pinned
    // here by value and by use, not by a timing race: a runner opened without `settleMs` carries DEFAULT_SETTLE_MS, in both isolations.
    it("the settle bound defaults to DEFAULT_SETTLE_MS (100 ms), in both isolations", () => {
      expect(DEFAULT_SETTLE_MS).toBe(100)
      for (const isolation of ["per-module", "per-call"] as const) {
        const runner = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation })
        opened.push(runner)
        expect((runner as unknown as { settleMs: number }).settleMs, isolation).toBe(DEFAULT_SETTLE_MS)
      }
    })

    it("per-module: the fault of a timer is read after settle() only; the settle consumes no call id (the next call is still id 3)", async () => {
      const runner = openSettling("per-module")
      // The timer must fire after the LAST call's reply (afterCall 2): its delay is what the two calls after it may take on a stalled host.
      const late = scaled(250)
      await runner.run(leak("leakyTimerIn", late))
      await runner.settle()
      expect(runner.faults()).toEqual([{ message: `late ${late}`, afterCall: 2, call: 1 }])
      await runner.run([call("leaky")])
      expect(runner.faults()).toEqual([{ message: `late ${late}`, afterCall: 2, call: 1 }, { message: "rej", afterCall: 2, call: 3 }])
      runner.close()
    })

    it("LIMIT: a timer later than the settle bound is not observed (the bound is the documented limit, widening it is a deliberate change)", async () => {
      for (const isolation of ["per-module", "per-call"] as const) {
        const runner = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation, settleMs: scaled(40) })
        opened.push(runner)
        const outs = await runner.run(leak("leakyTimerIn", HANG_BOUND_MS)) // never fires in this test: a settle that waited for it would run into the timeout
        await runner.settle()
        expect(values(outs), isolation).toEqual(isolation === "per-module" ? [1, 9, 2] : [1, 9, 1])
        expect(runner.faults(), isolation).toEqual([])
        runner.close()
      }
    })

    it("an unref()ed timer is waited for and observed, though the event loop does not hold it (T-P6-616)", async () => {
      // The timer is due well inside the settle bound: a settle that counted it would wait for it and observe its fault.
      const runner = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation: "per-call", settleMs: HANG_BOUND_MS })
      opened.push(runner)
      expect(values(await runner.run([call("leakyUnref", scaled(50))]))).toEqual([9])
      expect(runner.faults()).toEqual([{ message: "unref", afterCall: -1, call: 0 }])
      runner.close()
    })

    it("a pending interval makes the settle last its bound and no longer; the call result is untouched", async () => {
      // The call budget is far above the settle bound: a settle that ran on the budget would last it, and the bound on `took` is half of it.
      const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 60000, isolation: "per-module", settleMs: 60 })
      opened.push(runner)
      const outs = await runner.run([call("leakyInterval", scaled(10))])
      expect(values(outs)).toEqual([1])
      const t = Date.now()
      await runner.settle()
      const took = Date.now() - t
      expect(took).toBeGreaterThanOrEqual(50)
      expect(took).toBeLessThan(30000)
      expect(runner.faults()).toEqual([])
      runner.close()
    })

    it("a clean module settles at once: the worker's own port is not something the module holds", async () => {
      for (const isolation of ["per-module", "per-call"] as const) {
        const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 60000, isolation, settleMs: 60000 })
        opened.push(runner)
        const started = Date.now()
        await runner.run([call("countCall"), call("countCall")])
        await runner.settle()
        // A settle that waited on the port would last the whole 60 s bound; half of it is the bound on that hang, whatever the load.
        expect(Date.now() - started, isolation).toBeLessThan(30000)
        runner.close()
      }
    })

    it("a per-call worker's settle is not the call's time: the call budget does not run out while the worker settles", async () => {
      // Budget < timer < settle bound: a budget that ran on while the worker settles would end before the timer.
      const runner = openTsRunner(BEHAVIOURS, { timeoutMs: scaled(250), isolation: "per-call", settleMs: HANG_BOUND_MS })
      opened.push(runner)
      const outs = await runner.run([call("leakyTimerIn", scaled(400))])
      expect(values(outs)).toEqual([9])
      expect(runner.faults()).toEqual([{ message: `late ${scaled(400)}`, afterCall: -1, call: 0 }])
      runner.close()
    })

    // T-RUN-03 review F6: the call's outcome survives its own settle. Real timers, real worker.
    describe("F6: the outcome of a call never depends on its settle", () => {
      const fresh = (isolation: "per-call" | "per-module", settleMs = HANG_BOUND_MS, timeoutMs = HANG_BOUND_MS): ReturnType<typeof openTsRunner> => {
        const r = openTsRunner(BEHAVIOURS, { timeoutMs, isolation, settleMs })
        opened.push(r)
        return r
      }
      for (const isolation of ["per-call", "per-module"] as const) {
        it(`a timer that exits the process during the settle: the call is still \`returned 7\` (${isolation}), as on main`, async () => {
          const runner = fresh(isolation)
          const outs = await watched(runner.run([call("exitT", scaled(10)), call("countCall")]), `exitT ${isolation}`)
          await runner.settle()
          expect(outs[0]).toEqual({ k: "returned", value: 7, argsAfter: [scaled(10)], erased: [] })
          if (isolation === "per-call") {
            expect(outs[1]).toMatchObject({ k: "returned", value: 1 })
            expect(runner.faults()).toHaveLength(1)
            expect(runner.faults()[0]).toMatchObject({ afterCall: -1 })
            expect(runner.faults()[0]!.message).toMatch(/killed the worker .*exited with code 3.* after a call returned/)
            expect(runner.restarts).toBe(1)
          }
          runner.close()
        })
      }
      it("per-call: the exit does not touch the NEXT call (a fresh worker), and the later call's outcome is its own", async () => {
        const runner = fresh("per-call")
        const outs = await runner.run([call("countCall"), call("exitT", scaled(10)), call("countCall")])
        expect(values(outs)).toEqual([1, 7, 1])
        expect(runner.faults()).toHaveLength(1)
        expect(runner.faults()[0]).toMatchObject({ afterCall: 0 })
        runner.close()
      })
      it("per-call: a timer that spins during the settle: the call is `returned 7`, the block is a fault, the settle ends at the slack bound, not the call budget", async () => {
        const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 60000, isolation: "per-call", settleMs: scaled(50) })
        opened.push(runner)
        const started = Date.now()
        const outs = await watched(runner.run([call("spinT", scaled(10)), call("countCall")]), "spinT", scaled(30000))
        const took = Date.now() - started
        expect(outs[0]).toEqual({ k: "returned", value: 7, argsAfter: [scaled(10)], erased: [] })
        expect(outs[1]).toMatchObject({ k: "returned", value: 1 })
        expect(runner.faults()).toHaveLength(1)
        // The bound is settleMs + SETTLE_SLACK_MS (1000 ms, written out here on purpose: it must not move with a changed constant). It is time the loop is
        // given, so a loaded machine takes longer (T-P6-281); a settle that ran on the call budget (60 s) would take a minute, and half of it is the bound.
        expect(runner.faults()[0]!.message).toContain(`blocked the worker for more than ${scaled(50)} ms`)
        expect(took).toBeLessThan(30000)
        expect(runner.restarts).toBe(1)
        runner.close()
      }, scaled(40000))
      it("a thrown value is kept too: exit after a throw is `threw boom`, plus the fault (per-call)", async () => {
        const runner = fresh("per-call")
        const outs = await runner.run([call("exitThenThrow", scaled(10))])
        expect(outs[0]).toMatchObject({ k: "threw", thrown: { k: "error", error: { message: "boom" } } })
        expect(runner.faults()).toHaveLength(1)
        runner.close()
      })
      it("an async call is kept too (per-call)", async () => {
        const runner = fresh("per-call")
        const outs = await runner.run([asyncCall("exitAsync", scaled(10))])
        expect(outs[0]).toMatchObject({ k: "returned", value: 7 })
        expect(runner.faults()).toHaveLength(1)
        runner.close()
      })
      it("a nested timer (20 ms then 20 ms) that exits is the same: returned, one fault", async () => {
        // The inner timer is armed by the outer one, when the worker gets to run it: the settle bound is on a hang only, so it is observed however late that is.
        const runner = fresh("per-call")
        const outs = await runner.run([call("exitNested", scaled(20))])
        expect(outs[0]).toMatchObject({ k: "returned", value: 7 })
        expect(runner.faults()).toHaveLength(1)
        runner.close()
      })
      it("a fault thrown by a timer after the return is still recorded and the outcome unchanged (both isolations), nested 30+30", async () => {
        for (const isolation of ["per-call", "per-module"] as const) {
          // The inner timer is armed by the outer one, when the worker gets to run it: the settle bound is on a hang only, so it is observed however late that is.
          const runner = fresh(isolation)
          const outs = await runner.run([call("throwThenSpin", scaled(30))])
          await runner.settle()
          expect(outs[0], isolation).toMatchObject({ k: "returned", value: 9 })
          expect(runner.faults().map((f) => f.message), isolation).toEqual([`nested chain ${scaled(30)}`])
          expect(runner.restarts).toBe(0)
          runner.close()
        }
      })
      // T-RUN-03 review round 3, F8: the held outcome of a settle that ended in a death belongs to that call only.
      it("F8: a call after a settle death is not affected by the dead call's held outcome: a slow call returns its own value, a never-returning call is a timeout", async () => {
        const runner = fresh("per-call", scaled(60)) // the bound a stale outcome would put on the next call is what this test is about
        const never: TsCall = { ...asyncCall("neverResolves"), timeoutMs: 400 }
        const outs = await watched(runner.run([call("exitT", scaled(10)), asyncCall("slow", scaled(60) + 1300), call("exitT", scaled(10)), never]), "F8 held", scaled(30000))
        // A stale held outcome would make the next call's deadline the settle bound plus its slack, swallow its timeout and answer `returned 7`.
        expect(outs[0]).toMatchObject({ k: "returned", value: 7 })
        expect(outs[1]).toMatchObject({ k: "returned", value: scaled(60) + 1300 })
        expect(outs[2]).toMatchObject({ k: "returned", value: 7 })
        expect(outs[3]).toEqual({ k: "timeout", ms: 400 })
        expect(runner.faults()).toHaveLength(2)
        runner.close()
      }, scaled(40000))
      for (const isolation of ["per-call", "per-module"] as const) {
        it(`F8: a call that returns an uncloneable value and arms a throwing timer is runner: uncloneable and the timer's fault is recorded (${isolation})`, async () => {
          const runner = fresh(isolation)
          const outs = await watched(runner.run([call("lateUnclone", scaled(10)), call("countCall")]), `lateUnclone ${isolation}`)
          await runner.settle()
          expect(outs[0]).toMatchObject({ k: "runner", cause: "uncloneable" })
          expect(outs[1]).toMatchObject({ k: "returned", value: 1 })
          expect(runner.faults().map((f) => f.message)).toEqual(["late-unclone"])
          runner.close()
        })
      }
      // T-RUN-03 review round 3, F9: the settle of a per-module worker is the runner's own call; a death or a block in it is a fault like per-call.
      it("F9: per-module, a timer that exits the worker during the final settle is a fault and changes no outcome", async () => {
        const runner = fresh("per-module")
        // The settle is queued before the calls have run: the worker then has the settle to answer from its last reply on. Asked for after
        // `run` resolved, the settle could come after the exit on a stalled host, and that is the idle death of T-P6-196, which has its own tests.
        const running = runner.run([call("countCall"), call("exitT", scaled(10))])
        const settled = runner.settle()
        const outs = await watched(running, "F9 exit")
        await watched(settled, "F9 exit settle")
        expect(values(outs)).toEqual([1, 7])
        expect(runner.faults()).toHaveLength(1)
        expect(runner.faults()[0]!.message).toMatch(/killed the worker .*exited with code 3.* after a call returned/)
        expect(runner.faults()[0]).toMatchObject({ afterCall: 1 })
        expect(runner.restarts).toBe(1)
        runner.close()
      })
      it("F9: per-module, a timer that spins during the final settle is a fault (a block) and changes no outcome", async () => {
        const runner = fresh("per-module", scaled(60), 5000) // the block ends at the sum of the two bounds
        const outs = await watched(runner.run([call("spinT", scaled(10))]), "F9 spin", scaled(30000))
        const started = Date.now()
        await watched(runner.settle(), "F9 spin settle", scaled(30000))
        expect(outs[0]).toEqual({ k: "returned", value: 7, argsAfter: [scaled(10)], erased: [] })
        expect(runner.faults()).toHaveLength(1)
        expect(runner.faults()[0]!.message).toMatch(/blocked the worker for more than \d+ ms/)
        expect(runner.restarts).toBe(1)
        expect(Date.now() - started).toBeLessThan(scaled(30000))
        runner.close()
      }, scaled(40000))
      it("an exit at the very end of nothing: a module that does not exit has no fault and restarts 0 (the hold changes nothing for a clean call)", async () => {
        const runner = fresh("per-call")
        const outs = await runner.run([call("countCall"), call("countCall")])
        expect(values(outs)).toEqual([1, 1])
        expect(runner.faults()).toEqual([])
        expect(runner.restarts).toBe(0)
        runner.close()
      })
    })

    // T-RUN-03 review F7: the deadline runs from the start of the settle.
    // A chain is cut when its total passes the bound; each link alone does not. The cut chain is 0.9 + 0.9 of the bound, the observed one 0.1 + 0.1:
    // a stall of the worker of 0.8 of the bound (800 ms or more) is to spare on either side.
    describe("F7: a chain of timers is cut where the settle bound falls", () => {
      const bound = scaled(250)
      const chain = (isolation: "per-call" | "per-module", a: number, b: number, settleMs: number): Promise<string[]> => {
        const runner = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation, settleMs })
        opened.push(runner)
        return runner.run([call("chainOf", a, b)]).then(async () => {
          await runner.settle()
          const messages = runner.faults().map((f) => f.message)
          runner.close()
          return messages
        })
      }
      for (const isolation of ["per-call", "per-module"] as const) {
        it(`0.9 + 0.9 of a settle bound is not observed; 0.1 + 0.1 of it is (${isolation})`, async () => {
          const long = Math.round(bound * 0.9)
          const short = Math.round(bound * 0.1)
          expect(await chain(isolation, long, long, bound)).toEqual([])
          expect(await chain(isolation, short, short, bound)).toEqual([`chain ${short}+${short}`])
        })
      }
    })

    // Gap A: what was still pending at the bound is reported.
    describe("pendingAtBound: resources still held when the settle gave up", () => {
      for (const isolation of ["per-call", "per-module"] as const) {
        it(`an interval is counted, an unref()ed one too, a clean module is not (${isolation})`, async () => {
          const held = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation, settleMs: 40 })
          opened.push(held)
          await held.run([call("leakyInterval", scaled(10))])
          await held.settle()
          expect(held.pendingAtBound()).toBe(1)
          held.close()
          const clean = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation, settleMs: 40 })
          opened.push(clean)
          await clean.run([call("countCall")])
          await clean.settle()
          expect(clean.pendingAtBound()).toBe(0)
          clean.close()
          const unref = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation, settleMs: 40 })
          opened.push(unref)
          await unref.run([call("leakyIntervalUnref", scaled(10))])
          await unref.settle()
          expect(unref.pendingAtBound()).toBe(1)
          unref.close()
        })
      }
      it("a timer that completes within the bound is not pending at it; one that outlasts it is", async () => {
        const within = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation: "per-call", settleMs: HANG_BOUND_MS })
        opened.push(within)
        await within.run([call("leakyTimerIn", 20)])
        expect(within.pendingAtBound()).toBe(0)
        within.close()
        const beyond = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation: "per-call", settleMs: scaled(40) })
        opened.push(beyond)
        await beyond.run([call("leakyTimerIn", HANG_BOUND_MS)])
        expect(beyond.pendingAtBound()).toBe(1)
        beyond.close()
      })
    })

    it("settle() after close, on a runner that never started, and in per-call isolation resolves at once", async () => {
      const unopened = open("per-module")
      await expect(unopened.settle()).resolves.toBeUndefined()
      const perCall = open("per-call")
      await perCall.run([call("countCall")])
      await expect(perCall.settle()).resolves.toBeUndefined()
      const closed = open("per-module")
      await closed.run([call("countCall")])
      closed.close()
      await expect(closed.settle()).resolves.toBeUndefined()
    })
  })

  it("a rejection that fires while the NEXT call is running does not touch that call (it returns; the fault sits after the leaky call)", async () => {
    // T-TRK-33: ordered by EVENTS in both isolations (it was a 30 ms timer racing the leaky call's reply and a 200 ms `slow`).
    // Per-module: `leakyOnNext` arms a rejection that waits behind a gate which only the NEXT call (`slowUntilLeak`) opens, and that call ends on
    // the rejection's own event, so "reply of call 1, then the fault, then the reply of call 2" holds by construction, however long the host stalls.
    // Per-call: every call has a fresh worker, so the rejection is a timer the leaky call armed and its own settle observes; the settle bound is
    // HANG_BOUND_MS (a bound on a hang only), so the settle ends when the timer has fired (nothing pending), not at a guessed bound.
    for (const isolation of ["per-module", "per-call"] as const) {
      const perModule = isolation === "per-module"
      const runner = openTsRunner(BEHAVIOURS, { timeoutMs: HANG_BOUND_MS, isolation, settleMs: HANG_BOUND_MS })
      opened.push(runner)
      const calls = perModule
        ? [call("countCall"), call("leakyOnNext"), asyncCall("slowUntilLeak", 200), call("countCall")]
        : [call("countCall"), call("leakyIn", scaled(30)), asyncCall("slow", 200), call("countCall")]
      const outs = await runner.run(calls)
      expect(values(outs), isolation).toEqual(perModule ? [1, 1, 200, 2] : [1, 1, 200, 1])
      // Per-module: the rejection is raised while the NEXT call runs, so it is placed after call 1. Per-call: the worker settles before call 1's reply, so the timer is observed there (placed after call 0, before call 1's reply).
      expect(runner.faults(), isolation).toEqual([{ message: "mid", afterCall: perModule ? 1 : 0, call: 1 }])
      expect(runner.restarts, isolation).toBe(0)
    }
  })

  it("two leaky calls in a row, each its own fault, in order, and the neighbours are untouched", async () => {
    for (const isolation of ["per-module", "per-call"] as const) {
      const runner = open(isolation)
      const outs = await runner.run([call("leaky"), call("leaky"), call("countCall"), call("leaky"), call("countCall")])
      expect(values(outs), isolation).toEqual(isolation === "per-module" ? [9, 9, 1, 9, 2] : [9, 9, 1, 9, 1])
      expect(runner.faults(), isolation).toEqual([{ message: "rej", afterCall: -1, call: 0 }, { message: "rej", afterCall: 0, call: 1 }, { message: "rej", afterCall: 2, call: 3 }])
    }
  })

  it("a leaky call that is the last one: the fault is recorded before run() resolves, then close() is harmless", async () => {
    for (const isolation of ["per-module", "per-call"] as const) {
      const runner = open(isolation)
      const outs = await runner.run([call("countCall"), call("leaky")])
      expect(values(outs), isolation).toEqual([1, 9])
      expect(runner.faults(), isolation).toEqual([{ message: "rej", afterCall: 0, call: 1 }])
      runner.close()
      expect(runner.faults(), isolation).toEqual([{ message: "rej", afterCall: 0, call: 1 }])
      expect(await runner.run([call("countCall")]), isolation).toMatchObject([{ k: "runner", cause: "died" }])
    }
  })

  it("a rejection created by a call that then times out: the timeout owns the call, the rejection is a fault, the neighbours are untouched", async () => {
    for (const isolation of ["per-module", "per-call"] as const) {
      const runner = open(isolation, scaled(300))
      const outs = await runner.run([call("countCall"), asyncCall("leakyThenNever"), call("countCall")])
      expect(outs.map((o) => o.k), isolation).toEqual(["returned", "timeout", "returned"])
      expect(outs[1]).toEqual({ k: "timeout", ms: scaled(300) })
      expect(runner.faults(), isolation).toEqual([{ message: "own", afterCall: 0, call: 1 }])
      expect(runner.restarts).toBe(1)
    }
  })

  it("afterCall counts a call that timed out as settled: a fault after it is placed after it", async () => {
    const runner = open("per-module", scaled(300))
    const outs = await runner.run([asyncCall("leakyThenNever"), call("leaky")])
    expect(outs.map((o) => o.k)).toEqual(["timeout", "returned"])
    expect(runner.faults()).toEqual([{ message: "own", afterCall: -1, call: 0 }, { message: "rej", afterCall: 0, call: 1 }])
  })

  it("a leaky call that then exits the process: the call that returned keeps its result, the exit is a death only for the call running at that time", async () => {
    const runner = open("per-module")
    expect(await runner.run([call("leakyThenExit", scaled(30))])).toMatchObject([{ k: "returned", value: 1 }])
    expect(runner.faults()).toEqual([{ message: "before exit", afterCall: -1, call: 0 }])
    // The module's own timer (30 ms) exits the idle worker: wait for the runner to have seen that death, then the next call is on a fresh worker.
    await until("the exit of the idle worker", () => workerGone(runner))
    expect(values(await runner.run([call("countCall")]))).toEqual([1])
  })

  it("process.exit during a call stays runner: died for that call (not a fault), and the neighbours get real results on the fresh worker", async () => {
    for (const isolation of ["per-module", "per-call"] as const) {
      const runner = open(isolation)
      const outs = await runner.run([call("countCall"), call("exit"), call("countCall")])
      expect(outs.map((o) => o.k), isolation).toEqual(["returned", "runner", "returned"])
      expect(outs[1]).toMatchObject({ k: "runner", cause: "died" })
      expect(values([outs[2]!]), isolation).toEqual([1])
      expect(runner.faults(), isolation).toEqual([])
    }
  })

  it("a worker killed from outside while a call runs is died for that call; the rest re-run on a fresh worker", async () => {
    const runner = open("per-module")
    await runner.run([call("countCall")])
    // EVENT (T-TRK-33; was a fixed 100 ms sleep): the call itself writes a marker when it is running, so the worker is killed WHILE the call runs.
    const marker = path.join(fixtureDir, "hang-marked.marker")
    const running = runner.run([call("hangMarked", marker), call("countCall")])
    await until("the hanging call to be running", () => existsSync(marker))
    ;(runner as unknown as { worker: { terminate(): Promise<number> } }).worker.terminate().catch(() => {})
    const outs = await running
    expect(outs[0]).toMatchObject({ k: "runner", cause: "died" })
    expect(values([outs[1]!])).toEqual([1])
  })

  it("an unhandled rejection at module load is a fault (afterCall -1), not a load failure: the calls run", async () => {
    const runner = openTsRunner(fixturePath("rejects-on-load.ts"), { timeoutMs: HANG_BOUND_MS, isolation: "per-module" })
    opened.push(runner)
    expect(await runner.run([call("f")])).toMatchObject([{ k: "returned", value: 1 }])
    expect(runner.faults()).toEqual([{ message: "at load", afterCall: -1, call: null }])
  })

  it("a timer that throws while a top-level await is still loading is a fault recorded before ready (afterCall -1), not the death of every queued call", async () => {
    const runner = openTsRunner(fixturePath("throws-during-load.ts"), { timeoutMs: HANG_BOUND_MS, isolation: "per-module", loadTimeoutMs: 20000 })
    opened.push(runner)
    expect(await runner.run([call("f")])).toMatchObject([{ k: "returned", value: 1 }])
    expect(runner.faults()).toEqual([{ message: "during load", afterCall: -1, call: null }])
  })

  it("a flood of rejections is bounded; a rejection with an unprintable reason is still a fault", async () => {
    const runner = open("per-module")
    expect(values(await runner.run([call("floodRejections"), call("leakyHostile"), call("countCall")]))).toEqual([1, 1, 1])
    const calls = runner.faults().map((f) => f.call)
    expect([calls.filter((c) => c === 0).length, calls.slice(64)]).toEqual([64, [1]])
  })

  it("process.emit(uncaughtException) inside a call returns, with one fault", async () => {
    const runner = open("per-module")
    expect(values(await runner.run([call("emitUncaught")]))).toEqual([1])
    expect(runner.faults()).toEqual([{ message: "fake", afterCall: -1, call: 0 }])
  })

  it("two rejections between the same replies share their afterCall, in raising order", async () => {
    const runner = open("per-module")
    expect(values(await runner.run([call("countCall"), call("twoRejections"), call("countCall")]))).toEqual([1, 1, 2])
    expect(runner.faults()).toEqual([{ message: "r1", afterCall: 0, call: 1 }, { message: "r2", afterCall: 0, call: 1 }])
  })

  it("a flood of 200 rejections leaves exactly 64 faults (the worker's bound for one call)", async () => {
    const runner = open("per-module")
    expect(values(await runner.run([call("floodRejections"), call("countCall")]))).toEqual([1, 1])
    expect(runner.faults()).toHaveLength(64)
  })

  // T-P6-604: the bound was one for the module, so a function with more than 64 faults hid those of every function called after it.
  it("the faults of one call do not hide those of the next, however many they are", async () => {
    const runner = open("per-module")
    await runner.run([call("floodRejections"), call("floodRejections"), call("twoRejections"), call("countCall")])
    const of = (n: number) => runner.faults().filter((f) => f.call === n).map((f) => f.message)
    expect([of(0).length, of(1).length, of(2), of(3)]).toEqual([64, 64, ["r1", "r2"], []])
  })

  it("a rejection whose reason is not an Error is a fault carrying the reason (the unhandledRejection handler, not the uncaught one)", async () => {
    const runner = open("per-module")
    expect(values(await runner.run([call("plainReasons"), call("countCall")]))).toEqual([1, 1])
    expect(runner.faults()).toEqual([{ message: "plain string", afterCall: -1, call: 0 }])
  })

  it("a fault message is cut at 500 characters", async () => {
    const runner = open("per-module")
    expect(values(await runner.run([call("longReason")]))).toEqual([1])
    expect(runner.faults()).toEqual([{ message: "y".repeat(500), afterCall: -1, call: 0 }])
  })

  it("faults() returns a copy: changing it changes nothing", async () => {
    const runner = open("per-module")
    await runner.run([call("leaky")])
    ;(runner.faults() as { message: string; afterCall: number }[]).push({ message: "forged", afterCall: 7 })
    expect(runner.faults()).toEqual([{ message: "rej", afterCall: -1, call: 0 }])
  })

  // F1: a call that patches the globals the worker itself uses cannot change its own outcome or its neighbours'.
  for (const [name, value] of [["patchImmediateUndefined", 11], ["patchImmediateNoop", 12], ["patchPromise", 13], ["patchProcessOn", 14], ["patchPostMessage", 15]] as const) {
    it(`${name}: the call returns its value, the neighbours theirs, no restart`, async () => {
      for (const isolation of ["per-module", "per-call"] as const) {
        const runner = open(isolation)
        const outs = await watched(runner.run([call("countCall"), call(name), call("countCall"), call("countCall")]), name)
        expect(values(outs), `${name} ${isolation}`).toEqual(isolation === "per-module" ? [1, value, 2, 3] : [1, value, 1, 1])
        expect(runner.restarts, `${name} ${isolation}`).toBe(0)
      }
    }, scaled(60000))
  }

  it("a call that removes the worker's handlers and then rejects still returns, and the rejection is a fault (the handlers are put back after every call)", async () => {
    for (const isolation of ["per-module", "per-call"] as const) {
      for (let i = 0; i < 20; i += 1) {
        const runner = open(isolation)
        const outs = await watched(runner.run([call("countCall"), call("removeAllThenReject"), call("countCall"), call("leaky")]), `removeAll ${isolation} ${i}`)
        expect(values(outs), `${isolation} ${i}`).toEqual(isolation === "per-module" ? [1, 16, 2, 9] : [1, 16, 1, 9])
        expect(runner.faults().map((f) => f.message), `${isolation} ${i}`).toEqual(["after removal", "rej"])
      }
    }
  }, scaled(90000))
})

// T-P6-281: a deadline is a question, not a verdict. The runner blames the module for the time the module was given (the processor time it used,
// and the time its event loop waited while the worker could run), never for the time the machine took. The rows park the worker (`Atomics.wait` with a
// bound): that is a worker without processor time, whatever the load of the machine.
describe("a worker that gets no processor time is no fault of the module (T-P6-281)", () => {
  const values = (outs: readonly TsOutcome[]): unknown[] => outs.map((o) => (o.k === "returned" ? o.value : o.k))
  type CpuWorker = { cpuUsage?: () => Promise<{ user: number; system: number }> }
  /** Node 24.6 and later. The Node of `.node-version` (22) has no reading: there the clock on the wall stays the measure, which the last row states. */
  const reads = it.runIf(typeof (Worker.prototype as unknown as CpuWorker).cpuUsage === "function")
  const start = (options: Partial<TsRunnerOptions> = {}): ReturnType<typeof openTsRunner> => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 300, isolation: "per-module", settleMs: 40, ...options })
    opened.push(runner)
    return runner
  }
  /** Run `f` on a Node whose `Worker` has no `cpuUsage` (before 24.6). */
  const withoutReading = async (f: () => Promise<void>): Promise<void> => {
    const proto = Worker.prototype as unknown as CpuWorker
    const reading = Object.getOwnPropertyDescriptor(proto, "cpuUsage")
    delete proto.cpuUsage
    try {
      await f()
    } finally {
      if (reading !== undefined) Object.defineProperty(proto, "cpuUsage", reading)
    }
  }
  /** Block the host's own thread: whatever the worker sends meanwhile waits behind the host's timers. */
  const stallHost = (ms: number): void => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms) }

  for (const isolation of ["per-module", "per-call"] as const) {
    reads(`a call that is not run for three times its budget still returns its value (${isolation})`, async () => {
      const runner = start({ isolation })
      expect(values(await runner.run([call("parked", 900), call("countCall")]))).toEqual([900, 1])
      expect(runner.restarts).toBe(0)
      expect(runner.faults()).toEqual([])
    })
    reads(`a worker that is not run in the settle for longer than the settle bound and its slack leaves no fault (${isolation})`, async () => {
      const runner = start({ isolation })
      expect(values(await runner.run([call("parkedT", 1600)]))).toEqual([7])
      await runner.settle()
      expect(runner.faults()).toEqual([])
      expect(runner.restarts).toBe(0)
    })
    reads(`the settle bound counts the time the worker could run: a chain is not cut by a stall between its links (${isolation})`, async () => {
      const runner = start({ isolation, settleMs: 200, timeoutMs: HANG_BOUND_MS })
      await runner.run([call("chainOverPark", 600, 20)])
      await runner.settle()
      expect(runner.faults().map((f) => f.message)).toEqual(["chain over a park"])
      expect(runner.pendingAtBound()).toBe(0)
    })
    reads(`a module that blocks for ever without the processor ends at the second limit, as undecided, never as its fault (${isolation})`, async () => {
      const runner = start({ isolation, patienceMs: 500 })
      const outs = await watched(runner.run([call("parkedForEverT")]), "parkedForEverT")
      await watched(runner.settle(), "the settle of parkedForEverT")
      expect(values(outs)).toEqual([7])
      const waited = isolation === "per-call" ? 1040 : 340
      expect(runner.faults()).toEqual([{
        message: `the settle after a call returned was given up ${waited + 500} ms after it started, and the worker was not seen to use its budget of ${waited} ms: the machine did not run it, or the module blocks without using the processor, or is in calls of the engine that let nobody look`,
        ...(isolation === "per-call" ? { afterCall: -1, call: 0 } : { afterCall: 0 }),
        undecided: true,
      }])
      expect(runner.restarts).toBe(1)
    })
  }

  reads("the settle starts from nothing: what its call waited or computed is not taken from the settle bound", async () => {
    for (const [wait, busy] of [[600, 0], [0, 600]] as const) {
      const runner = start({ isolation: "per-call", settleMs: 400, timeoutMs: HANG_BOUND_MS })
      expect(values(await runner.run([asyncCall("workThenChain", wait, busy, 40)]))).toEqual([9])
      expect(runner.faults().map((f) => f.message), `waited ${wait}, computed ${busy}`).toEqual(["chain after work"])
    }
  })

  reads("a settle is charged from its own start, not from when the runner first asks: a timer that uses half as much again as its budget is a fault", async () => {
    const runner = start({ isolation: "per-call" })
    expect(values(await runner.run([call("burnCpuT", 1600)]))).toEqual([7])
    expect(runner.faults()).toEqual([{ message: "the module's own pending timer or request blocked the worker for more than 40 ms while the runner waited for it after a call returned", afterCall: -1, call: 0 }])
  })

  reads("a call that blocks for ever without the processor ends at the second limit as `starved`, and the next call runs on a fresh worker", async () => {
    const runner = start({ patienceMs: 500 })
    const outs = await watched(runner.run([call("parkedForEver"), call("countCall")]), "parkedForEver")
    expect(outs[0]).toEqual({ k: "runner", cause: "starved", message: "the call was given up 800 ms after it started, and the worker was not seen to use its budget of 300 ms: the machine did not run it, or the module blocks without using the processor, or is in calls of the engine that let nobody look" })
    expect(outs[1]).toMatchObject({ k: "returned", value: 1 })
    expect(runner.restarts).toBe(1)
  })

  reads("a worker inside one long native call answers nothing: the second limit ends that wait too", async () => {
    const outs = await watched(start({ timeoutMs: 100, patienceMs: 100 }).run([call("longNative")]), "longNative")
    expect(outs).toMatchObject([{ k: "runner", cause: "starved" }])
  })

  it("a call that ended leaves no timer of its limits on the host", async () => {
    const timers = (): number => (globalThis as unknown as { process: { getActiveResourcesInfo(): string[] } }).process.getActiveResourcesInfo().filter((kind) => kind === "Timeout").length
    const runner = start({ timeoutMs: 60000 })
    await runner.run([call("countCall")])
    const before = timers()
    for (let i = 0; i < 40; i += 1) await runner.run([call("countCall")])
    expect(timers() - before).toBeLessThan(20) // vitest has timers of its own; a leak is one or two for each call
  })

  it("the default patience is a minute", () => {
    expect(DEFAULT_PATIENCE_MS).toBe(60000)
    expect((start() as unknown as { patienceMs: number }).patienceMs).toBe(DEFAULT_PATIENCE_MS)
  })

  reads("an async call is not charged for a stall between its waits", async () => {
    const runner = start()
    expect(await runner.run([asyncCall("parkedBetweenWaits", 20, 900)])).toMatchObject([{ k: "returned", value: 900 }])
  })

  reads("what an async call computed is counted once, not again at every beat after it", async () => {
    // It is given about 300 ms of its 1000; charged again at each of the ten beats of the wait, it would be over 1000 when the runner first asks.
    const runner = start({ timeoutMs: 1000 })
    expect(await runner.run([asyncCall("burstsThenPark", 200, 100, 1500)])).toMatchObject([{ k: "returned", value: 200 }])
    expect(runner.faults()).toEqual([])
  })

  reads("a beat counts the processor time or the wait, whichever is more, never both", async () => {
    // 40 bursts of 20 ms with a beat after each: at most about 20 ms a beat, 800 of the budget of 1000, on any machine. Both added up would be 1600.
    const runner = start({ timeoutMs: 1000 })
    expect(await runner.run([asyncCall("manyBurstsThenPark", 40, 20, 1500)])).toMatchObject([{ k: "returned", value: 40 }])
    expect(runner.restarts).toBe(0)
  })

  reads("a reading that fails says nothing about the call: it is asked again, and the call is not blamed", async () => {
    const proto = Worker.prototype as unknown as CpuWorker
    const real = proto.cpuUsage!
    let asked = 0
    proto.cpuUsage = () => { asked += 1; return Promise.reject(new Error("no reading")) }
    try {
      const runner = start()
      expect(values(await runner.run([call("parked", 1500)]))).toEqual([1500])
      expect(asked).toBeGreaterThan(0)
      expect(runner.restarts).toBe(0)
    } finally {
      proto.cpuUsage = real
    }
  })

  reads("the processor time an async call uses between its waits is counted in full: it ends as a timeout, not as `starved`", async () => {
    // One beat per burst: counted as waiting, the 400 ms of a burst are 20, and ten seconds of bursts stay below the budget.
    const outs = await watched(start({ timeoutMs: 1000, patienceMs: 9000 }).run([asyncCall("burstsForEver", 400)]), "burstsForEver")
    expect(outs).toEqual([{ k: "timeout", ms: 1000 }])
  })

  it("what never ends is a timeout with its budget, as before: a loop, a promise that never settles, a timer that loops while the call waits", async () => {
    const runner = start()
    const outs = await watched(runner.run([call("hang"), asyncCall("neverResolves"), asyncCall("asyncLoop"), asyncCall("asyncLoopMacro"), asyncCall("waitThenHang", 20)]), "what never ends")
    expect(outs).toEqual(Array.from({ length: 5 }, () => ({ k: "timeout", ms: 300 })))
    expect(runner.restarts).toBe(5)
  })

  it("a timer that blocks the worker before the next call starts is a fault, and a fresh worker makes the call", async () => {
    const runner = start()
    expect(values(await runner.run([call("spinT", 0)]))).toEqual([7])
    await new Promise((resolve) => setTimeout(resolve, 50)) // the worker spins: the next call never starts
    expect(values(await watched(runner.run([call("countCall")]), "a call behind a loop"))).toEqual([1])
    expect(runner.faults()).toEqual([{ message: "the module's own pending timer or request blocked the worker for more than 40 ms while the runner waited for it after a call returned", afterCall: 0 }])
  })

  reads("a call that has not started is not charged for what the worker used before it was asked", async () => {
    const runner = start()
    const marker = path.join(fixtureDir, "burnt.log")
    await runner.run([{ ...call("burnThenParkT", marker, 700, 1200), timeoutMs: HANG_BOUND_MS }])
    await until("the timer has used the processor", () => existsSync(marker))
    expect(values(await runner.run([call("countCall")]))).toEqual([1])
    expect(runner.restarts).toBe(0)
  })

  it("a reply that waits behind a stalled host's timers is read before the call is judged, at either limit", async () => {
    const late = async (options: Partial<TsRunnerOptions>): Promise<void> => {
      const runner = start(options)
      await runner.run([call("countCall")])
      // In the check phase, as in any callback but the port's own: the host's due timers run before it reads the port again.
      await new Promise<void>((resolve) => (globalThis as unknown as { setImmediate(f: () => void): void }).setImmediate(resolve))
      const pending = runner.run([call("countCall")])
      stallHost(700)
      expect(values(await pending)).toEqual([2])
    }
    await late({ patienceMs: 0 })
    await withoutReading(() => late({}))
    // The call behind it, still running when the late reply is read, is not blamed for it.
    await withoutReading(async () => {
      const runner = start()
      await runner.run([call("countCall")])
      await new Promise<void>((resolve) => (globalThis as unknown as { setImmediate(f: () => void): void }).setImmediate(resolve))
      const pending = runner.run([call("countCall"), { ...asyncCall("parkedBetweenWaits", 600, 0), timeoutMs: HANG_BOUND_MS }])
      stallHost(700)
      expect(values(await pending)).toEqual([2, 0])
    })
  })

  it("LIMIT: where Node cannot read a worker's processor time (before 24.6) the budget is the clock's, as it was", async () => {
    await withoutReading(async () => {
      expect(await start().run([call("parked", 1500)])).toEqual([{ k: "timeout", ms: 300 }])
      const settling = start({ isolation: "per-call" })
      expect(values(await settling.run([call("parkedT", 3000)]))).toEqual([7])
      expect(settling.faults()).toEqual([{ message: "the module's own pending timer or request blocked the worker for more than 40 ms while the runner waited for it after a call returned", afterCall: -1, call: 0 }])
    })
  })
})

describe("objects that a call makes (T-P6-648)", () => {
  const CLASSES = fixturePath("classes.ts")
  const make = (exportName: string, ...args: readonly unknown[]): ObjectCall => ({ moduleUrl: pathToFileURL(CLASSES).href, exportName, args })
  const run = async (exportName: string, args: readonly unknown[], objects: readonly ObjectAt[]): Promise<TsOutcome> => (await runOnce(CLASSES, [{ ...call(exportName, ...args), objects }]))[0]!
  const find = async (calls: readonly ObjectCall[], want: unknown, options: Partial<TsRunnerOptions> = {}) => {
    const runner = openTsRunner(CLASSES, { timeoutMs: HANG_BOUND_MS, isolation: "per-call", ...options })
    opened.push(runner)
    return runner.find(calls, want)
  }

  it("the export gets the object itself, at every place, and what the clone drops of it is no fact", async () => {
    const at = (path: ObjectAt["path"], ...args: readonly unknown[]): ObjectAt => ({ path, call: make("Kept.constructor", ...args) })
    expect(await run("sort", [{ n: 2, kept: 7 }], [at([0], 2)])).toMatchObject({ k: "returned", value: "Kept 9", argsAfter: [{ n: 2, kept: 7 }], erased: [] })
    expect(await run("sortIn", [0, { list: [null, { n: 3, kept: 7 }] }], [at([1, "list", 1], 3)])).toMatchObject({ k: "returned", value: "Kept 10", erased: [] })
    expect(await run("same", [{ n: 2, kept: 7 }], [at([0], 2)])).toMatchObject({ k: "returned", value: { n: 2, kept: 7 }, erased: [] })
    // An object that the function makes stays one.
    expect(await run("other", [{ n: 2, kept: 7 }], [at([0], 2)])).toMatchObject({ k: "returned", erased: [{ path: "$", what: "instance" }] })
  })

  it("a static method, a list of rest arguments, and an object in the arguments of the call", async () => {
    const inner: ObjectAt = { path: [0], call: make("Kept.of", 4) }
    const outer = { ...make("Holder.constructor", { n: 4, kept: 7 }, [1, 2]), rest: true, objects: [inner] }
    expect(await run("held", [{ inner: { n: 4, kept: 7 }, more: [1, 2] }], [{ path: [0], call: outer }])).toMatchObject({ k: "returned", value: "Kept 11 2", erased: [] })
  })

  it("nothing runs when the call throws, is not there or gives another object", async () => {
    const said = [[make("Kept.constructor", -1), "low"], [make("Kept.constructor", 3), "Kept.constructor gave another object"], [make("Kept.nothing"), "Kept.nothing is not a function"]] as const
    for (const [made, message] of said) expect(await run("marks", [{ n: 2, kept: 7 }], [{ path: [0], call: made }])).toEqual({ k: "runner", cause: "unmade", message })
    expect(await run("sort", [{ n: 2, kept: 8 }], [{ path: [0], call: make("Kept.constructor", 2) }])).toMatchObject({ cause: "unmade" })
  })

  it("`find` gives the first call with all the fields, else the first with the most of them, else nothing", async () => {
    const calls = [make("Kept.constructor", -1), make("Kept.constructor", 1), make("Kept.constructor", 2), make("Kept.of", 2)]
    expect(await find(calls, { n: 2, kept: 7 })).toMatchObject({ at: 2, exact: true, value: { n: 2, kept: 7 } })
    expect(await find(calls, { n: 2, kept: 0 })).toMatchObject({ at: 2, exact: false, value: { n: 2, kept: 7 } })
    expect(await find(calls, { n: 9, kept: 0 })).toMatchObject({ at: 1, exact: false })
    expect(await find([make("Kept.constructor", -1), make("sort", { n: 1, kept: 1 })], { n: 2, kept: 7 })).toBeUndefined()
    // What is no object is none of them, also when nothing better comes.
    expect(await find([make("Kept.text", 2)], { n: 2, kept: 7 })).toBeUndefined()
    expect(await find([], {})).toBeUndefined()
    expect(await find([make("forever")], {}, { timeoutMs: scaled(100) })).toEqual({ notRun: expect.stringMatching(/^timed out after \d+ ms$/) })
  })

  it("`find` says why Node ran none of the calls when the module does not load (T-P6-782)", async () => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), "tsl-find-")), "broken.ts")
    writeFileSync(file, "throw new Error('no start')\nexport class Kept {}\n")
    const runner = openTsRunner(file, { timeoutMs: HANG_BOUND_MS, isolation: "per-call" })
    opened.push(runner)
    expect(await runner.find([{ moduleUrl: pathToFileURL(file).href, exportName: "Kept.constructor", args: [] }], {})).toEqual({ notRun: expect.stringContaining("no start") })
  })

  it("fields are compared to their end, and an absent one is one that is `undefined`", async () => {
    const same: readonly (readonly [unknown, unknown, boolean])[] = [
      [{ a: undefined }, {}, true], [{}, { a: undefined }, true], [{ a: 1 }, {}, false], [{}, { a: 1 }, false], [{ a: null }, {}, false], [{ a: -0 }, { a: 0 }, false], [{ a: Number.NaN }, { a: Number.NaN }, true],
      [{ a: [1, [2]] }, { a: [1, [2]] }, true], [{ a: [1, undefined] }, { a: [1] }, false], [{ a: [1] }, { a: { 0: 1 } }, false], [{ a: { b: { c: 1 } } }, { a: { b: { c: 2 } } }, false],
      [{ a: new Map([["k", { v: 1 }]]) }, { a: new Map([["k", { v: 1 }]]) }, true], [{ a: new Map([["k", 1]]) }, { a: new Map([["k", 2]]) }, false], [{ a: new Map() }, { a: new Set() }, false], [{ a: new Set([1]) }, { a: new Set([1, 2]) }, false], [{ a: new Set() }, { a: {} }, false],
    ]
    for (const [value, want, exact] of same) expect(await find([make("Any.constructor", value)], want), `${JSON.stringify(value)} ${JSON.stringify(want)}`).toMatchObject({ exact })
  })
})
