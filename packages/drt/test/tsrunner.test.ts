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
