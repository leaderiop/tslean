import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { originFlags } from "../src/tsrunner.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"

// T-P6-604: Node 22 without its start-up snapshot, as Fedora builds it, reports each uncaught throw of a worker twice. `--no-node-snapshot` makes
// any build of it do so. Node 26 reports it once either way.

const { execPath, version, env: ENV } = process as unknown as { execPath: string; version: string; env: Record<string, string> }
const ON_22 = version.startsWith("v22.")
const PROGRAM = `
const same = new Error("same")
const text = () => new Error("text")
export const timer = () => { setTimeout(() => { throw text() }, 5) }
export const tick = () => { process.nextTick(() => { throw text() }) }
export const micro = () => { queueMicrotask(() => { throw text() }) }
export const primitive = () => { setTimeout(() => { throw NaN }, 5) }
export const sameObject = () => { for (let i = 0; i < 2; i++) setTimeout(() => { throw same }, 5) }
export const sameObjectTicks = () => { for (let i = 0; i < 3; i++) process.nextTick(() => { throw same }) }
export const sameText = () => { for (let i = 0; i < 2; i++) setTimeout(() => { throw text() }, 5) }
export const alternating = () => { for (const e of [same, text(), same]) setTimeout(() => { throw e }, 5) }
export const forty = () => { for (let i = 0; i < 40; i++) setTimeout(() => { throw new Error("n" + i) }, 5) }
export const rejection = () => { for (let i = 0; i < 2; i++) void Promise.reject(same) }
export const removes = () => { process.removeAllListeners("uncaughtException"); setTimeout(() => { throw text() }, 5) }
`
const ONCE = { timer: ["text"], tick: ["text"], micro: ["text"], primitive: ["NaN"], sameObject: ["same", "same"], sameObjectTicks: ["same", "same", "same"], sameText: ["text", "text"], alternating: ["same", "text", "same"], forty: Array.from({ length: 40 }, (_, i) => `n${i}`), rejection: ["same", "same"], removes: ["text"] }

let dir: string
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "tsl-one-throw-"))
  writeFileSync(join(dir, "m.mjs"), PROGRAM)
  writeFileSync(join(dir, "load.mjs"), 'process.nextTick(() => { throw new Error("load") })\nawait new Promise((r) => setTimeout(r, 20))\nexport const f = () => 1\n')
  writeFileSync(join(dir, "raw.mjs"), `import { Worker } from "node:worker_threads"
const w = new Worker('let n = 0; process.on("uncaughtException", () => { n++ }); setTimeout(() => { throw 1 }, 1); setTimeout(() => require("node:worker_threads").parentPort.postMessage(n), 40)', { eval: true })
w.on("message", (n) => console.log(n))`)
  writeFileSync(join(dir, "caller.mjs"), `
import { openTsRunner } from ${JSON.stringify(new URL("../src/tsrunner.ts", import.meta.url).href)}
const out = {}
for (const isolation of ["per-call", "per-module"]) for (const [file, name] of [...${JSON.stringify(Object.keys(ONCE))}.map((name) => ["m.mjs", name]), ["load.mjs", "f"]]) {
  const runner = openTsRunner(${JSON.stringify(dir)} + "/" + file, { timeoutMs: 20_000, settleMs: 300, isolation })
  await runner.run([{ exportName: name, kind: "function", async: false, args: [] }])
  await runner.settle()
  ;(out[isolation] ??= {})[name] = runner.faults().map((f) => process.env.ORIGIN ? f.call : f.message)
  await runner.close()
}
console.log(JSON.stringify(out))`)
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const run = (file: string, options: readonly string[], env: Record<string, string> = {}): unknown => {
  const { code, stdout, stderr } = runCommand(execPath, [...options, "--experimental-strip-types", "--no-warnings", join(dir, file)], { limitMs: 60_000, env: { ...ENV, ...env } })
  expect(code, stderr).toBe(0)
  return JSON.parse(stdout)
}

describe.each<readonly [string, readonly string[]]>([["with", []], ["without", ["--no-node-snapshot"]]])("on a Node %s its start-up snapshot", { timeout: 70_000 }, (_, options) => {
  it("one throw that belongs to no call is one fault, and two are two, also with the same object or the same text", () => {
    const once = { ...ONCE, f: ["load"] }
    expect(run("caller.mjs", options)).toEqual({ "per-call": once, "per-module": once })
  })
})

it.runIf(ON_22)("that option makes Node 22 report a throw twice: without this the rows above say nothing", () => {
  expect(run("raw.mjs", ["--no-node-snapshot"])).toBe(2)
})

// A worker of Node 22 needs an option to know it, and cannot have that one where this process has one that no worker takes.
it.each<readonly [string, readonly string[], number | null]>([["is known", [], 0], ["is no call's where a worker cannot be asked", ["--max-old-space-size=4000"], ON_22 ? null : 0]])("the call of a fault %s, and the fault is there", { timeout: 70_000 }, (_, options, call) => {
  const calls = { ...Object.fromEntries(Object.entries(ONCE).map(([name, faults]) => [name, faults.map(() => call)])), f: [null] }
  expect(run("caller.mjs", options, { ORIGIN: "1" })).toEqual({ "per-call": calls, "per-module": calls })
})

it("only a Node that has the option and not its effect is given it", () => {
  expect([new Set<string>(), new Set(["--experimental-async-context-frame"])].map((known) => originFlags(known).length)).toEqual([0, 1])
})
