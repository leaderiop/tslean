import { spawn } from "node:child_process"
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { Worker } from "node:worker_threads"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { runDrt } from "../src/run.ts"
import type { DrtFunction, DrtOptions } from "../src/run.ts"
import { openTsRunner } from "../src/tsrunner.ts"
import type { TsCall, TsRunner } from "../src/tsrunner.ts"

/* T-P6-292: a thread that V8 does not stop. Whether a loop over `JSON.parse` is one depends on the moment, so the rows in this process take
 * the stop away instead: `terminate` does nothing until the row lets it. The rows at the end start a process that also has the real loop. */

const RUNNER = resolve(import.meta.dirname, "../src/tsrunner.ts")
const LEFT = resolve(import.meta.dirname, "../src/left-threads.ts")
let dir: string
let count = 0
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), "tsl-left-")) })
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const terminate = Worker.prototype.terminate
let kept: Worker[] = []
/** From here on no worker stops. */
const keep = (): void => {
  Worker.prototype.terminate = function (this: Worker): Promise<number> {
    kept.push(this)
    return new Promise(() => {})
  }
}
const letGo = async (): Promise<void> => {
  Worker.prototype.terminate = terminate
  await Promise.all(kept.splice(0).map((w) => w.terminate()))
}
const open: TsRunner[] = []
afterEach(async () => {
  for (const r of open.splice(0)) r.close()
  await letGo()
})

const PATIENCE = 4000
/** The call that does not end was given up. On a busy machine that may be because it was not seen to use its budget; what comes after is the same. */
const GIVEN_UP: unknown = expect.toSatisfy((o: { readonly k: string; readonly cause?: string }) => o.k === "timeout" || o.cause === "starved")

const SOURCE = `export function loops(): number { for (;;) { /* for ever */ } }
export function one(): number { return 1 }
export function maybe(s: string): number { if (s.length > 0) for (;;) { /* for ever */ } return 7 }
`
const module = (source = SOURCE): string => {
  const file = join(dir, `m${count++}.ts`)
  writeFileSync(file, source)
  return file
}
const runner = (file: string, over: Partial<Parameters<typeof openTsRunner>[1]> = {}): TsRunner => {
  const r = openTsRunner(file, { timeoutMs: 200, patienceMs: PATIENCE, isolation: "per-module", ...over })
  open.push(r)
  return r
}
const call = (exportName: string): TsCall => ({ exportName, kind: "function", async: false, args: [] })
const notRun = (what: string): unknown => ({ k: "runner", cause: "unstoppable", message: `not run: ${what} goes on in a thread that did not end within ${PATIENCE} ms after it was stopped, and nothing more of the module is started beside it` })
const returned = (...argsAfter: readonly unknown[]): unknown => ({ k: "returned", value: 1, argsAfter, erased: [] })

describe("a worker that does not stop", () => {
  it.each(["per-call", "per-module"] as const)("is the last one of its module, and each call after it says so: %s", async (isolation) => {
    keep()
    const file = module()
    const r = runner(file, { isolation })
    expect(await r.run([call("loops"), call("one"), call("one")])).toEqual([GIVEN_UP, notRun("the call of loops"), notRun("the call of loops")])
    // for good, in this runner and in the next one, and without another wait
    const since = performance.now()
    expect(await r.run([call("one")])).toEqual([notRun("the call of loops")])
    expect(await runner(file).run([call("one")])).toEqual([notRun("the call of loops")])
    expect(performance.now() - since).toBeLessThan(PATIENCE - 1000)
    expect(kept.length).toBe(1)
    // another module is not concerned
    expect(await runner(module()).run([call("one")])).toEqual([returned()])
  })

  it("is waited for: when it ends in time the next call runs, and when it ends late the module runs again", async () => {
    keep()
    const r = runner(module(), { patienceMs: 20_000 })
    const [first, second] = [r.run([call("loops")]), r.run([call("one")])]
    expect(await first).toEqual([GIVEN_UP])
    let early = false
    void second.then(() => { early = true })
    await new Promise((done) => setTimeout(done, 300))
    expect(early).toBe(false)
    await letGo()
    expect(await second).toEqual([returned()])

    keep()
    const late = runner(module())
    expect(await late.run([call("loops"), call("one")])).toEqual([GIVEN_UP, notRun("the call of loops")])
    await letGo()
    expect(await late.run([call("one")])).toEqual([returned()])
  })

  it("may be at the import or at a timer of the module", async () => {
    keep()
    const file = module("for (;;) { /* for ever */ }\nexport function one(): number { return 1 }\n")
    const r = runner(file, { loadTimeoutMs: 400 })
    expect(await r.run([call("one")])).toEqual([{ k: "runner", cause: "load-timeout", message: "module did not load within 400 ms" }])
    expect(await r.run([call("one")])).toEqual([notRun("the import of the module")])
    const timer = runner(module("export function arms(): number { setTimeout(() => { for (;;) { /* for ever */ } }, 0); return 1 }\nexport function one(): number { return 1 }\n"), { isolation: "per-call" })
    expect(await timer.run([call("arms"), call("one")])).toEqual([returned(), notRun("a timer or request of the module")])
  })

  it("does not hold up a runner that is closed while it waits, and leaves the outcome to `close`", async () => {
    keep()
    const mark = join(dir, `mark-${count++}`)
    const r = runner(module(`import { appendFileSync } from "node:fs"\nappendFileSync(${JSON.stringify(mark)}, "started ")\n${SOURCE}`), { patienceMs: 60_000 })
    const [first, second] = [r.run([call("loops")]), r.run([call("one")])]
    await first
    r.close()
    expect(await second).toEqual([{ k: "runner", cause: "died", message: "the runner was closed" }])
    // and starts no worker any more when the old one ends
    await letGo()
    await new Promise((done) => setTimeout(done, 1500))
    expect(readFileSync(mark, "utf8")).toBe("started ")
  })

  it("a runner closed in the middle of a call leaves its worker behind for the next runner", async () => {
    keep()
    const file = module()
    const r = runner(file)
    const cut = r.run([call("one"), call("loops")])
    await vi.waitFor(async () => { await r.run([]); expect(await Promise.race([cut, new Promise((d) => setTimeout(() => d("waits"), 50))])).toBe("waits") })
    r.close()
    await cut
    expect(await runner(file).run([call("one")])).toEqual([notRun("a call of the module")])
  })
})

describe("a worker without a call", () => {
  // The loop begins when nobody waits for the module any more: after the last reply and its settle.
  const LATE = "export function arms(ms: number): number { setTimeout(() => { for (;;) { /* for ever */ } }, ms); return 1 }\nexport function one(): number { return 1 }\n"
  it("that a timer of the module has put to work is remembered when its runner is closed", async () => {
    keep()
    const file = module(LATE)
    const r = runner(file, { timeoutMs: 5000, settleMs: 50 })
    expect(await r.run([{ ...call("arms"), args: [600] }])).toEqual([returned(600)])
    await r.settle()
    await new Promise((done) => setTimeout(done, 1500))
    r.close()
    expect(await runner(file).run([call("one")])).toEqual([notRun("a timer or request of the module")])
  })

  it("that never waits after its last reply is remembered when the next call gets a worker of its own", async () => {
    keep()
    const r = runner(module(`export function spins(): number { const f = (): void => { setImmediate(f) }; f(); return 1 }\nexport function one(): number { return 1 }\n`), { isolation: "per-call", timeoutMs: 5000, settleMs: 50 })
    expect(await r.run([call("spins"), call("one")])).toEqual([returned(), notRun("a timer or request of the module")])
  })

  it("that waits is told to stop and not remembered: the next one starts at once", async () => {
    keep()
    const file = module()
    const r = runner(file, { isolation: "per-call" })
    expect(await r.run([call("one"), call("one")])).toEqual([returned(), returned()])
    const shared = runner(file)
    await shared.run([call("one")])
    shared.close()
    expect(await runner(file).run([call("one")])).toEqual([returned()])
  })
})

const fn = (home: string, file: string, name: string): DrtFunction => ({
  key: `v:${file}#${name}`, module: file, name, kind: "function", exported: true, params: [{ k: "str" }], result: { k: "num" }, throws: null, refused: null,
  modulePath: join(home, file), mutatesParams: [], mutatesCaptures: false, async: false,
})

it("the gate names each function that was not run any more, counts none as agreed, and the counts add up to the cases", async () => {
  keep()
  const home = mkdtempSync(join(dir, "gate-"))
  const source = "export function first(s: string): number { return 7 }\nexport function hangs(s: string): number { for (;;) { /* for ever */ } }\nexport function later(s: string): number { return 7 }\n"
  writeFileSync(join(home, "a.ts"), source)
  writeFileSync(join(home, "b.ts"), "export function other(s: string): number { return 7 }\n")
  const oracle = join(home, "oracle")
  writeFileSync(oracle, `while IFS= read -r line; do
  case "$line" in
    *tsl-drt-sync*) f="\${line#*\\"fn\\":\\"}"; echo "{\\"error\\":\\"unknown function \${f%%\\"*}\\"}" ;;
    *) echo '{"ok":{"int":"7"}}' ;;
  esac
done
`)
  const functions = [fn(home, "a.ts", "first"), fn(home, "a.ts", "hangs"), fn(home, "a.ts", "later"), fn(home, "b.ts", "other")]
  const options: DrtOptions = { functions, codec: valueCodec(typeTable([])), oracle: { command: "bash", args: [oracle], cwd: home }, modules: [], seed: 1, casesPerFunction: 5, timeoutMs: 200, patienceMs: 1000, profile: "test", maxShrinks: 3 }
  const report = await runDrt(options)
  expect(report.functions.map((f) => [f.key, f.cases, f.ok, f.harness])).toEqual([["v:a.ts#first", 5, 5, 0], ["v:a.ts#hangs", 5, 0, 5], ["v:a.ts#later", 5, 0, 5], ["v:b.ts#other", 5, 5, 0]])
  const t = report.totals
  expect([report.verdict, t.cases, t.agree, t.harness, t.agree + t.outOfModel + t.divergences + t.harness]).toEqual(["fail", 20, 10, 10, 20])
  for (const key of ["v:a.ts#hangs", "v:a.ts#later"]) {
    const records = report.harness.filter((h) => h.key === key)
    expect(records.length).toBe(5)
    expect(records.every((h) => /not run: the call of hangs goes on in a thread that did not end/.test(h.detail))).toBe(true)
  }
})

/** Runs a process that has such a thread when it exits: the real loop, and a runner whose stop does nothing, so that the thread is there for certain.
 * `stops`: a loop that V8 stops, and the real stop. */
const ends = (program: string, node: readonly string[] = [], { stops = false, env = {} }: { readonly stops?: boolean; readonly env?: Readonly<Record<string, string>> } = {}): Promise<{ readonly code: number | null; readonly signal: string | null; readonly out: string; readonly err: string }> => {
  const file = join(dir, `p${count++}.mts`)
  const hang = module(stops ? "export function json(): number { for (;;) { /* for ever */ } }\n" : "export function json(): number { const s = JSON.stringify(Array.from({ length: 1e6 }, (_, i) => ({ i }))); for (;;) JSON.parse(s) }\n")
  writeFileSync(file, `import { writeFileSync } from "node:fs"
import { Worker } from "node:worker_threads"
${stops ? "" : "Worker.prototype.terminate = () => new Promise(() => {})"}
const { openTsRunner } = await import(${JSON.stringify(RUNNER)})
const r = openTsRunner(${JSON.stringify(hang)}, { timeoutMs: ${stops ? 200 : 5000}, patienceMs: ${stops ? 60_000 : 1000}, isolation: "per-call" })
await r.run([{ exportName: "json", kind: "function", async: false, args: [] }])
r.close()
${program}
`)
  return new Promise((done) => {
    const child = (spawn as unknown as (command: string, args: readonly string[], options: object) => { stdout: NodeStream; stderr: NodeStream; on(event: "close", f: (code: number | null, signal: string | null) => void): void; kill(signal: string): void })(process.execPath, ["--experimental-strip-types", ...node, file], { cwd: dir, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] })
    // A process that does not end is ended here, and the row is red by its signal.
    const limit = setTimeout(() => child.kill("SIGKILL"), 90_000)
    let [out, err] = ["", ""]
    child.stdout.on("data", (c) => { out += String(c) })
    child.stderr.on("data", (c) => { err += String(c) })
    child.on("close", (code, signal) => {
      clearTimeout(limit)
      done({ code, signal, out, err })
    })
  })
}
interface NodeStream { on(event: "data", listener: (chunk: unknown) => void): void }

const BIG = `await new Promise((d) => process.stdout.write("x".repeat(3e6) + "end\\n", () => d(null)))`

describe("the process ends", { timeout: 120_000 }, () => {
  it.concurrent.each([
    ["by process.exit", `${BIG}\nprocess.exit(3)`, 3],
    ["when it has nothing more to do", `${BIG}\nprocess.exitCode = 4`, 4],
    ["with success, when that is its answer", BIG, 0],
  ])("%s: its exit code, its whole output, no word of ours or of Node, and every exit listener has run", async (_, program, code) => {
    const mark = join(dir, `mark-${count++}`)
    const { out, err, ...end } = await ends(`process.on("exit", (c) => writeFileSync(${JSON.stringify(mark)}, String(c)))\n${program}`)
    expect([end, out.length, out.slice(-4), err]).toEqual([{ code, signal: null }, 3e6 + 4, "end\n", ""])
    expect(readFileSync(mark, "utf8")).toBe(String(code))
  })

  it.concurrent("by itself when the thread did end, also right after a runner whose worker waited is closed: nothing is left, so nothing is done", async () => {
    const old = join(dir, "oldest.cjs")
    writeFileSync(old, "delete process.execve\n")
    const { out, err, ...end } = await ends(`await new Promise((d) => setTimeout(d, 3000))
const healthy = openTsRunner(${JSON.stringify(module())}, { timeoutMs: 5000, isolation: "per-module" })
await healthy.run([{ exportName: "one", kind: "function", async: false, args: [] }])
healthy.close()
process.exit(3)`, ["--require", old], { stops: true })
    expect([end, out, err]).toEqual([{ code: 3, signal: null }, "", ""])
  })

  it.concurrent("without the NODE_OPTIONS of the user: what they load is not loaded a second time", async () => {
    const [mark, loaded] = [join(dir, `mark-${count++}`), join(dir, "loaded.cjs")]
    writeFileSync(loaded, `if (require("node:worker_threads").isMainThread) require("node:fs").appendFileSync(${JSON.stringify(mark)}, "loaded ")\n`)
    const { err, ...end } = await ends("process.exit(3)", [], { env: { NODE_OPTIONS: `--require ${loaded}` } })
    expect([end.code, err, readFileSync(mark, "utf8")]).toEqual([3, "", "loaded "])
  })

  it.concurrent.each([
    ["process.exit(6)", 6, ""],
    ["process.exitCode = 7; process.exit()", 7, ""],
    ['throw new Error("late")', 3, "Error: late"],
  ])("as in Node when a later exit listener does `%s`: with that exit code, and without the listeners after it", async (does, code, said) => {
    const { out, err, ...end } = await ends(`process.on("exit", () => { ${does} })\nprocess.on("exit", () => { process.stdout.write("another") })\nprocess.exit(3)`)
    expect([end, out, err.split("\n")[0]]).toEqual([{ code, signal: null }, "", said])
  })

  it.concurrent.each([
    ["nobody caught an error: with 1, and the error is said", `process.on("exit", () => { process.stdout.write("later") })\nthrow new Error("not caught")`, 1, "later", "Error: not caught"],
    ["one caught it: that error is not said", `process.on("uncaughtException", () => process.exit(6))\nprocess.on("exit", () => { process.stdout.write("later") })\nthrow new Error("caught")`, 6, "later", ""],
    ["an exit listener that was there first calls process.exit", `process.prependListener("exit", () => process.exit(8))\nprocess.exit(3)`, 8, "", ""],
    ["nobody caught an error, and an exit listener throws another: the first is said, and the listeners after the second have no turn", `process.on("exit", () => { process.stdout.write("later"); throw new Error("second") })\nprocess.on("exit", () => { process.stdout.write("another") })\nthrow new Error("first")`, 1, "later", "Error: first"],
    ["an exit listener takes back the exit code with process.exit(undefined)", `process.on("exit", () => process.exit(undefined))\nprocess.exit(3)`, 0, "", ""],
    ["an exit listener comes when nothing is left to do", `process.on("beforeExit", () => { process.on("exit", () => { process.stdout.write("later") }) })`, 0, "later", ""],
  ])("as in Node when %s (T-P6-559)", async (_, program, code, says, error) => {
    const { out, err, ...end } = await ends(program)
    expect([end, out, err.match(/^Error: .*$/gm)?.join() ?? ""]).toEqual([{ code, signal: null }, says, error])
  })

  it.concurrent("leaves its exit code in the file that was named, after every exit listener, and only when it cannot end with it", async () => {
    const old = join(dir, "older.cjs")
    writeFileSync(old, "delete process.execve\n")
    const files = ["with", "without", "gone/none"].map((n) => join(dir, `exit-${n}`))
    const program = (file: string): string => `const { leaveExitCodeIn } = await import(${JSON.stringify(LEFT)})
const { existsSync } = await import("node:fs")
leaveExitCodeIn(${JSON.stringify(file)})
process.on("exit", () => { process.stdout.write(String(existsSync(${JSON.stringify(file)}))); process.exitCode = 5 })
process.exit(3)`
    const runs = await Promise.all([ends(program(files[0]!)), ends(program(files[1]!), ["--require", old]), ends(program(files[2]!), ["--require", old])])
    expect(runs.map((r) => [r.code, r.signal, r.out])).toEqual([[5, null, "false"], [null, "SIGKILL", "false"], [null, "SIGKILL", "false"]])
    expect(readdirSync(dir).filter((n) => n.startsWith("exit-"))).toEqual(["exit-without"])
    expect(readFileSync(files[1]!, "utf8")).toBe("5\n")
  })

  /** Another thread of the process, at work for 20 s: its time is not that of a stopped one (T-P6-540). */
  const BESIDE = `const other = new Worker("for (const end = Date.now() + 20000; Date.now() < end;) { /* works */ }", { eval: true })
await new Promise((d) => other.on("online", d))
other.unref()`

  it.concurrent.each([["", ""], [", beside a thread that works", BESIDE]])("as if nothing had been, where Node has no process.execve, when a healthy worker was taken for a busy one and the machine is slow to end it%s", async (_, beside) => {
    const old = join(dir, `slow${count++}.cjs`)
    writeFileSync(old, "delete process.execve\n")
    const { out, err, ...end } = await ends(`const { leftEnded, stopBusy } = await import(${JSON.stringify(LEFT)})
await leftEnded()
${beside}
const stop = Worker.prototype.terminate
Worker.prototype.terminate = function () { return new Promise((d) => setTimeout(() => d(stop.call(this)), 2500)) }
const healthy = new Worker("setInterval(() => {}, 1000)", { eval: true })
await new Promise((d) => healthy.on("online", d))
stopBusy("healthy", healthy, "a timer or request of the module")
await leftEnded()
process.exit(0)`, ["--require", old], { stops: true })
    expect([end, out, err]).toEqual([{ code: 0, signal: null }, "", ""])
  })

  it.concurrent.each([["", ""], [", beside another one that works", BESIDE]])("after a short wait only, when a command waits for a thread that does go on%s", async (_, beside) => {
    const { out, err, ...end } = await ends(`const { leftEnded } = await import(${JSON.stringify(LEFT)})
${beside}
const [since, used] = [performance.now(), process.cpuUsage()]
await leftEnded()
const { user, system } = process.cpuUsage(used)
process.stdout.write(String([user + system >= 1e6, performance.now() - since < 30000]))
process.exit(3)`)
    expect([end, out, err]).toEqual([{ code: 3, signal: null }, "true,true", ""])
  })

  it.concurrent("without process.execve: by SIGKILL, never a success, with its whole output and a line that says why", async () => {
    const old = join(dir, "old.cjs")
    writeFileSync(old, "delete process.execve\n")
    const { out, err, ...end } = await ends(`${BIG}\nprocess.exit(0)`, ["--require", old])
    expect([end, out.length, err]).toEqual([{ code: null, signal: "SIGKILL" }, 3e6 + 4, "This process ends itself with SIGKILL: the call of json goes on in a thread that Node cannot stop. Its exit code would have been 0.\n"])
  })
})
