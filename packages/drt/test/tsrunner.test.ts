import * as nodeFs from "node:fs"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"

import { openTsRunner } from "../src/tsrunner.ts"
import type { TsCall, TsOutcome, TsRunnerOptions } from "../src/tsrunner.ts"
import { FIXTURES } from "./tsrunner.fixtures.ts"

// The runner interface (D-06): one table covers every outcome. Fixture
// modules live in a per-run temp directory; the runner imports the real `.ts`
// files under Node type stripping, exactly like the corpus.
const fixtureDir = mkdtempSync(path.join(tmpdir(), "tsl-tsrunner-"))
for (const fixture of FIXTURES) writeFileSync(path.join(fixtureDir, fixture.name), fixture.source)
const fixturePath = (name: string): string => path.join(fixtureDir, name)
const BEHAVIOURS = fixturePath("behaviours.ts")

// The repository's Node typings are a narrow shim; the marker-file tests read through this view.
const { existsSync, readFileSync } = nodeFs as unknown as { existsSync(p: string): boolean; readFileSync(p: string, encoding: string): string }
interface Emitter {
  on(event: string, listener: (e: unknown) => void): void
  off(event: string, listener: (e: unknown) => void): void
}
const proc = process as unknown as Emitter

const call = (exportName: string, ...args: unknown[]): TsCall => ({ exportName, kind: "function", async: false, args })
const asyncCall = (exportName: string, ...args: unknown[]): TsCall => ({ exportName, kind: "function", async: true, args })
const constant = (exportName: string): TsCall => ({ exportName, kind: "constant", async: false, args: [] })

// Every run in a loop is raced against a watchdog, so a runner that loses a reply fails an assertion naming the iteration instead of hanging the suite.
async function watched<T>(work: Promise<T>, label: string, ms = 20000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const dog = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`watchdog: ${label} did not resolve within ${ms} ms`)), ms) })
  try {
    return await Promise.race([work, dog])
  } finally {
    clearTimeout(timer)
  }
}

const opened: { close(): void }[] = []
async function runOnce(modulePath: string, calls: readonly TsCall[], options: Partial<TsRunnerOptions> = {}): Promise<TsOutcome[]> {
  const runner = openTsRunner(modulePath, { timeoutMs: 5000, isolation: "per-module", ...options })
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
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 400, isolation: "per-module" })
    opened.push(runner)
    const outs = await runner.run([asyncCall("asyncCrash")])
    expect(outs).toEqual([{ k: "timeout", ms: 400 }])
    expect(runner.faults()).toEqual([{ message: "kaput", afterCall: -1 }])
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
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 400, isolation: "per-module" })
    opened.push(runner)
    const outs = await runner.run([call("add", 1, 1), call("hang"), call("add", 2, 2)])
    expect(outs.map((o) => o.k)).toEqual(["returned", "timeout", "returned"])
    expect(outs[1]).toEqual({ k: "timeout", ms: 400 })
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
    expect(Date.now() - started).toBeLessThan(4000)
  })

  it("reports a non-function export as runner: not-callable, and keeps serving", async () => {
    const outs = await runOnce(BEHAVIOURS, [call("notCallable"), call("missing"), call("add", 1, 2)])
    expect(outs).toMatchObject([{ k: "runner", cause: "not-callable" }, { k: "runner", cause: "not-callable" }, { k: "returned", value: 3 }])
  })

  it("reports process.exit in the module, at load or in a call, as runner: died", async () => {
    expect(await one(call("exit"))).toMatchObject({ k: "runner", cause: "died" })
    expect(await runOnce(fixturePath("exits-on-load.ts"), [call("f")])).toMatchObject([{ k: "runner", cause: "died" }])
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation: "per-module" })
    opened.push(runner)
    expect(await runner.run([call("exit"), call("add", 1, 1)])).toMatchObject([{ k: "runner", cause: "died" }, { k: "returned", value: 2 }])
  })

  it("a module that exits at top level resolves three queued calls to died and replaces the worker once", async () => {
    const runner = openTsRunner(fixturePath("exits-on-load.ts"), { timeoutMs: 5000, isolation: "per-module" })
    opened.push(runner)
    const outs = await runner.run([call("f"), call("f"), call("f")])
    expect(outs).toMatchObject([{ k: "runner", cause: "died" }, { k: "runner", cause: "died" }, { k: "runner", cause: "died" }])
    expect(runner.restarts).toBe(1)
  })

  it("run([]) resolves to [] and starts no worker", async () => {
    const logPath = fixturePath("marks-on-load.log")
    const loads = (): number => (existsSync(logPath) ? readFileSync(logPath, "utf8").split("\n").filter((l) => l === "loaded").length : 0)
    const before = loads()
    const runner = openTsRunner(fixturePath("marks-on-load.ts"), { timeoutMs: 5000, isolation: "per-module" })
    opened.push(runner)
    expect(await runner.run([])).toEqual([])
    await new Promise((resolve) => setTimeout(resolve, 700))
    expect(loads()).toBe(before)
    expect(runner.restarts).toBe(0)
  })

  it("reports arguments the clone cannot carry as runner: uncloneable for that call only", async () => {
    const outs = await runOnce(BEHAVIOURS, [call("add", 1, 2), call("add", () => 1, 2), call("add", 3, 4)])
    expect(outs).toMatchObject([{ k: "returned", value: 3 }, { k: "runner", cause: "uncloneable" }, { k: "returned", value: 7 }])
  })

  it("resolves the pending calls of a closed runner instead of leaving them hanging", async () => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation: "per-module" })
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
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 250, isolation: "per-module" })
    opened.push(runner)
    expect(countOf((await runner.run([call("countCall")]))[0])).toBe(1)
    expect(await runner.run([call("add", () => 1, 2)])).toMatchObject([{ k: "runner", cause: "uncloneable" }])
    await new Promise((resolve) => setTimeout(resolve, 900))
    expect(countOf((await runner.run([call("countCall")]))[0])).toBe(2)
    expect(runner.restarts).toBe(0)
  })

  it("a timer that fires with an empty queue is a no-op: fault() never kills an idle, healthy worker", async () => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation: "per-module" })
    opened.push(runner)
    expect(countOf((await runner.run([call("countCall")]))[0])).toBe(1)
    ;(runner as unknown as { fault(o: TsOutcome): void }).fault({ k: "timeout", ms: 5000 })
    expect(runner.restarts).toBe(0)
    expect(countOf((await runner.run([call("countCall")]))[0])).toBe(2)
  })

  it("a second run joining a pending head does not restart the head's clock", async () => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 900, isolation: "per-module" })
    opened.push(runner)
    await runner.run([call("countCall")])
    const started = Date.now()
    const first = runner.run([call("hang")])
    await new Promise((resolve) => setTimeout(resolve, 600))
    void runner.run([call("countCall")])
    expect(await first).toMatchObject([{ k: "timeout" }])
    expect(Date.now() - started).toBeLessThan(1400)
  })

  it("an uncloneable head in a pipelined batch hands the clock to the next call, which then times out on its own budget", async () => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 300, isolation: "per-module" })
    opened.push(runner)
    await runner.run([call("countCall")])
    const outs = await runner.run([call("add", () => 1, 2), call("hang"), call("countCall")])
    expect(outs.map((o) => o.k)).toEqual(["runner", "timeout", "returned"])
    expect(runner.restarts).toBe(1)
  })

  it("a run after close() resolves to died without starting a worker", async () => {
    const markerPath = fixturePath("marks-on-load.ts")
    const logPath = fixturePath("marks-on-load.log")
    const runner = openTsRunner(markerPath, { timeoutMs: 5000, isolation: "per-module" })
    expect(await runner.run([call("ping")])).toMatchObject([{ k: "returned", value: 1 }])
    runner.close()
    const loads = (): number => (existsSync(logPath) ? readFileSync(logPath, "utf8").split("\n").filter((l) => l === "loaded").length : 0)
    expect(loads()).toBe(1)
    expect(await runner.run([call("ping"), call("ping")])).toMatchObject([{ k: "runner", cause: "died", message: "the runner was closed" }, { k: "runner", cause: "died" }])
    await new Promise((resolve) => setTimeout(resolve, 700))
    expect(loads()).toBe(1)
    runner.close()
    expect(await runner.run([call("ping")])).toMatchObject([{ k: "runner", cause: "died" }])
    expect(runner.restarts).toBe(0)
  })

  it("a run on a runner closed before its first run resolves to died and never loads the module", async () => {
    const logPath = fixturePath("marks-on-load.log")
    const before = existsSync(logPath) ? readFileSync(logPath, "utf8").length : 0
    const runner = openTsRunner(fixturePath("marks-on-load.ts"), { timeoutMs: 5000, isolation: "per-call" })
    runner.close()
    expect(await runner.run([call("ping")])).toMatchObject([{ k: "runner", cause: "died" }])
    await new Promise((resolve) => setTimeout(resolve, 700))
    expect(existsSync(logPath) ? readFileSync(logPath, "utf8").length : 0).toBe(before)
  })
})

describe("openTsRunner: exotic values and faults (D-06 totality table)", () => {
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
    { name: "a 100000-deep array", call: call("deepArray"), expect: { k: "runner", cause: "uncloneable" }, state: "kept" },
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
        const runner = openTsRunner(BEHAVIOURS, { timeoutMs: row.state === "fresh" ? 500 : 20000, isolation: "per-module" })
        opened.push(runner)
        const outs = await runner.run([call("countCall"), row.call, call("countCall")])
        expect(outs).toHaveLength(3)
        expect(countOf(outs[0])).toBe(1)
        expect(outs[1]).toMatchObject(row.expect)
        expect(countOf(outs[2])).toBe(row.state === "kept" ? 2 : 1)
        expect(runner.restarts).toBe(row.state === "kept" ? 0 : 1)
        // The same row on a per-call runner is as total.
        const isolated = openTsRunner(BEHAVIOURS, { timeoutMs: row.state === "fresh" ? 500 : 20000, isolation: "per-call" })
        opened.push(isolated)
        expect(await isolated.run([row.call])).toMatchObject([row.expect])
        await new Promise((resolve) => setTimeout(resolve, 50))
      } finally {
        proc.off("uncaughtException", onUncaught)
        proc.off("unhandledRejection", onUncaught)
      }
      expect(uncaught).toEqual([])
    }, 60000)
  }

  function countOf(o: TsOutcome | undefined): unknown {
    return o?.k === "returned" ? o.value : o
  }

  it("a process.exit from a later timer after the return is not lost: the next run still resolves on a fresh worker", async () => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation: "per-module" })
    opened.push(runner)
    expect(await runner.run([call("exitLater")])).toMatchObject([{ k: "returned", value: 1 }])
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(await runner.run([call("add", 1, 2)])).toMatchObject([{ k: "returned", value: 3 }])
    expect(runner.faults()).toEqual([])
  })

  it("a sparse array of 3 million holes yields at most nine erased facts, not three million", async () => {
    const out = await one(call("sparseArray"), { timeoutMs: 20000 })
    expect(out.k === "returned" && out.erased.length).toBeLessThanOrEqual(9)
  })

  it("concurrent runs on one runner and on several runners each resolve in their own order", async () => {
    const shared = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation: "per-module" })
    opened.push(shared)
    const batches = Array.from({ length: 6 }, (_, b) => Array.from({ length: 5 }, (_, i) => call("add", b * 10, i)))
    const sharedOuts = await Promise.all(batches.map((batch) => shared.run(batch)))
    sharedOuts.forEach((outs, b) => expect(outs.map(countOf)).toEqual([0, 1, 2, 3, 4].map((i) => b * 10 + i)))
    const several = batches.map(() => {
      const r = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation: "per-call" })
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
  const settle = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
  const values = (outs: readonly TsOutcome[]): unknown[] => outs.map((o) => (o.k === "returned" ? o.value : o.k))
  const open = (isolation: "per-call" | "per-module", timeoutMs = 5000): ReturnType<typeof openTsRunner> => {
    const r = openTsRunner(BEHAVIOURS, { timeoutMs, isolation })
    opened.push(r)
    return r
  }

  it("a call's own timeoutMs replaces the runner's budget for that call only (no call: a fault, so it sits in this describe)", async () => {
    const runner = open("per-module", 60000)
    const outs = await watched(runner.run([call("countCall"), { ...call("hang"), timeoutMs: 200 }, call("countCall")]), "per-call budget", 15000)
    expect(outs[1]).toEqual({ k: "timeout", ms: 200 })
    expect(values([outs[0]!, outs[2]!])).toEqual([1, 1])
  }, 30000)

  for (const isolation of ["per-module", "per-call"] as const) {
    it(`[count, leaky, count, count] gives the real results in 200 of 200 runs (${isolation}), and one fault naming the rejection per run`, async () => {
      const expected = isolation === "per-module" ? [1, 9, 2, 3] : [1, 9, 1, 1]
      for (let i = 0; i < 200; i += 1) {
        const runner = open(isolation)
        const outs = await watched(runner.run([call("countCall"), call("leaky"), call("countCall"), call("countCall")]), `iteration ${i} (${isolation})`)
        expect(values(outs), `iteration ${i}`).toEqual(expected)
        // The fault precedes the reply of the call that raised it (one macrotask), so it is already recorded: after call 0, before call 1's reply.
        expect(runner.faults(), `iteration ${i}`).toEqual([{ message: "rej", afterCall: 0 }])
        expect(runner.restarts).toBe(0)
        runner.close()
      }
    }, 90000)
  }

  it("a timer that throws after the call returned is a fault, not the death of the next call (per-module)", async () => {
    const runner = open("per-module")
    const outs = await runner.run([call("countCall"), call("leakyTimer"), call("countCall"), call("countCall")])
    expect(values(outs)).toEqual([1, 9, 2, 3])
    await settle(150)
    expect(runner.faults().map((f) => f.message)).toEqual(["t"])
    expect(runner.restarts).toBe(0)
    expect(values(await runner.run([call("countCall")]))).toEqual([4])
  })

  it("a timer that throws in a per-call worker is a fault of its call's window, never a call outcome (the worker settles before its reply)", async () => {
    for (let i = 0; i < 20; i += 1) {
      const runner = open("per-call")
      const outs = await runner.run([call("countCall"), call("leakyTimer"), call("countCall"), call("countCall")])
      expect(values(outs), `iteration ${i}`).toEqual([1, 9, 1, 1])
      expect(runner.faults(), `iteration ${i}`).toEqual([{ message: "t", afterCall: 0 }])
      runner.close()
    }
  })

  // T-RUN-03 review F1: the settle. Real timers firing well after the old 10 ms window; the exact limit is pinned.
  describe("the settle: what is observable after a call returned", () => {
    const leak = (name: string, ms?: number): TsCall[] => [call("countCall"), call(name, ...(ms === undefined ? [] : [ms])), call("countCall")]
    for (const isolation of ["per-module", "per-call"] as const) {
      for (const [name, ms, message] of [["leakyTimerIn", 15, "late 15"], ["leakyTimerIn", 50, "late 50"], ["leakyRejectIn", 30, "late rejection 30"], ["leakyRejectIn", 90, "late rejection 90"]] as const) {
        it(`${name}(${ms}) is observed (${isolation}): a fault after the call, results unchanged`, async () => {
          const runner = open(isolation)
          const outs = await runner.run(leak(name, ms))
          await runner.settle()
          expect(values(outs)).toEqual(isolation === "per-module" ? [1, 9, 2] : [1, 9, 1])
          expect(runner.faults().map((f) => f.message)).toEqual([message])
          expect(runner.restarts).toBe(0)
          runner.close()
        })
      }
      it(`a chain of two timers (20 ms each) is one wait, observed (${isolation})`, async () => {
        const runner = open(isolation)
        await runner.run(leak("leakyChain"))
        await runner.settle()
        expect(runner.faults().map((f) => f.message)).toEqual(["chained"])
        runner.close()
      })
    }

    it("per-module: the fault of a timer is read after settle() only; the settle consumes no call id (the next call is still id 3)", async () => {
      const runner = open("per-module")
      await runner.run(leak("leakyTimerIn", 40))
      await runner.settle()
      expect(runner.faults()).toEqual([{ message: "late 40", afterCall: 2 }])
      await runner.run([call("leaky")])
      expect(runner.faults()).toEqual([{ message: "late 40", afterCall: 2 }, { message: "rej", afterCall: 2 }])
      runner.close()
    })

    it("LIMIT: a timer later than the settle bound is not observed (the bound is the documented limit, widening it is a deliberate change)", async () => {
      for (const isolation of ["per-module", "per-call"] as const) {
        const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation, settleMs: 40 })
        opened.push(runner)
        const outs = await runner.run(leak("leakyTimerIn", 300))
        await runner.settle()
        expect(values(outs), isolation).toEqual(isolation === "per-module" ? [1, 9, 2] : [1, 9, 1])
        expect(runner.faults(), isolation).toEqual([])
        runner.close()
      }
    })

    it("LIMIT: an unref()ed timer is not held by the event loop and is not observed", async () => {
      const runner = open("per-call")
      await runner.run(leak("leakyUnref"))
      expect(runner.faults()).toEqual([])
      runner.close()
    })

    it("a pending interval makes the settle last its bound and no longer; the call result is untouched", async () => {
      const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation: "per-module", settleMs: 60 })
      opened.push(runner)
      const outs = await runner.run([call("leakyInterval")])
      expect(values(outs)).toEqual([1])
      const t = Date.now()
      await runner.settle()
      const took = Date.now() - t
      expect(took).toBeGreaterThanOrEqual(50)
      expect(took).toBeLessThan(2000)
      expect(runner.faults()).toEqual([])
      runner.close()
    })

    it("a clean module settles at once: the worker's own port is not something the module holds", async () => {
      for (const isolation of ["per-module", "per-call"] as const) {
        const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation, settleMs: 5000 })
        opened.push(runner)
        const started = Date.now()
        await runner.run([call("countCall"), call("countCall")])
        await runner.settle()
        // A settle that waited on the port would last the whole 5000 ms bound.
        expect(Date.now() - started, isolation).toBeLessThan(2500)
        runner.close()
      }
    })

    it("a per-call worker's settle is not the call's time: the call budget does not run out while the worker settles", async () => {
      const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 100, isolation: "per-call", settleMs: 400 })
      opened.push(runner)
      const outs = await runner.run([call("leakyTimerIn", 250)])
      expect(values(outs)).toEqual([9])
      expect(runner.faults()).toEqual([{ message: "late 250", afterCall: -1 }])
      runner.close()
    })

    // T-RUN-03 review F6: the call's outcome survives its own settle. Real timers, real worker.
    describe("F6: the outcome of a call never depends on its settle", () => {
      const fresh = (isolation: "per-call" | "per-module", settleMs = 60): ReturnType<typeof openTsRunner> => {
        const r = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation, settleMs })
        opened.push(r)
        return r
      }
      for (const isolation of ["per-call", "per-module"] as const) {
        it(`a timer that exits the process during the settle: the call is still \`returned 7\` (${isolation}), as on main`, async () => {
          const runner = fresh(isolation)
          const outs = await watched(runner.run([call("exitT"), call("countCall")]), `exitT ${isolation}`)
          await runner.settle()
          expect(outs[0]).toEqual({ k: "returned", value: 7, argsAfter: [], erased: [] })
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
        const outs = await runner.run([call("countCall"), call("exitT"), call("countCall")])
        expect(values(outs)).toEqual([1, 7, 1])
        expect(runner.faults()).toHaveLength(1)
        expect(runner.faults()[0]).toMatchObject({ afterCall: 0 })
        runner.close()
      })
      it("per-call: a timer that spins during the settle: the call is `returned 7`, the block is a fault, the settle ends at the slack bound, not the call budget", async () => {
        const runner = fresh("per-call", 50)
        const started = Date.now()
        const outs = await watched(runner.run([call("spinT"), call("countCall")]), "spinT", 30000)
        const took = Date.now() - started
        expect(outs[0]).toEqual({ k: "returned", value: 7, argsAfter: [], erased: [] })
        expect(outs[1]).toMatchObject({ k: "returned", value: 1 })
        expect(runner.faults()).toHaveLength(1)
        expect(runner.faults()[0]!.message).toMatch(/blocked the worker for more than \d+ ms/)
        // A settle that ran on the call budget (5000 ms) would take 5 s; the bound is settleMs + SETTLE_SLACK_MS (1000 ms).
        expect(took).toBeLessThan(3500)
        expect(runner.restarts).toBe(1)
        runner.close()
      }, 40000)
      it("a thrown value is kept too: exit after a throw is `threw boom`, plus the fault (per-call)", async () => {
        const runner = fresh("per-call")
        const outs = await runner.run([call("exitThenThrow")])
        expect(outs[0]).toMatchObject({ k: "threw", thrown: { k: "error", error: { message: "boom" } } })
        expect(runner.faults()).toHaveLength(1)
        runner.close()
      })
      it("an async call is kept too (per-call)", async () => {
        const runner = fresh("per-call")
        const outs = await runner.run([asyncCall("exitAsync")])
        expect(outs[0]).toMatchObject({ k: "returned", value: 7 })
        expect(runner.faults()).toHaveLength(1)
        runner.close()
      })
      it("a nested timer (20 ms then 20 ms) that exits is the same: returned, one fault", async () => {
        const runner = fresh("per-call")
        const outs = await runner.run([call("exitNested")])
        expect(outs[0]).toMatchObject({ k: "returned", value: 7 })
        expect(runner.faults()).toHaveLength(1)
        runner.close()
      })
      it("a fault thrown by a timer after the return is still recorded and the outcome unchanged (both isolations), nested 30+30", async () => {
        for (const isolation of ["per-call", "per-module"] as const) {
          const runner = fresh(isolation, 100)
          const outs = await runner.run([call("throwThenSpin")])
          await runner.settle()
          expect(outs[0], isolation).toMatchObject({ k: "returned", value: 9 })
          expect(runner.faults().map((f) => f.message), isolation).toEqual(["nested 3x30"])
          expect(runner.restarts).toBe(0)
          runner.close()
        }
      })
      // T-RUN-03 review round 3, F8: the held outcome of a settle that ended in a death belongs to that call only.
      it("F8: a call after a settle death is not affected by the dead call's held outcome: a slow call returns its own value, a never-returning call is a timeout", async () => {
        const runner = fresh("per-call", 60)
        const never: TsCall = { ...asyncCall("neverResolves"), timeoutMs: 400 }
        const outs = await watched(runner.run([call("exitT"), asyncCall("slow", 1300), call("exitT"), never]), "F8 held", 30000)
        // A stale held outcome would make the next call's deadline the settle bound (1060 ms), swallow its timeout and answer `returned 7`.
        expect(outs[0]).toMatchObject({ k: "returned", value: 7 })
        expect(outs[1]).toMatchObject({ k: "returned", value: 1300 })
        expect(outs[2]).toMatchObject({ k: "returned", value: 7 })
        expect(outs[3]).toEqual({ k: "timeout", ms: 400 })
        expect(runner.faults()).toHaveLength(2)
        runner.close()
      }, 40000)
      for (const isolation of ["per-call", "per-module"] as const) {
        it(`F8: a call that returns an uncloneable value and arms a throwing timer is runner: uncloneable and the timer's fault is recorded (${isolation})`, async () => {
          const runner = fresh(isolation, 100)
          const outs = await watched(runner.run([call("lateUnclone"), call("countCall")]), `lateUnclone ${isolation}`)
          await runner.settle()
          expect(outs[0]).toMatchObject({ k: "runner", cause: "uncloneable" })
          expect(outs[1]).toMatchObject({ k: "returned", value: 1 })
          expect(runner.faults().map((f) => f.message)).toEqual(["late-unclone"])
          runner.close()
        })
      }
      // T-RUN-03 review round 3, F9: the settle of a per-module worker is the runner's own call; a death or a block in it is a fault like per-call.
      it("F9: per-module, a timer that exits the worker during the final settle is a fault and changes no outcome", async () => {
        const runner = fresh("per-module", 60)
        const outs = await watched(runner.run([call("countCall"), call("exitT")]), "F9 exit")
        await watched(runner.settle(), "F9 exit settle")
        expect(values(outs)).toEqual([1, 7])
        expect(runner.faults()).toHaveLength(1)
        expect(runner.faults()[0]!.message).toMatch(/killed the worker .*exited with code 3.* after a call returned/)
        expect(runner.faults()[0]).toMatchObject({ afterCall: 1 })
        expect(runner.restarts).toBe(1)
        runner.close()
      })
      it("F9: per-module, a timer that spins during the final settle is a fault (a block) and changes no outcome", async () => {
        const runner = fresh("per-module", 50)
        const outs = await watched(runner.run([call("spinT")]), "F9 spin", 30000)
        const started = Date.now()
        await watched(runner.settle(), "F9 spin settle", 30000)
        expect(outs[0]).toEqual({ k: "returned", value: 7, argsAfter: [], erased: [] })
        expect(runner.faults()).toHaveLength(1)
        expect(runner.faults()[0]!.message).toMatch(/blocked the worker for more than \d+ ms/)
        expect(runner.restarts).toBe(1)
        expect(Date.now() - started).toBeLessThan(30000)
        runner.close()
      }, 40000)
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
    describe("F7: a chain of timers is cut where the settle bound falls", () => {
      const chain = (isolation: "per-call" | "per-module", a: number, b: number, settleMs: number): Promise<string[]> => {
        const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation, settleMs })
        opened.push(runner)
        return runner.run([call("chainOf", a, b)]).then(async () => {
          await runner.settle()
          const messages = runner.faults().map((f) => f.message)
          runner.close()
          return messages
        })
      }
      for (const isolation of ["per-call", "per-module"] as const) {
        it(`60 + 60 ms against a 100 ms bound is not observed; 30 + 30 is (${isolation})`, async () => {
          expect(await chain(isolation, 60, 60, 100)).toEqual([])
          expect(await chain(isolation, 30, 30, 100)).toEqual(["chain 30+30"])
        })
      }
    })

    // Gap A: what was still pending at the bound is reported.
    describe("pendingAtBound: resources still held when the settle gave up", () => {
      for (const isolation of ["per-call", "per-module"] as const) {
        it(`an interval is counted, a clean module and an unref()ed interval are not (${isolation})`, async () => {
          const held = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation, settleMs: 40 })
          opened.push(held)
          await held.run([call("leakyInterval")])
          await held.settle()
          expect(held.pendingAtBound()).toBe(1)
          held.close()
          const clean = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation, settleMs: 40 })
          opened.push(clean)
          await clean.run([call("countCall")])
          await clean.settle()
          expect(clean.pendingAtBound()).toBe(0)
          clean.close()
          const unref = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation, settleMs: 40 })
          opened.push(unref)
          await unref.run([call("leakyIntervalUnref")])
          await unref.settle()
          expect(unref.pendingAtBound(), "an unref()ed timer is not seen (documented)").toBe(0)
          unref.close()
        })
      }
      it("a timer that completes within the bound is not pending at it; one that outlasts it is", async () => {
        const within = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation: "per-call", settleMs: 100 })
        opened.push(within)
        await within.run([call("leakyTimerIn", 20)])
        expect(within.pendingAtBound()).toBe(0)
        within.close()
        const beyond = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation: "per-call", settleMs: 40 })
        opened.push(beyond)
        await beyond.run([call("leakyTimerIn", 400)])
        expect(beyond.pendingAtBound()).toBe(1)
        beyond.close()
      })
    })

    it("settle() after close, on a runner that never started, and in per-call isolation resolves at once", async () => {
      const unopened = open("per-module")
      await unopened.settle()
      const perCall = open("per-call")
      await perCall.run([call("countCall")])
      await perCall.settle()
      const closed = open("per-module")
      await closed.run([call("countCall")])
      closed.close()
      await closed.settle()
    })
  })

  it("a rejection that fires while the NEXT call is running does not touch that call (it returns; the fault sits after the leaky call)", async () => {
    for (const isolation of ["per-module", "per-call"] as const) {
      const runner = open(isolation)
      const outs = await runner.run([call("countCall"), call("leakyIn", 30), asyncCall("slow", 200), call("countCall")])
      expect(values(outs), isolation).toEqual(isolation === "per-module" ? [1, 1, 200, 2] : [1, 1, 200, 1])
      // Per-module: the 30 ms timer fires while the NEXT call runs, so it is placed after call 1. Per-call: the worker settles before call 1's reply, so the timer is observed there (placed after call 0, before call 1's reply).
      expect(runner.faults(), isolation).toEqual([{ message: "mid", afterCall: isolation === "per-module" ? 1 : 0 }])
      expect(runner.restarts, isolation).toBe(0)
    }
  })

  it("two leaky calls in a row, each its own fault, in order, and the neighbours are untouched", async () => {
    for (const isolation of ["per-module", "per-call"] as const) {
      const runner = open(isolation)
      const outs = await runner.run([call("leaky"), call("leaky"), call("countCall"), call("leaky"), call("countCall")])
      expect(values(outs), isolation).toEqual(isolation === "per-module" ? [9, 9, 1, 9, 2] : [9, 9, 1, 9, 1])
      expect(runner.faults(), isolation).toEqual([{ message: "rej", afterCall: -1 }, { message: "rej", afterCall: 0 }, { message: "rej", afterCall: 2 }])
    }
  })

  it("a leaky call that is the last one: the fault is recorded before run() resolves, then close() is harmless", async () => {
    for (const isolation of ["per-module", "per-call"] as const) {
      const runner = open(isolation)
      const outs = await runner.run([call("countCall"), call("leaky")])
      expect(values(outs), isolation).toEqual([1, 9])
      expect(runner.faults(), isolation).toEqual([{ message: "rej", afterCall: 0 }])
      runner.close()
      expect(runner.faults(), isolation).toEqual([{ message: "rej", afterCall: 0 }])
      expect(await runner.run([call("countCall")]), isolation).toMatchObject([{ k: "runner", cause: "died" }])
    }
  })

  it("a rejection created by a call that then times out: the timeout owns the call, the rejection is a fault, the neighbours are untouched", async () => {
    for (const isolation of ["per-module", "per-call"] as const) {
      const runner = open(isolation, 300)
      const outs = await runner.run([call("countCall"), asyncCall("leakyThenNever"), call("countCall")])
      expect(outs.map((o) => o.k), isolation).toEqual(["returned", "timeout", "returned"])
      expect(outs[1]).toEqual({ k: "timeout", ms: 300 })
      expect(runner.faults(), isolation).toEqual([{ message: "own", afterCall: 0 }])
      expect(runner.restarts).toBe(1)
    }
  })

  it("afterCall counts a call that timed out as settled: a fault after it is placed after it", async () => {
    const runner = open("per-module", 300)
    const outs = await runner.run([asyncCall("leakyThenNever"), call("leaky")])
    expect(outs.map((o) => o.k)).toEqual(["timeout", "returned"])
    expect(runner.faults()).toEqual([{ message: "own", afterCall: -1 }, { message: "rej", afterCall: 0 }])
  })

  it("a leaky call that then exits the process: the call that returned keeps its result, the exit is a death only for the call running at that time", async () => {
    const runner = open("per-module")
    expect(await runner.run([call("leakyThenExit")])).toMatchObject([{ k: "returned", value: 1 }])
    expect(runner.faults()).toEqual([{ message: "before exit", afterCall: -1 }])
    await settle(300)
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
    const running = runner.run([call("hang"), call("countCall")])
    await settle(100)
    ;(runner as unknown as { worker: { terminate(): Promise<number> } }).worker.terminate().catch(() => {})
    const outs = await running
    expect(outs[0]).toMatchObject({ k: "runner", cause: "died" })
    expect(values([outs[1]!])).toEqual([1])
  })

  it("an unhandled rejection at module load is a fault (afterCall -1), not a load failure: the calls run", async () => {
    const runner = openTsRunner(fixturePath("rejects-on-load.ts"), { timeoutMs: 5000, isolation: "per-module" })
    opened.push(runner)
    expect(await runner.run([call("f")])).toMatchObject([{ k: "returned", value: 1 }])
    expect(runner.faults()).toEqual([{ message: "at load", afterCall: -1 }])
  })

  it("a timer that throws while a top-level await is still loading is a fault recorded before ready (afterCall -1), not the death of every queued call", async () => {
    const runner = openTsRunner(fixturePath("throws-during-load.ts"), { timeoutMs: 5000, isolation: "per-module", loadTimeoutMs: 20000 })
    opened.push(runner)
    expect(await runner.run([call("f")])).toMatchObject([{ k: "returned", value: 1 }])
    expect(runner.faults()).toEqual([{ message: "during load", afterCall: -1 }])
  })

  it("a flood of rejections is bounded; a rejection with an unprintable reason is still a fault", async () => {
    const runner = open("per-module")
    expect(values(await runner.run([call("floodRejections"), call("leakyHostile"), call("countCall")]))).toEqual([1, 1, 1])
    expect(runner.faults().length).toBeLessThanOrEqual(64)
    expect(runner.faults().length).toBeGreaterThan(0)
  })

  it("process.emit(uncaughtException) inside a call returns, with one fault", async () => {
    const runner = open("per-module")
    expect(values(await runner.run([call("emitUncaught")]))).toEqual([1])
    expect(runner.faults()).toEqual([{ message: "fake", afterCall: -1 }])
  })

  it("two rejections between the same replies share their afterCall, in raising order", async () => {
    const runner = open("per-module")
    expect(values(await runner.run([call("countCall"), call("twoRejections"), call("countCall")]))).toEqual([1, 1, 2])
    expect(runner.faults()).toEqual([{ message: "r1", afterCall: 0 }, { message: "r2", afterCall: 0 }])
  })

  it("a flood of 200 rejections leaves exactly 64 faults (the worker's bound)", async () => {
    const runner = open("per-module")
    expect(values(await runner.run([call("floodRejections"), call("countCall")]))).toEqual([1, 1])
    expect(runner.faults()).toHaveLength(64)
  })

  it("a rejection whose reason is not an Error is a fault carrying the reason (the unhandledRejection handler, not the uncaught one)", async () => {
    const runner = open("per-module")
    expect(values(await runner.run([call("plainReasons"), call("countCall")]))).toEqual([1, 1])
    expect(runner.faults()).toEqual([{ message: "plain string", afterCall: -1 }])
  })

  it("a fault message is cut at 500 characters", async () => {
    const runner = open("per-module")
    expect(values(await runner.run([call("longReason")]))).toEqual([1])
    expect(runner.faults()).toEqual([{ message: "y".repeat(500), afterCall: -1 }])
  })

  it("faults() returns a copy: changing it changes nothing", async () => {
    const runner = open("per-module")
    await runner.run([call("leaky")])
    ;(runner.faults() as { message: string; afterCall: number }[]).push({ message: "forged", afterCall: 7 })
    expect(runner.faults()).toEqual([{ message: "rej", afterCall: -1 }])
  })

  // F1: a call that patches the globals the worker itself uses cannot change its own outcome or its neighbours'.
  for (const [name, value] of [["patchImmediateUndefined", 11], ["patchImmediateNoop", 12], ["patchPromise", 13], ["patchProcessOn", 14], ["patchPostMessage", 15]] as const) {
    it(`${name}: the call returns its value, the neighbours theirs, no restart`, async () => {
      for (const isolation of ["per-module", "per-call"] as const) {
        const runner = open(isolation)
        const outs = await watched(runner.run([call("countCall"), call(name), call("countCall"), call("countCall")]), name, 20000)
        expect(values(outs), `${name} ${isolation}`).toEqual(isolation === "per-module" ? [1, value, 2, 3] : [1, value, 1, 1])
        expect(runner.restarts, `${name} ${isolation}`).toBe(0)
      }
    }, 60000)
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
  }, 90000)
})
