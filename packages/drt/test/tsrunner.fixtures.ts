// Fixture modules are written into a per-test temp directory (never into the
// repository) and imported by the real runner under Node type stripping.
//
// T-TRK-33 — time in the fixtures. This file does NOT read the machine load: its sources are written into the temp
// directory and imported by the worker, so they stay pure text, and the same text must run on an idle host and on a host
// at a 1-minute load of 200. The scale factor is computed once, in the test file (`LOAD_FACTOR`, `scaled`), and reaches a
// fixture as a CALL ARGUMENT. Every fixture that arms a timer takes its delay as a parameter (`exitT(ms)`, `chainOf(a, b)`,
// `leakyIn(ms)` ...): the test passes `scaled(ms)` together with the runner bound the delay is ordered against, so the order
// survives a loaded host (a delay is never widened without the bound it is compared with). The exceptions are listed here:
//   - 0 ms timers (`asyncCrash`, `leakyTimer`): 0 is not an ordering assumption.
//   - `leakyOnNext` + `slowUntilLeak`: an EVENT-ordered pair, no delay at all (see the comment on them).
//   - `hangMarked(path)`: the call says it is running (a marker file) instead of the test guessing how long it takes to start.
//   - `leakyInterval(ms)` / `leakyIntervalUnref(ms)`: the period is a parameter too, but an interval's callback is a no-op,
//     so no test orders anything against it.
//   - `throws-during-load.ts`: the load ends on the module's own uncaught exception (an event), not on a second timer.
export interface FixtureFile {
  readonly name: string
  readonly source: string
}

export const FIXTURES: readonly FixtureFile[] = [
  {
    name: "classes.ts",
    source: `
export class Kept {
  readonly n: number
  private readonly kept: number = 7
  constructor(n: number) { if (n < 0) throw new RangeError("low"); this.n = n }
  static of(n: number): Kept { return new Kept(n) }
  static text(n: number): string { return String(n) }
  sum(): number { return this.n + this.kept }
}
export class Holder { readonly inner: Kept; readonly more: number[]; constructor(inner: Kept, ...more: number[]) { this.inner = inner; this.more = more } }
export class Any { constructor(value: object) { Object.assign(this, value) } }
export function sort(y: Kept): string { return y.constructor.name + " " + y.sum() }
export function sortIn(x: number, r: { list: (Kept | null)[] }): string { return sort(r.list[1]!) }
export function held(y: Holder): string { return sort(y.inner) + " " + y.more.length }
export function same(y: Kept): Kept { return y }
export function other(y: Kept): Kept { return new Kept(y.n) }
export function marks(y: Kept): string { throw new Error("it ran") }
export function forever(): never { for (;;) {} }
`,
  },
  {
    name: "behaviours.ts",
    source: `
import { parentPort } from "node:worker_threads"
import { writeFileSync } from "node:fs"
export function add(a: number, b: number): number { return a + b }
export function negZero(): number { return -0 }
export function big(): bigint { return 2n ** 70n }
export function bigIn(x: bigint): bigint { return x + 1n }
export function symbolResult(): symbol { return Symbol("s") }
export function functionResult(): () => number { return () => 1 }
export function getterThrows(): unknown { return { get x(): number { throw new Error("no") } } }
export class Point { x: number; constructor(x: number) { this.x = x } }
export function instance(): Point { return new Point(1) }
export function sharedInstance(): unknown { const k = new Point(1); return [k, k] }
export function fakeStack(): never { throw new Error("Maximum call stack size exceeded") }
export function throwInstance(): never { throw new Point(3) }
export function mutateInstance(o: { x: unknown }): number { o.x = new Point(2); return 1 }
export function manyInstances(): unknown { const o: Record<string, unknown> = {}; for (let i = 0; i < 20; i += 1) o["f" + i] = new Point(i); return o }
export function deepInstance(): unknown { let a: unknown = new Point(1); for (let i = 0; i < 70; i += 1) a = { n: a }; return a }
export function asyncCrash(): Promise<number> { setTimeout(() => { throw new Error("kaput") }, 0); return new Promise<number>(() => {}) }
export function accessor(): unknown { return { get x(): number { return 1 } } }
export function symbolKeys(): unknown { return { [Symbol("k")]: 1, a: 2 } }
export function hole(): unknown { return [1, , 3] }
export function boom(message: string): never { throw new Error(message) }
export function typeBoom(): never { throw new TypeError("bad type") }
export function throwValue(v: unknown): never { throw v }
export function throwFunction(): never { throw () => 1 }
export function bump(counter: { count: number }): number { counter.count += 1; return counter.count }
export function bumpThenThrow(counter: { count: number }): never { counter.count = 99; throw new Error("after") }
export async function twice(x: number): Promise<number> { return x * 2 }
export async function asyncBoom(message: string): Promise<never> { throw new Error(message) }
export function recurse(n: number): number { return recurse(n + 1) + 1 }
export function hang(): never { for (;;) {} }
export function exit(): never { process.exit(3) }
export function nameGetterThrows(): never { const e = new Error("x"); Object.defineProperty(e, "name", { get(): string { throw new Error("name getter") } }); throw e }
export function messageGetterThrows(): never { const e = new RangeError("x"); Object.defineProperty(e, "message", { get(): string { throw new Error("message getter") } }); throw e }
const hostile = (target: object): object => new Proxy(target, {
  get(): never { throw new Error("get trap") },
  getPrototypeOf(): never { throw new Error("getPrototypeOf trap") },
  ownKeys(): never { throw new Error("ownKeys trap") },
  getOwnPropertyDescriptor(): never { throw new Error("descriptor trap") },
  has(): never { throw new Error("has trap") },
})
export function throwProxy(): never { throw hostile({}) }
export function throwErrorProxy(): never { throw hostile(new Error("e")) }
export function returnProxy(): unknown { return hostile({}) }
export function returnProxyInArray(): unknown { return [1, hostile({})] }
export function returnRevoked(): unknown { const r = Proxy.revocable({}, {}); r.revoke(); return r.proxy }
export function retCircular(): unknown { const a: Record<string, unknown> = {}; a.self = a; a.pair = [a, a]; return a }
export function cycleWithAccessor(): unknown { const o: Record<string, unknown> = { y: 1 }; Object.defineProperty(o, "acc", { get(): number { return 1 }, enumerable: true }); o.self = o; return o }
export function diamond(): unknown { let a: unknown = {}; for (let i = 0; i < 60; i += 1) a = { l: a, r: a }; return a }
export function deepArray(): unknown { let a: unknown[] = []; for (let i = 0; i < 100000; i += 1) a = [a]; return a }
export function hugeString(): string { return "x".repeat(30_000_000) }
export function hugeArray(): number[] { return new Array(2_000_000).fill(1) }
export function sparseArray(): unknown { return new Array(3_000_000) }
export function hugeStdout(): number { process.stdout.write("y".repeat(2_000_000) + "\\n"); return 1 }
export async function asyncLoop(): Promise<number> { for (;;) await null }
export async function asyncLoopMacro(): Promise<number> { for (;;) await new Promise<void>((r) => setImmediate(r)) }
export function exitLater(ms: number): number { setTimeout(() => process.exit(5), ms); return 1 }
export function lateThrow(ms: number): number { setTimeout(() => { throw new Error("late") }, ms); return 1 }
export function lateReject(): number { void Promise.reject(new Error("late reject")); return 1 }
export function neverResolves(): Promise<number> { return new Promise<number>(() => {}) }
export function thenable(): unknown { return { then(resolve: (v: number) => void): void { resolve(5) } } }
export function thenableThrows(): unknown { return { then(): void { throw new Error("then threw") } } }
export async function asyncStack(n: number): Promise<number> { return (await asyncStack(n + 1)) + 1 }
export function mutateBigint(o: { x: unknown }): number { o.x = 1n; return 1 }
export function mutateFunction(o: { x: unknown }): number { o.x = () => 1; return 1 }
export function dateResult(): Date { return new Date(0) }
export function regexpResult(): RegExp { return /a+/g }
export function nullProto(): unknown { const o = Object.create(null); o.x = 1; return o }
export function emitUncaught(): number { process.emit("uncaughtException" as never, new Error("fake") as never); return 1 }
export function leaky(): number { Promise.reject(new Error("rej")); return 9 }
export function leakyTimer(): number { setTimeout(() => { throw new Error("t") }, 0); return 9 }
export function leakyIn(ms: number): number { setTimeout(() => { void Promise.reject(new Error("mid")) }, ms); return 1 }
export function leakyTimerIn(ms: number): number { setTimeout(() => { throw new Error("late " + ms) }, ms); return 9 }
export function leakyRejectIn(ms: number): number { setTimeout(() => { void Promise.reject(new Error("late rejection " + ms)) }, ms); return 9 }
export function leakyChain(ms: number): number { setTimeout(() => { setTimeout(() => { throw new Error("chained") }, ms) }, ms); return 9 }
export function leakyUnref(ms: number): number { const t = setTimeout(() => { throw new Error("unref") }, ms); t.unref(); return 9 }
export function exitT(ms: number): number { setTimeout(() => process.exit(3), ms); return 7 }
export function spinT(ms: number): number { setTimeout(() => { for (;;) { /* blocks the worker */ } }, ms); return 7 }
export function lateUnclone(ms: number): unknown { setTimeout(() => { throw new Error("late-unclone") }, ms); return () => 1 }
export function exitThenThrow(ms: number): number { setTimeout(() => process.exit(3), ms); throw new Error("boom") }
export function exitNested(ms: number): number { setTimeout(() => { setTimeout(() => process.exit(3), ms) }, ms); return 7 }
export async function exitAsync(ms: number): Promise<number> { setTimeout(() => process.exit(3), ms); await Promise.resolve(); return 7 }
export function throwThenSpin(ms: number): number { setTimeout(() => { setTimeout(() => { throw new Error("nested chain " + ms) }, ms) }, ms); return 9 }
export function chainOf(a: number, b: number): number { setTimeout(() => { setTimeout(() => { throw new Error("chain " + a + "+" + b) }, b) }, a); return 9 }
export function leakyIntervalUnref(ms: number): number { setInterval(() => {}, ms).unref(); return 1 }
export function leakyInterval(ms: number): number { setInterval(() => {}, ms); return 1 }
export async function slow(ms: number): Promise<number> { await new Promise<void>((r) => setTimeout(r, ms)); return ms }
// "A rejection that fires while the NEXT call is running" (per-module), ordered by EVENTS, not by a delay: \`leakyOnNext\` arms a timer whose
// rejection waits behind a gate, and only the NEXT call (\`slowUntilLeak\`) opens the gate, so the rejection cannot precede the leaky call's
// reply however long the worker is stalled (the worker runs a call only after the previous reply was posted). \`slowUntilLeak\` ends on the
// rejection's own unhandledRejection event (the runner's handler is registered first and has already posted the fault), so the order
// "reply of call 1, fault, reply of call 2" holds by construction.
let leakGate: (() => void) | null = null
export function leakyOnNext(): number {
  const open = new Promise<void>((resolve) => { leakGate = resolve })
  setTimeout(() => { void open.then(() => { void Promise.reject(new Error("mid")) }) }, 0)
  return 1
}
export async function slowUntilLeak(result: number): Promise<number> {
  const seen = new Promise<void>((resolve) => { process.once("unhandledRejection", () => resolve()) })
  leakGate!()
  await seen
  return result
}
// The call says it is running (a marker file written before it spins), so a test that acts on a running call waits for that event.
export function hangMarked(marker: string): never { writeFileSync(marker, "running\\n"); for (;;) {} }
// T-P6-281: \`Atomics.wait\` with a bound is a worker that gets no processor time for that long, on any machine: the thread sleeps in the system,
// as one the system does not schedule does. A test of a starved worker needs no load and no injected clock.
const park = (ms: number): void => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms) }
const burn = (ms: number): void => { const end = performance.now() + ms; while (performance.now() < end) { /* uses the processor */ } }
export function parked(ms: number): number { park(ms); return ms }
export function parkedForEver(): number { park(Infinity); return 1 }
export function parkedT(ms: number): number { setTimeout(() => park(ms), 0); return 7 }
export function parkedForEverT(): number { setTimeout(() => park(Infinity), 0); return 7 }
export async function parkedBetweenWaits(wait: number, ms: number): Promise<number> { await new Promise<void>((r) => setTimeout(r, wait)); park(ms); await new Promise<void>((r) => setTimeout(r, wait)); return ms }
export function chainOverPark(ms: number, link: number): number { setTimeout(() => { park(ms); setTimeout(() => { throw new Error("chain over a park") }, link) }, link); return 9 }
export async function burstsThenPark(busy: number, wait: number, ms: number): Promise<number> { await new Promise<void>((r) => setTimeout(r, 0)); burn(busy); await new Promise<void>((r) => setTimeout(r, wait)); park(ms); return busy }
export async function manyBurstsThenPark(bursts: number, busy: number, ms: number): Promise<number> { for (let i = 0; i < bursts; i += 1) { await new Promise<void>((r) => setImmediate(r)); burn(busy) } park(ms); return bursts }
export function burstsForEver(busy: number): Promise<number> { const burst = (): void => { burn(busy); setTimeout(burst, 0) }; return new Promise<number>(() => { setTimeout(burst, 0) }) }
export async function workThenChain(wait: number, busy: number, link: number): Promise<number> { await new Promise<void>((r) => setTimeout(r, wait)); burn(busy); setTimeout(() => { setTimeout(() => { throw new Error("chain after work") }, link) }, link); return 9 }
export function burnCpuT(ms: number): number { const used = (): number => { const u = process.threadCpuUsage(); return (u.user + u.system) / 1000 }; setTimeout(() => { const end = used() + ms; while (used() < end) { /* uses the processor, for so long by its own clock */ } }, 0); return 7 }
export function burnThenParkT(marker: string, busy: number, ms: number): number { setTimeout(() => { burn(busy); writeFileSync(marker, "burnt\\n"); park(ms) }, 0); return 7 }
export function longNative(): number { return Number((3n ** (3n ** 17n)) % 7n) } // one native call of a second or more: the thread runs no JavaScript, so it answers no question
export function waitThenHang(ms: number): Promise<number> { return new Promise<number>(() => { setTimeout(() => { for (;;) { /* uses the processor */ } }, ms) }) }
export function leakyThenNever(): Promise<number> { void Promise.reject(new Error("own")); return new Promise<number>(() => {}) }
export function leakyThenExit(ms: number): number { void Promise.reject(new Error("before exit")); setTimeout(() => process.exit(4), ms); return 1 }
export function floodRejections(): number { for (let i = 0; i < 200; i += 1) void Promise.reject(new Error("flood " + i)); return 1 }
export function leakyHostile(): number { void Promise.reject({ toString(): string { throw new Error("no") } }); return 1 }
export function longReason(): number { void Promise.reject(new Error("y".repeat(1000))); return 1 }
export function twoRejections(): number { void Promise.reject(new Error("r1")); void Promise.reject(new Error("r2")); return 1 }
export function plainReasons(): number { void Promise.reject("plain string"); return 1 }
export function patchImmediateUndefined(): number { (globalThis as { setImmediate: unknown }).setImmediate = undefined; return 11 }
export function patchImmediateNoop(): number { (globalThis as { setImmediate: unknown }).setImmediate = () => 0; return 12 }
export function patchPromise(): number { (globalThis as { Promise: unknown }).Promise = class Fake { constructor() { throw new Error("fake promise") } }; return 13 }
export function patchProcessOn(): number { (process as unknown as { on: unknown }).on = () => process; return 14 }
export function patchPostMessage(): number { (parentPort as unknown as { postMessage: unknown }).postMessage = () => {}; return 15 }
export function removeAllThenReject(): number { process.removeAllListeners("unhandledRejection"); process.removeAllListeners("uncaughtException"); void Promise.reject(new Error("after removal")); return 16 }
export const answer = 42
export const notCallable = 7
let calls = 0
export function countCall(): number { calls += 1; return calls }
`,
  },
  {
    name: "marks-on-load.ts",
    source: `
import { appendFileSync } from "node:fs"
appendFileSync(new URL("./marks-on-load.log", import.meta.url), "loaded\\n")
export function ping(): number { return 1 }
`,
  },
  // The load ends on the uncaught exception itself (the runner's handler is registered first and has already posted the fault), not on a second timer.
  { name: "throws-during-load.ts", source: "setTimeout(() => { throw new Error('during load') }, 0)\nawait new Promise((resolve) => process.once('uncaughtException', () => resolve(undefined)))\nexport function f(): number { return 1 }\n" },
  { name: "rejects-on-load.ts", source: "void Promise.reject(new Error('at load'))\nexport function f(): number { return 1 }\n" },
  { name: "syntax-error.ts", source: "export function f(: number { return 1 }\n" },
  { name: "throws-on-load.ts", source: "throw new Error('top-level')\nexport function f(): number { return 1 }\n" },
  { name: "exits-on-load.ts", source: "process.exit(3)\nexport function f(): number { return 1 }\n" },
  { name: "hangs-on-load.ts", source: "await new Promise<void>(() => {})\nexport function f(): number { return 1 }\n" },
]
