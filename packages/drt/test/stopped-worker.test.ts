import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { runDrt } from "../src/run.ts"
import type { DrtFunction } from "../src/run.ts"
import type { DrtReport } from "../src/report.ts"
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
const sends = (then: () => void) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); then() }; port2.postMessage(1) }
export function carries(): number { sends(() => { setTimeout(() => { throw new Error("late") }, 50).unref() }); return 7 }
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

const call = (exportName: string): TsCall => ({ exportName, kind: "function", async: ["waits", "rests", "pokes"].includes(exportName), args: [] })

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

// T-P6-616: Node lists only a part of what a call can leave behind. Each form throws its own name, late.
const FORMS = `
import * as crypto from "node:crypto"
import * as dns from "node:dns"
import * as fs from "node:fs"
import { scheduler, setImmediate as rest, setInterval as every, setTimeout as sleep } from "node:timers/promises"
import * as zlib from "node:zlib"
const boom = (name) => () => { throw new Error(name) }
const here = import.meta.filename
export const clean = () => 7
export const endless = () => { for (;;) { /* no end */ } }
export const immediate = () => { setImmediate(boom("immediate")); return 7 }
export const interval = () => { const t = setInterval(() => { clearInterval(t); throw new Error("interval") }, 20); return 7 }
export const channel = () => { const { port1, port2 } = new MessageChannel(); port1.onmessage = boom("channel"); port2.postMessage(1); return 7 }
export const channelLate = () => { const { port1, port2 } = new MessageChannel(); port1.onmessage = boom("channelLate"); setTimeout(() => port2.postMessage(1), 20); return 7 }
export const broadcast = () => { const [a, b] = [new BroadcastChannel("x"), new BroadcastChannel("x")]; b.onmessage = boom("broadcast"); a.postMessage(1); return 7 }
export const derives = () => { crypto.pbkdf2("a", "b", 200000, 32, "sha512", boom("derives")); return 7 }
export const subtle = () => { void crypto.subtle.digest("SHA-256", new Uint8Array(30_000_000)).then(boom("subtle")); return 7 }
export const zips = () => { zlib.gzip(new Uint8Array(30_000_000), boom("zips")); return 7 }
export const reads = () => { fs.readFile(here, boom("reads")); return 7 }
export const readsAsPromise = () => { void fs.promises.readFile(here).then(boom("readsAsPromise")); return 7 }
// A number for the C library and no address for Node: the same request, without the sockets that sort the addresses of a name (T-P6-747: they take the key of this file).
export const lookup = () => { dns.lookup("127.1", boom("lookup")); return 7 }
export const sleeps = () => { void sleep(20).then(boom("sleeps")); return 7 }
export const aborts = () => { AbortSignal.timeout(20).onabort = boom("aborts"); return 7 }
export const letGo = () => { setTimeout(boom("letGo"), 20).unref(); return 7 }
export const letGoTwice = () => { const t = setTimeout(boom("letGoTwice"), 20); t.unref(); t.ref(); t.unref(); return 7 }
export const sleepsLoose = () => { void sleep(20, 1, { ref: false }).then(boom("sleepsLoose")); return 7 }
export const restsLoose = () => { void rest(1, { ref: false }).then(boom("restsLoose")); return 7 }
export const everyLoose = () => { void every(20, 1, { ref: false }).next().then(boom("everyLoose")); return 7 }
export const schedules = () => { void scheduler.wait(20, { ref: false }).then(boom("schedules")); return 7 }
export const again = () => { let n = 0; const t = setTimeout(() => { if (n++ === 1) throw new Error("again") }, 10); t.unref(); setTimeout(() => t.refresh(), 40); return 7 }
export const many = () => { for (let i = 0; i < 100000; i++) setTimeout(() => {}, 50).unref(); return 7 }
export const waitsAsync = () => { Atomics.waitAsync(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20).value.then(boom("waitsAsync")); return 7 }
export const compiles = () => { void WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])).then(boom("compiles")); return 7 }
export const imports = () => { void import("node:os").then(boom("imports")); return 7 }
// None of these has anything to throw later.
// Its message starts a timer that holds nothing (T-P6-777); "once" more, and that timer is due at once and starts a request that Node does not list.
const sends = (then) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); then() }; port2.postMessage(1) }
export const passesOn = () => { sends(() => { setTimeout(boom("passesOn"), 50).unref() }); return 7 }
export const passesOnTwice = () => { sends(() => { setTimeout(() => crypto.pbkdf2("a", "b", 200000, 32, "sha512", boom("passesOnTwice")), 1).unref(); const from = performance.now(); while (performance.now() < from + 3); }); return 7 }
// These are open for good: no clock and no other thread ends them.
export const keepsTimer = () => { setTimeout(boom("keepsTimer"), 2 ** 30).unref(); return 7 }
export const keepsSignal = () => { AbortSignal.timeout(2 ** 30).onabort = boom("keepsSignal"); return 7 }
export const keepsWait = () => { Atomics.waitAsync(new Int32Array(new SharedArrayBuffer(4)), 0, 0).value.then(boom("keepsWait")); return 7 }
export const clears = () => { clearTimeout(setTimeout(boom("clears"), 5).unref()); return 7 }
export const equal = () => { Atomics.waitAsync(new Int32Array(new SharedArrayBuffer(4)), 0, 1, 20); return 7 }
export const listens = () => { process.on("beforeExit", boom("listens")); return 7 }
export const forgets = () => { process.removeAllListeners(); return 7 }
export const leaves = () => { crypto.pbkdf2("a", "b", 200000, 32, "sha512", () => process.exit(4)); return 7 }
export const blocks = () => { setTimeout(() => { for (;;) { /* no end */ } }, 50).unref(); return 7 }
export const rests = async () => { await new Promise((resolve) => setTimeout(resolve, 200)); return 7 }
export const waitsAsyncInPeace = () => { Atomics.waitAsync(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20); return 7 }
let kept
export const blocksWhenPoked = () => { const c = new MessageChannel(); c.port1.onmessage = () => { for (;;) { /* no end */ } }; kept = c.port2; return 7 }
export const pokes = async () => { kept?.postMessage(1); await new Promise((resolve) => setTimeout(resolve, 200)); return 7 }
export const leavesByMessage = () => { const c = new MessageChannel(); c.port1.onmessage = () => process.exit(4); c.port2.postMessage(1); return 7 }
export const holdsOpen = () => { new MessageChannel().port1.onmessage = () => {}; return 7 }
`
/** "arms" throws two messages after "burns" has sent the first, and "burns" uses more processor time than its budget. */
const UNREAD = `
import { AsyncResource } from "node:async_hooks"
let port
const hop = (n) => { const c = new MessageChannel(); c.port1.onmessage = AsyncResource.bind(() => { c.port1.unref(); if (n === 1) throw new Error("arms"); hop(n - 1).postMessage(1) }); return c.port2 }
const used = () => { const { user, system } = process.threadCpuUsage(); return user + system }
export const clean = () => 7
export const arms = () => { port = hop(2); return 7 }
export const armsMore = () => { port = hop(3); return 7 }
export const burns = () => { port.postMessage(1); const from = used(); while (used() - from < 900_000); return 7 }
`
const TOLD = `
import { existsSync } from "node:fs"
import { join } from "node:path"
const now = join(import.meta.dirname, "now")
export const clean = () => 7
export const throwsWhenTold = async () => { await new Promise(() => { const t = setInterval(() => { if (existsSync(now)) { clearInterval(t); throw new Error("told") } }, 2) }) }
`
const LATE = ["immediate", "interval", "channel", "channelLate", "broadcast", "derives", "subtle", "zips", "reads", "readsAsPromise", "lookup", "sleeps", "aborts", "letGo", "letGoTwice", "sleepsLoose", "restsLoose", "everyLoose", "schedules", "again", "waitsAsync", "compiles", "imports", "passesOn", "passesOnTwice"]

describe("what a call leaves behind and Node does not list", () => {
  beforeAll(() => writeFileSync(join(dir, "forms.mjs"), FORMS))
  const played = async (names: readonly string[], settles: boolean) => {
    const runner = openTsRunner(join(dir, "forms.mjs"), { timeoutMs: 700, settleMs: 2000, isolation: "per-module" })
    try {
      const kinds = (await runner.run(names.map(call))).map((o) => (o.k === "runner" ? o.cause : o.k))
      if (settles) await runner.settle()
      return { kinds, faults: runner.faults().map(({ message, call: of, since }) => (since === undefined ? `${message} of ${of}` : `lost since ${since}`)), pending: runner.pendingAtBound() }
    } finally {
      runner.close()
    }
  }

  it.each(LATE)("%s: its throw is seen, and belongs to its call", { timeout: 60_000 }, async (name) => {
    expect((await played(["clean", name, "clean"], true)).faults).toEqual([`${name} of 1`])
  })

  // Which of the two it is depends on how fast the machine is. It is never nothing.
  it.each(LATE)("%s, with a call without end behind it: a fault, or not judged", { timeout: 60_000 }, async (name) => {
    const { kinds, faults } = await played(["clean", name, "endless"], false)
    expect(kinds).toEqual(["returned", "returned", "timeout"])
    expect([[`${name} of 1`], ["lost since 1"], [`${name} of 1`, "lost since 1"]]).toContainEqual(faults)
  })

  it.each(["holdsOpen", "keepsTimer", "keepsSignal", "keepsWait"])("%s stays open for the calls after it", { timeout: 60_000 }, async (name) => {
    expect((await played(["clean", name, "clean", "clean", "endless"], false)).faults).toEqual(["lost since 1"])
  })

  // The order is made certain (T-P6-777): the throw comes while the worker asks what is open after "burns", and this thread reads nothing before the worker has
  // found nothing open: for that it reads a private field of the runner on purpose. The answer of "burns" is over its budget, so the worker is stopped at it, and the fault behind it is never read.
  it.each(["arms", "armsMore"])("%s: a fault that was sent and not read when the worker is stopped is not lost without a word", { timeout: 60_000 }, async (name) => {
    writeFileSync(join(dir, "unread.mjs"), UNREAD)
    const runner = openTsRunner(join(dir, "unread.mjs"), { timeoutMs: 700, settleMs: 200, isolation: "per-module" })
    try {
      await runner.run(["clean", name].map(call))
      const burnt = runner.run([call("burns")])
      const { ledger } = runner as unknown as { readonly ledger: BigInt64Array }
      const [phase, left, settleOfBurns] = [1, 2, 5n]
      const nap = new Int32Array(new SharedArrayBuffer(4))
      for (let naps = 0; naps < 4000 && !(ledger[phase] === settleOfBurns && ledger[left] === 0n); naps++) Atomics.wait(nap, 0, 0, 5)
      expect([ledger[phase], ledger[left]]).toEqual([settleOfBurns, 0n])
      expect((await burnt).map((o) => o.k)).toEqual(["timeout"])
      expect(runner.faults().map(({ since, afterCall }) => ({ since, afterCall }))).toEqual([{ since: 1, afterCall: 1 }])
    } finally {
      runner.close()
    }
  })

  // The other way round: the fault is of the stopped call itself, and nothing was held before it (review of T-P6-777). The call throws when the file is there, and
  // the runner's own `stop` (private, replaced on purpose) writes it and goes on when the fault was sent, so that it is certain that nobody read it.
  it("an unread fault of the call that is stopped is no reason not to judge the calls before it", { timeout: 60_000 }, async () => {
    writeFileSync(join(dir, "told.mjs"), TOLD)
    const runner = openTsRunner(join(dir, "told.mjs"), { timeoutMs: 700, settleMs: 200, isolation: "per-module" })
    const inside = runner as unknown as { readonly ledger: BigInt64Array; stop(busy?: string): void }
    const [faults, stop] = [7, inside.stop.bind(runner)]
    const sent: bigint[] = []
    inside.stop = (busy) => {
      if (sent.length === 0) {
        writeFileSync(join(dir, "now"), "")
        const nap = new Int32Array(new SharedArrayBuffer(4))
        for (let naps = 0; naps < 4000 && inside.ledger[faults] === 0n; naps++) Atomics.wait(nap, 0, 0, 5)
        sent.push(inside.ledger[faults]!)
      }
      stop(busy)
    }
    try {
      const kinds = (await runner.run([call("clean"), call("clean"), { ...call("throwsWhenTold"), async: true }])).map((o) => o.k)
      expect([kinds, sent, runner.faults()]).toEqual([["returned", "returned", "timeout"], [1n], []])
    } finally {
      runner.close()
    }
  })

  it.each(["clean", "clears", "equal", "listens", "forgets"])("%s leaves nothing: no fault, and the functions are judged", { timeout: 60_000 }, async (name) => {
    expect(await played([name, "clean", "endless", "clean"], true)).toEqual({ kinds: ["returned", "returned", "timeout", "returned"], faults: [], pending: 0 })
  })

  it("an end of the worker by such work costs no later call its answer", { timeout: 60_000 }, async () => {
    const { kinds, faults } = await played(["clean", "leaves", "clean"], true)
    expect([kinds, faults]).toEqual([["returned", "returned", "returned"], [expect.stringContaining("killed the worker")]])
  })

  it("a call beside something open that Node does not list has its answer, also when it ends the worker at once", { timeout: 60_000 }, async () => {
    const { kinds, faults } = await played(["holdsOpen", "leavesByMessage", "clean"], true)
    expect(kinds).toEqual(["returned", "returned", "returned"])
    expect(faults).toContainEqual(expect.stringContaining("killed the worker"))
  })

  it("a call that leaves very many timers is not slowed until it has no answer", { timeout: 60_000 }, async () => {
    expect((await played(["many", "clean"], true)).kinds).toEqual(["returned", "returned"])
  })

  it("a wait that ends without a throw is no longer open", { timeout: 60_000 }, async () => {
    expect(await played(["waitsAsyncInPeace", "clean"], true)).toEqual({ kinds: ["returned", "returned"], faults: [], pending: 0 })
  })

  it.each([["an unref()ed timer", "blocks", "rests"], ["a channel", "blocksWhenPoked", "pokes"]])("a block by %s while an async call waits is a fault, and the call has its answer", { timeout: 60_000 }, async (_, blocks, waits) => {
    const { kinds, faults } = await played([blocks, waits], true)
    expect([kinds, faults]).toEqual([["returned", "returned"], ["lost since 0", expect.stringContaining("blocked the worker")]])
  })

  it("a channel that stays open counts as pending at the bound", { timeout: 60_000 }, async () => {
    expect(await played(["holdsOpen", "clean"], true)).toEqual({ kinds: ["returned", "returned"], faults: [], pending: 1 })
  })
})

describe("the report of a run in which a worker was stopped", () => {
  const run = (names: readonly string[], file = "m.ts"): Promise<DrtReport> =>
    runDrt({
      functions: names.map((name): DrtFunction => ({
        key: `v:m.ts#${name}`, module: "m.ts", name, kind: "function", exported: true, params: [], result: { k: "num" }, throws: null, refused: null,
        modulePath: join(dir, file), mutatesParams: [], mutatesCaptures: false, async: false,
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

  it("a late fault behind a message and a timer that holds nothing does not pass (T-P6-777)", { timeout: 60_000 }, async () => {
    const report = await run(["able", "carries", "endless", "quiet"])
    expect(report.verdict).toBe("fail")
    expect(said(report)).toEqual([expect.stringMatching(/^v:m\.ts#carries: not judged/)])
  })

  it("nor does one that the module started while it was loaded (T-P6-777)", { timeout: 60_000 }, async () => {
    writeFileSync(join(dir, "loads.ts"), `${MODULE}carries()\n`)
    const report = await run(["able", "endless", "quiet"], "loads.ts")
    expect(report.verdict).toBe("fail")
  })

  it("a run in which nothing was held says nothing of it", { timeout: 60_000 }, async () => {
    const report = await run(["clean", "endless"])
    expect([report.verdict, report.divergences, said(report)]).toEqual(["pass", [], []])
  })
})
