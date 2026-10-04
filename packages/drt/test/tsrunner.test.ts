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

  it("names an uncaught exception of the worker in the died outcome of the call it killed", async () => {
    const out = await one(asyncCall("asyncCrash"))
    expect(out).toMatchObject({ k: "runner", cause: "died" })
    expect((out as { message: string }).message).toContain("worker error: kaput")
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

  it("a process.exit from a later timer, and a timer throw after the return, are not lost: the next run still resolves on a fresh worker", async () => {
    for (const name of ["exitLater", "lateThrow"]) {
      const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation: "per-module" })
      opened.push(runner)
      expect(await runner.run([call(name)]), name).toMatchObject([{ k: "returned", value: 1 }])
      await new Promise((resolve) => setTimeout(resolve, 400))
      expect(await runner.run([call("add", 1, 2)]), name).toMatchObject([{ k: "returned", value: 3 }])
    }
  })

  it("a sparse array of 3 million holes yields at most nine erased facts, not three million", async () => {
    const out = await one(call("sparseArray"), { timeoutMs: 20000 })
    expect(out.k === "returned" && out.erased.length).toBeLessThanOrEqual(9)
  })

  it("an unhandled rejection after the return kills the worker: the call that returned is not lost, and a later run resolves", async () => {
    const runner = openTsRunner(BEHAVIOURS, { timeoutMs: 5000, isolation: "per-module" })
    opened.push(runner)
    const outs = await runner.run([call("lateReject"), call("add", 1, 2)])
    // The reply and the worker's error travel on different channels: the call that returned may be reported as returned or as the worker's death, never lost and never thrown.
    expect(["returned", "runner"]).toContain(outs[0]!.k)
    expect(["returned", "runner"]).toContain(outs[1]!.k)
    expect(await runner.run([call("add", 3, 4)])).toMatchObject([{ k: "returned", value: 7 }])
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
