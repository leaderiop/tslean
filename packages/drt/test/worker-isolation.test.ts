import { mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { runDrt } from "../src/run.ts"
import { openTsRunner } from "../src/tsrunner.ts"
import type { TsCall, TsOutcome, TsRunner, TsRunnerOptions } from "../src/tsrunner.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"

// The Node functions of this file that the workspace's small ambient stubs do not declare.
declare module "node:fs" {
  export function utimesSync(path: string, atime: Date, mtime: Date): void
}

/**
 * T-P6-405: what `isolation: "per-call"` keeps, whatever a worker costs to start. A call sees nothing of the call before it, a call that
 * does not end or uses up the memory is stopped and its neighbours are untouched, the program is the text on the disk, and a call
 * is made exactly as often as it was asked for.
 *
 * The rows of the first table also run in one shared worker, where the trace IS seen: a row that could not see it would prove nothing.
 */
const PROGRAM = `
import { appendFileSync, readFileSync } from "node:fs"
import * as host from "node:module"
import os from "node:os"
import v8 from "node:v8"
import { helper } from "./helper.ts"
const g = globalThis as unknown as Record<string, unknown>
let count = 0
const traces: Record<string, readonly [() => void, () => boolean]> = {
  "a global": [() => { g["left"] = 1 }, () => "left" in g],
  "a replaced global": [() => { g["parseInt"] = () => 7 }, () => parseInt("1") === 7],
  "a prototype": [() => { (Object.prototype as unknown as Record<string, unknown>)["left"] = 1 }, () => "left" in {}],
  "a method of a prototype": [() => { Array.prototype.map = function () { return [] } as never }, () => [1].map((x) => x).length === 0],
  "a function of Math": [() => { Math.max = () => 7 }, () => Math.max(1, 2) === 7],
  "a module of Node": [() => { os.platform = () => "left" as never }, () => os.platform() === ("left" as string)],
  "the state of the module": [() => { count += 1 }, () => count > 0],
  "the state of a module it imports": [() => { helper.count += 1 }, () => helper.count > 0],
  "a variable of the environment": [() => { process.env["TSL_LEFT"] = "1" }, () => process.env["TSL_LEFT"] === "1"],
  "a listener of the process": [() => { process.on("beforeExit", () => {}) }, () => process.listenerCount("beforeExit") > 0],
  "a running timer": [() => { setInterval(() => {}, 60000) }, () => process.getActiveResourcesInfo().includes("Timeout")],
  "memory": [() => { g["heap"] = Array.from({ length: 400000 }, (_, i) => ({ i })) }, () => v8.getHeapStatistics().used_heap_size > 20e6],
}
export const names = Object.keys(traces)
export function leave(name: string): number { traces[name]![0](); return 1 }
export function seen(name: string): boolean { return traces[name]![1]() }
export function value(): number { return 7 }
export function hang(): never { for (;;) { /* uses the processor */ } }
export function eat(): number { const all: unknown[] = []; for (;;) all.push(Array.from({ length: 10000 }, (_, i) => ({ i }))) }
export function writes(file: string): never { for (let at = 0; ;) { const now = Date.now(); if (now !== at) { at = now; appendFileSync(file, ".") } } }
export function cacheOf(): string { return host.getCompileCacheDir?.() ?? "" }
/** Says from outside that call \`n\` was made, then ends as \`how\` says. */
export function mark(file: string, n: number, how: string): unknown {
  appendFileSync(file, n + "\\n")
  if (how === "hangs") for (;;) { /* uses the processor */ }
  if (how === "throws") throw new Error("no")
  if (how === "is killed") process.exit(3)
  if (how === "is killed by its timer") { setTimeout(() => process.exit(3), 0); return n }
  if (how === "returns what cannot be copied") return () => 1
  return n
}
/** Ends only when it was called before. */
export function secondTime(): number {
  appendFileSync(process.env["TSL_MARKS"]!, "x")
  if (readFileSync(process.env["TSL_MARKS"]!, "utf8").length === 1) for (;;) { /* uses the processor */ }
  return 7
}
`
const TRACES = ["a global", "a replaced global", "a prototype", "a method of a prototype", "a function of Math", "a module of Node", "the state of the module", "the state of a module it imports", "a variable of the environment", "a listener of the process", "a running timer", "memory"]
const ENDINGS = ["returns", "hangs", "throws", "is killed", "is killed by its timer", "returns what cannot be copied"]
const ISOLATIONS = ["per-call", "per-module"] as const
const node = process as unknown as { readonly execPath: string; readonly env: Record<string, string | undefined> }

let dir = ""
const open: TsRunner[] = []
const runner = (options: Partial<TsRunnerOptions> = {}, file = "program.ts"): TsRunner => {
  const r = openTsRunner(join(dir, file), { timeoutMs: 20000, isolation: "per-call", ...options })
  open.push(r)
  return r
}
const call = (exportName: string, ...args: readonly unknown[]): TsCall => ({ exportName, kind: "function", async: false, args })
const valueOf = (o: TsOutcome | undefined): unknown => (o?.k === "returned" ? o.value : o?.k === "runner" ? `${o.k} ${o.cause}` : o?.k)
const values = async (r: TsRunner, ...calls: readonly TsCall[]): Promise<unknown[]> => (await r.run(calls)).map(valueOf)

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tsl-isolation-"))
  writeFileSync(join(dir, "program.ts"), PROGRAM)
  writeFileSync(join(dir, "helper.ts"), "export const helper = { count: 0 }\n")
})
afterEach(() => {
  for (const r of open.splice(0)) r.close()
  rmSync(dir, { recursive: true, force: true })
})

describe("a call sees nothing of the call before it", () => {
  it("the table names every trace of the program", async () => {
    const [names] = await runner().run([{ exportName: "names", kind: "constant", async: false, args: [] }])
    expect(valueOf(names)).toEqual(TRACES)
  })

  it.each(TRACES)("%s", { timeout: 60000 }, async (name) => {
    const calls = [call("seen", name), call("leave", name), call("seen", name)]
    // The method that is replaced is also one the runner uses: the shared worker need only see it.
    expect((await values(runner({ isolation: "per-module" }), ...calls))[2], "one worker for all calls sees it").not.toBe(false)
    expect(await values(runner(), ...calls), "asked together").toEqual([false, 1, false])
    const r = runner()
    const apart: unknown[] = []
    for (const c of calls) apart.push(...(await values(r, c)))
    expect(apart, "asked one after the other").toEqual([false, 1, false])
  })
})

describe("a call that does not end well is stopped, and the next one runs", () => {
  it("a call that never ends is a timeout, and does nothing afterwards", { timeout: 60000 }, async () => {
    const file = join(dir, "written")
    expect(await values(runner({ timeoutMs: 300 }), call("value"), call("writes", file), call("value"))).toEqual([7, "timeout", 7])
    await new Promise((resolve) => setTimeout(resolve, 200))
    const size = readFileSync(file, "utf8").length
    expect(size).toBeGreaterThan(0)
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(readFileSync(file, "utf8").length).toBe(size)
  })

  it("a call that uses up the memory ends its own worker only", { timeout: 120000 }, () => {
    const script = join(dir, "memory.mts")
    writeFileSync(script, `
      import { openTsRunner } from ${JSON.stringify(join(import.meta.dirname, "../src/tsrunner.ts"))}
      const r = openTsRunner(${JSON.stringify(join(dir, "program.ts"))}, { timeoutMs: 60000, isolation: "per-call" })
      const call = (exportName) => ({ exportName, kind: "function", async: false, args: [] })
      const out = await r.run([call("value"), call("eat"), call("value")])
      r.close()
      console.log(JSON.stringify(out.map((o) => o.k === "runner" ? o.cause : o.k)))
    `)
    const child = runCommand(node.execPath, ["--max-old-space-size=64", script])
    expect(child.stdout.trim(), child.stderr.slice(0, 500)).toBe('["returned","died","returned"]')
  })
})

describe("the program is the text on the disk when the call is made", () => {
  // The same length and the same time: only the content tells them apart.
  const write = (file: string, n: number): void => {
    writeFileSync(join(dir, file), `export const n: number = ${n}\nexport function read(): number { return n }\n`)
    utimesSync(join(dir, file), new Date(1e12), new Date(1e12))
  }

  it("edited between two calls, and put back", async () => {
    write("edited.ts", 1)
    const shared = runner({ isolation: "per-module" }, "edited.ts")
    const r = runner({}, "edited.ts")
    expect(await values(shared, call("read"))).toEqual([1])
    for (const n of [1, 2, 1, 3]) {
      write("edited.ts", n)
      expect(await values(r, call("read"), call("read"))).toEqual([n, n])
    }
    expect(await values(shared, call("read")), "a worker that lives on keeps the first text").toEqual([1])
  })

  it("a module it imports, edited between two calls", async () => {
    write("inner.ts", 1)
    writeFileSync(join(dir, "outer.ts"), 'export { read } from "./inner.ts"\n')
    const r = runner({}, "outer.ts")
    for (const n of [1, 2, 1]) {
      write("inner.ts", n)
      expect(await values(r, call("read"))).toEqual([n])
    }
  })

  it("a text that is no program any more is a load failure, and the next text runs", async () => {
    write("edited.ts", 1)
    const r = runner({}, "edited.ts")
    expect(await values(r, call("read"))).toEqual([1])
    writeFileSync(join(dir, "edited.ts"), "export function read( {\n")
    expect(await values(r, call("read"))).toEqual(["runner load"])
    write("edited.ts", 2)
    expect(await values(r, call("read"))).toEqual([2])
  })
})

describe("a call is made once for each time it is asked", () => {
  const made = (file: string): string[] => readFileSync(file, "utf8").trim().split("\n")
  const expected = Array.from({ length: 200 }, (_, n) => String(n))

  for (const isolation of ISOLATIONS) {
    it.each(ENDINGS)(`200 calls, of which some end so: %s (${isolation})`, { timeout: 180000 }, async (how) => {
      const file = join(dir, "marks")
      const r = runner({ isolation, timeoutMs: 200 })
      const out = await r.run(expected.map((_, n) => call("mark", file, n, n % 40 === 20 ? how : "returns")))
      await r.settle()
      r.close()
      await new Promise((resolve) => setTimeout(resolve, 100))
      expect(made(file)).toEqual(expected)
      expect(out.filter((o, n) => o.k === "returned" && o.value === n).length).toBeGreaterThanOrEqual(195)
    })
  }

  it("calls asked in several batches", { timeout: 60000 }, async () => {
    const file = join(dir, "marks")
    const r = runner()
    await Promise.all([0, 1, 2, 3].map((k) => r.run(expected.slice(k * 50, k * 50 + 50).map((n) => call("mark", file, Number(n), "returns")))))
    expect(made(file)).toEqual(expected)
  })

  it("the gate runs a case that timed out once more, and no third time (EL-COMP-009 §8.5)", { timeout: 60000 }, async () => {
    const file = join(dir, "marks")
    writeFileSync(join(dir, "oracle.mjs"), `
      import { createInterface } from "node:readline"
      for await (const line of createInterface({ input: process.stdin })) console.log(JSON.stringify(JSON.parse(line).fn.endsWith("#secondTime") ? { ok: { int: "7" } } : { error: "unknown function " + JSON.parse(line).fn }))
    `)
    const before = node.env["TSL_MARKS"]
    node.env["TSL_MARKS"] = file
    try {
      const report = await runDrt({
        functions: [{
          key: "v:program.ts#secondTime", module: "program.ts", name: "secondTime", kind: "function", exported: true, params: [], result: { k: "num" }, throws: null, refused: null,
          modulePath: join(dir, "program.ts"), mutatesParams: [], mutatesCaptures: true, async: false,
        }],
        codec: valueCodec(typeTable([])), oracle: { command: node.execPath, args: [join(dir, "oracle.mjs")], cwd: dir }, modules: [], seed: 1, casesPerFunction: 1, timeoutMs: 1000, profile: "test",
      })
      expect(report.verdict).toBe("pass")
      expect(readFileSync(file, "utf8")).toBe("xx")
    } finally {
      if (before === undefined) delete node.env["TSL_MARKS"]
      else node.env["TSL_MARKS"] = before
    }
  })

  // Both passed before: the re-run of a case with a timeout answers, and hid what had cost it the first answer.
  it.each<[string, string, boolean, number]>([
    ["a timer of an earlier call blocks an async case that waits", `const wait = (ms) => new Promise((done) => setTimeout(done, ms))
      export async function f(n) { if (appendFileSync(MARKS, "x") ?? readFileSync(MARKS, "utf8").length === 1) setTimeout(() => { for (;;) {} }, 60); await wait(40); return 7 }`, false, 3],
    ["the re-run of a case leaves a timer that blocks", `export async function f(n) { appendFileSync(MARKS, "x"); if (readFileSync(MARKS, "utf8").length === 1) for (;;) {} setTimeout(() => { for (;;) {} }, 0); return 7 }`, true, 1],
  ])("a block that the re-run does not show fails the gate: %s", { timeout: 60000 }, async (_, source, mutatesCaptures, cases) => {
    const marks = join(dir, "marks")
    writeFileSync(join(dir, "gate.mjs"), `import { appendFileSync, readFileSync } from "node:fs"\nconst MARKS = ${JSON.stringify(marks)}\n${source}`)
    writeFileSync(join(dir, "oracle.mjs"), `
      import { createInterface } from "node:readline"
      for await (const line of createInterface({ input: process.stdin })) console.log(JSON.stringify(JSON.parse(line).fn.endsWith("#f") ? { ok: { int: "7" } } : { error: "unknown function " + JSON.parse(line).fn }))
    `)
    const report = await runDrt({
      functions: [{
        key: "v:gate.mjs#f", module: "gate.mjs", name: "f", kind: "function", exported: true, params: [{ k: "num" }], result: { k: "num" }, throws: null, refused: null,
        modulePath: join(dir, "gate.mjs"), mutatesParams: [], mutatesCaptures, async: true,
      }],
      codec: valueCodec(typeTable([])), oracle: { command: node.execPath, args: [join(dir, "oracle.mjs")], cwd: dir }, modules: [], seed: 1, casesPerFunction: cases, timeoutMs: 1000, profile: "test",
    })
    expect(report.verdict).toBe("fail")
    expect(report.divergences.map((d) => d.kind)).toEqual(["fault"])
    expect(report.divergences[0]!.detail).toContain("blocked the worker for more than")
  })
})
