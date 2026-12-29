import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Worker } from "node:worker_threads"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { openTsRunner } from "../src/tsrunner.ts"
import type { TsCall } from "../src/tsrunner.ts"

// The timer of `leaves` holds the worker while the host sends the next call, so that call is never begun.
const PROGRAM = `
let made = 0
export function count(): number { made += 1; return made }
export function leaves(how: string): number { setTimeout(() => { const end = Date.now() + 200; while (how === "blocks" || Date.now() < end) { /* uses the processor */ } process.exit(3) }, 0); return 7 }
export function value(n: number): number { return n }
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))
const block = (): void => { for (;;) { /* uses the processor */ } }
export function later(ms: number, how: string): number { setTimeout(() => { if (how === "blocks") block(); if (how === "exits") process.exit(3) }, ms); return 7 }
export async function waits(ms: number): Promise<number> { await wait(ms); return 8 }
export async function hangs(ms: number): Promise<number> { await wait(ms); block(); return 8 }
export function atOnce(how: string): number { setImmediate(() => { if (how === "blocks") block(); process.exit(3) }); return 7 }
`
describe("a call that was sent and not begun (T-P6-405)", () => {
  let dir = ""
  beforeAll(() => { dir = mkdtempSync(join(tmpdir(), "tsl-not-begun-")); writeFileSync(join(dir, "p.ts"), PROGRAM) })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const call = (exportName: string, ...args: unknown[]): TsCall => ({ exportName, kind: "function", async: false, args }) as TsCall
  it.each([["blocks", "blocked the worker for more than 100 ms"], ["exits", "killed the worker (worker exited with code 3)"]])("the timer of the call before %s: the call is made, and the fault is recorded", { timeout: 60000 }, async (how, what) => {
    const runner = openTsRunner(join(dir, "p.ts"), { timeoutMs: 400, isolation: "per-module" })
    try {
      expect(await runner.run([call("leaves", how)])).toMatchObject([{ k: "returned", value: 7 }])
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(await runner.run([call("value", 1), call("value", 2)])).toMatchObject([{ k: "returned", value: 1 }, { k: "returned", value: 2 }])
      expect(runner.faults()).toEqual([{ message: `the module's own pending timer or request ${what} while the runner waited for it after a call returned`, afterCall: 0 }])
    } finally {
      runner.close()
    }
  })
  const blocked = (afterCall: number): object => ({ message: "the module's own pending timer or request blocked the worker for more than 100 ms while the runner waited for it after a call returned", afterCall })
  it("a timer of an earlier call blocks an async call that waits: the call has its answer, and the block is a fault", { timeout: 60000 }, async () => {
    const runner = openTsRunner(join(dir, "p.ts"), { timeoutMs: 400, isolation: "per-module" })
    try {
      const asyncCall = { ...call("waits", 100), async: true } as TsCall
      expect(await runner.run([call("later", 30, "blocks"), asyncCall, call("value", 1)])).toMatchObject([{ value: 7 }, { k: "returned", value: 8 }, { value: 1 }])
      // What was open in the stopped worker is said too (T-P6-604): the runner does not know which timer blocked it.
      expect(runner.faults()).toEqual([expect.objectContaining({ since: 0, call: null, undecided: true }), blocked(0)])
    } finally {
      runner.close()
    }
  })
  it("a call that blocks by itself is a timeout and no fault of its own; what an earlier call left behind is open for ever", { timeout: 60000 }, async () => {
    const runner = openTsRunner(join(dir, "p.ts"), { timeoutMs: 400, isolation: "per-module" })
    try {
      const asyncCall = { ...call("hangs", 1), async: true } as TsCall
      expect(await runner.run([call("later", 60000, "is harmless"), asyncCall, call("value", 1)])).toMatchObject([{ value: 7 }, { k: "timeout", ms: 400 }, { value: 1 }])
      expect(runner.faults()).toEqual([expect.objectContaining({ since: 0, call: null, undecided: true })])
    } finally {
      runner.close()
    }
  })
  it.each([["per-call", "blocks"], ["per-call", "exits"], ["per-module", "blocks"], ["per-module", "exits"]] as const)("what runs as soon as its call has returned takes no answer from it (%s, %s)", { timeout: 60000 }, async (isolation, how) => {
    const runner = openTsRunner(join(dir, "p.ts"), { timeoutMs: 400, isolation })
    try {
      expect(await runner.run([call("atOnce", how), call("value", 1)])).toMatchObject([{ k: "returned", value: 7 }, { k: "returned", value: 1 }])
      expect(runner.faults()).toHaveLength(1)
    } finally {
      runner.close()
    }
  })
  // How often the function runs: a call that never ends is made again only where a timer of before it can be the block, and then once.
  it.each<[string, string, boolean, number, boolean]>([
    ["an async call beside a timer that was left behind", "setInterval(() => {}, 60000)", true, 2, true],
    ["an async call, the first of its worker, beside a timer of the module", "setInterval(() => {}, 60000)", true, 2, false],
    ["an async call beside nothing", "", true, 1, true],
    ["a call that is not async, beside a timer", "setInterval(() => {}, 60000)", false, 1, true],
  ])("a call that never ends is not made for ever: %s", { timeout: 20000 }, async (_, atLoad, async, times, first) => {
    const file = join(dir, "times")
    writeFileSync(file, "")
    writeFileSync(join(dir, "endless.ts"), `import { appendFileSync } from "node:fs"
${atLoad}
export function value(n: number): number { return n }
export ${async ? "async " : ""}function endless(file: string): ${async ? "Promise<number>" : "number"} { appendFileSync(file, "x"); for (;;) { /* uses the processor */ } }`)
    const runner = openTsRunner(join(dir, "endless.ts"), { timeoutMs: 400, isolation: "per-module" })
    try {
      if (first) expect(await runner.run([call("value", 1)])).toMatchObject([{ value: 1 }])
      expect(await runner.run([{ ...call("endless", file), async } as TsCall, call("value", 2)])).toMatchObject([{ k: "timeout", ms: 400 }, { value: 2 }])
      expect(readFileSync(file, "utf8")).toBe("x".repeat(times))
      // The timer of the module may be that of a call of the stopped worker.
      expect(runner.faults()).toEqual(first && atLoad !== "" ? [expect.objectContaining({ since: 0, call: null, undecided: true })] : [])
    } finally {
      runner.close()
    }
  })
  it("where Node does not tell a worker's processor time, a block is undecided: it may be the machine", { timeout: 60000 }, async () => {
    const proto = Worker.prototype as unknown as { cpuUsage?: unknown }
    const reading = Object.getOwnPropertyDescriptor(proto, "cpuUsage")
    delete proto.cpuUsage
    const runner = openTsRunner(join(dir, "p.ts"), { timeoutMs: 400, isolation: "per-module" })
    try {
      await runner.run([call("leaves", "blocks")])
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(await runner.run([call("value", 1)])).toMatchObject([{ k: "returned", value: 1 }])
      expect(await runner.run([call("later", 30, "blocks"), { ...call("waits", 100), async: true } as TsCall])).toMatchObject([{ value: 7 }, { value: 8 }])
      expect(runner.faults().map((f) => f.undecided)).toEqual([true, true, true])
    } finally {
      runner.close()
      if (reading !== undefined) Object.defineProperty(proto, "cpuUsage", reading)
    }
  })
  it.each(["per-call", "per-module"] as const)("calls asked one by one of a worker that runs are made once each (%s)", { timeout: 60000 }, async (isolation) => {
    const runner = openTsRunner(join(dir, "p.ts"), { timeoutMs: 5000, isolation })
    try {
      await runner.run([call("count")])
      const outs = (await Promise.all(Array.from({ length: 20 }, () => runner.run([call("count")])))).flat()
      expect(outs.map((o) => (o.k === "returned" ? o.value : o))).toEqual(Array.from({ length: 20 }, (_, i) => (isolation === "per-call" ? 1 : i + 2)))
    } finally {
      runner.close()
    }
  })
  it.each<[string, string, object]>([
    ["ends every worker while it loads", "process.exit(3)", { k: "runner", cause: "died" }],
    ["blocks every worker before its first call", "setImmediate(() => { for (;;) { /* uses the processor */ } })", { k: "timeout", ms: 400 }],
  ])("a program that then %s is not started for ever", { timeout: 20000 }, async (_, action, outcome) => {
    rmSync(join(dir, "mark"), { force: true })
    writeFileSync(join(dir, "once.ts"), `import { existsSync, writeFileSync } from "node:fs"
const mark = ${JSON.stringify(join(dir, "mark"))}
if (existsSync(mark)) ${action}
${PROGRAM.replace("return 7", 'writeFileSync(mark, ""); return 7')}`)
    const runner = openTsRunner(join(dir, "once.ts"), { timeoutMs: 400, isolation: "per-module" })
    try {
      await runner.run([call("leaves", "exits")])
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(await runner.run([call("value", 1)])).toMatchObject([outcome])
      expect(runner.faults()).toHaveLength(1)
    } finally {
      runner.close()
    }
  })
})
