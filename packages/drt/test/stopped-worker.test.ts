import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { runDrt } from "../src/run.ts"
import type { DrtFunction, DrtReport } from "../src/run.ts"
import { openTsRunner } from "../src/tsrunner.ts"
import type { TsCall } from "../src/tsrunner.ts"

// T-P6-604: a worker that is stopped in a call takes with it the timers and requests of earlier calls, and a fault that they would have raised. The
// functions whose they can be then counted as agreeing: a function that throws late passed when an endless one was called after it.
const MODULE = `
export function late(): number { setTimeout(() => { throw new Error("late") }, 90); return 7 }
export function long(): number { setTimeout(() => {}, 5000); return 7 }
export function lateReject(): number { setTimeout(() => { void Promise.reject(new Error("late")) }, 90); return 7 }
export function lateExit(): number { setTimeout(() => process.exit(4), 20); return 7 }
export function soon(): number { setTimeout(() => {}, 0); return 7 }
export function endless(): number { for (;;) { /* no end */ } }
export function exits(): number { return process.exit(3) }
export async function rests(): Promise<number> { await new Promise((resolve) => setTimeout(resolve, 100)); return 7 }
export async function waits(): Promise<number> { await new Promise((resolve) => setTimeout(resolve, 1e6)); return 7 }
export function clean(): number { return 7 }
// The gate calls the functions in the order of their names: these stand before and after endless.
export const able = clean
export const arms = late
export const quiet = clean
export function patches(): number {
  const { get } = Map.prototype
  Map.prototype.get = () => { throw new Error("no") }
  setTimeout(() => { throw new Error("hidden") }, 5)
  setTimeout(() => { Map.prototype.get = get }, 30)
  return 7
}
`
/** Lean's side: 7 for each function, and no end for `endless`. */
const ORACLE = `
import { createInterface } from "node:readline"
createInterface({ input: process.stdin }).on("line", (line) => {
  const { fn } = JSON.parse(line)
  if (fn.endsWith("#endless")) for (;;) {}
  console.log(JSON.stringify(fn.startsWith("v:m.ts#") ? { ok: { int: "7" } } : { error: "unknown function " + fn }))
})
`
const { execPath } = process as unknown as { execPath: string }

let dir: string
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "tsl-stopped-"))
  writeFileSync(join(dir, "m.ts"), MODULE)
  writeFileSync(join(dir, "holds.ts"), `const kept = setInterval(() => {}, 1e6)\nvoid kept\n${MODULE}`)
  writeFileSync(join(dir, "oracle.mjs"), ORACLE)
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const call = (exportName: string): TsCall => ({ exportName, kind: "function", async: exportName === "waits" || exportName === "rests", args: [] })

describe("a shared worker that is stopped in a call", () => {
  const faultsOf = async (names: readonly string[], file = "m.ts") => {
    const runner = openTsRunner(join(dir, file), { timeoutMs: 700, settleMs: 200, isolation: "per-module" })
    try {
      const kinds = (await runner.run(names.map(call))).map((o) => (o.k === "runner" ? o.cause : o.k))
      await runner.settle()
      return [kinds, runner.faults().map(({ message, call: of, since, afterCall, undecided }) => (since === undefined ? [message, of] : { since, afterCall, call: of, undecided }))] as const
    } finally {
      runner.close()
    }
  }
  const lost = (since: number, afterCall: number) => ({ since, afterCall, call: null, undecided: true })

  it.each<readonly [string, readonly string[], readonly string[], readonly unknown[]]>([
    ["no end, a timer of an earlier call", ["clean", "late", "endless", "clean"], ["returned", "returned", "timeout", "returned"], [lost(1, 1)]],
    ["no end, a rejection to come", ["lateReject", "clean", "endless"], ["returned", "returned", "timeout"], [lost(0, 1)]],
    ["its own end", ["late", "exits", "clean"], ["returned", "died", "returned"], [lost(0, 0)]],
    ["an async call, ended by the timer of an earlier one", ["clean", "lateExit", "waits", "clean"], ["returned", "returned", "died", "returned"], [lost(1, 1)]],
    // The timer fired while the async call waited, and nobody can tell that from the call's own: the careful answer stands beside the fault.
    ["an async call without end, made again in a worker that holds nothing", ["soon", "rests", "late", "waits"], ["returned", "returned", "returned", "timeout"], [["late", 2], lost(2, 2)]],
    ["nothing held", ["clean", "endless", "clean", "exits", "clean", "waits"], ["returned", "timeout", "returned", "died", "returned", "timeout"], []],
    ["what an earlier worker held is lost once", ["late", "endless", "clean", "endless"], ["returned", "timeout", "returned", "timeout"], [lost(0, 0)]],
  ])("%s", { timeout: 60_000 }, async (_, names, kinds, faults) => {
    expect(await faultsOf(names)).toEqual([kinds, faults])
  })

  it("what the module holds since it was loaded can be behind the fault of any call of that worker", { timeout: 60_000 }, async () => {
    expect(await faultsOf(["clean", "clean", "endless", "clean", "endless"], "holds.ts")).toEqual([["returned", "returned", "timeout", "returned", "timeout"], [lost(0, 1), lost(3, 3)]])
  })

  it("a runner that is closed without waiting says what was open, and one that waited does not", { timeout: 60_000 }, async () => {
    const closed = async (name: string, settles: boolean) => {
      const runner = openTsRunner(join(dir, "m.ts"), { timeoutMs: 700, settleMs: 200, isolation: "per-module" })
      await runner.run([call("clean"), call(name)])
      if (settles) await runner.settle()
      runner.close()
      return runner.faults().map(({ message, since }) => since ?? message)
    }
    expect([await closed("late", false), await closed("late", true), await closed("clean", false), await closed("long", true)]).toEqual([[1], ["late"], [], []])
  })

  it("a settle, or a fault of no known call, speaks for the calls before it only", { timeout: 60_000 }, async () => {
    const runner = openTsRunner(join(dir, "m.ts"), { timeoutMs: 700, settleMs: 200, isolation: "per-module" })
    await runner.run([call("late")])
    await runner.settle()
    await runner.run([call("late"), call("endless")])
    // The timer ends the worker between two runs.
    await runner.run([call("lateExit")])
    await new Promise((resolve) => setTimeout(resolve, 400))
    await runner.run([call("late"), call("endless")])
    runner.close()
    expect(runner.faults().map(({ message, since }) => since ?? message)).toEqual(["late", 1, expect.stringContaining("killed the worker"), 4])
  })

  it("a worker that is not to be had again does not hide what the first one held", { timeout: 60_000 }, async () => {
    writeFileSync(join(dir, "once.ts"), `import { existsSync, writeFileSync } from "node:fs"\nconst mark = ${JSON.stringify(join(dir, "mark"))}\nif (existsSync(mark)) throw new Error("not again")\nwriteFileSync(mark, "")\n${MODULE}`)
    expect(await faultsOf(["clean", "late", "waits"], "once.ts")).toEqual([["returned", "returned", "load"], [["late", 1], lost(1, 1)]])
  })

  it("a module that changes the methods of Map hides no fault of its own", { timeout: 60_000 }, async () => {
    expect(await faultsOf(["patches", "clean"])).toEqual([["returned", "returned"], [["hidden", 0]]])
  })
})

describe("the report of a run in which a worker was stopped", () => {
  const run = (names: readonly string[]): Promise<DrtReport> =>
    runDrt({
      functions: names.map((name): DrtFunction => ({
        key: `v:m.ts#${name}`, module: "m.ts", name, kind: "function", exported: true, params: [], result: { k: "num" }, throws: null, refused: null,
        modulePath: join(dir, "m.ts"), mutatesParams: [], mutatesCaptures: false, async: false,
      })),
      codec: valueCodec(typeTable([])), oracle: { command: execPath, args: [join(dir, "oracle.mjs")], cwd: dir }, modules: [], seed: 1, casesPerFunction: 1, timeoutMs: 700, profile: "test",
    })
  const said = ({ harness }: DrtReport) => harness.map(({ key, detail }) => `${key}: ${detail}`)

  it("the functions whose late fault can have gone with the worker are not judged, one called later is, and the run does not pass", { timeout: 60_000 }, async () => {
    const report = await run(["able", "arms", "clean", "endless", "quiet"])
    expect([report.verdict, report.divergences]).toEqual(["fail", []])
    const why = "not judged: the worker was stopped while it held a timer or request of an earlier call, and a fault of that would not have been seen, and it may be this function's"
    expect(said(report)).toEqual([`v:m.ts#arms: ${why}`, `v:m.ts#clean: ${why}`])
    expect(report.functions.map(({ key, ok, harness }) => [key, ok, harness])).toEqual([["v:m.ts#able", 1, 0], ["v:m.ts#arms", 0, 1], ["v:m.ts#clean", 0, 1], ["v:m.ts#endless", 0, 0], ["v:m.ts#quiet", 1, 0]])
  })

  it("a run in which nothing was held says nothing of it", { timeout: 60_000 }, async () => {
    const report = await run(["clean", "endless"])
    expect([report.verdict, report.divergences, said(report)]).toEqual(["pass", [], []])
  })
})
