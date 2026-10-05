// Fixture modules are written into a per-test temp directory (never into the
// repository) and imported by the real runner under Node type stripping.
export interface FixtureFile {
  readonly name: string
  readonly source: string
}

export const FIXTURES: readonly FixtureFile[] = [
  {
    name: "behaviours.ts",
    source: `
import { parentPort } from "node:worker_threads"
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
export function exitLater(): number { setTimeout(() => process.exit(5), 20); return 1 }
export function lateThrow(): number { setTimeout(() => { throw new Error("late") }, 20); return 1 }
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
export function leakyChain(): number { setTimeout(() => { setTimeout(() => { throw new Error("chained") }, 20) }, 20); return 9 }
export function leakyUnref(): number { const t = setTimeout(() => { throw new Error("unref") }, 5); t.unref(); return 9 }
export function exitT(): number { setTimeout(() => process.exit(3), 10); return 7 }
export function spinT(): number { setTimeout(() => { for (;;) { /* blocks the worker */ } }, 10); return 7 }
export function lateUnclone(): unknown { setTimeout(() => { throw new Error("late-unclone") }, 10); return () => 1 }
export function exitThenThrow(): number { setTimeout(() => process.exit(3), 10); throw new Error("boom") }
export function exitNested(): number { setTimeout(() => { setTimeout(() => process.exit(3), 20) }, 20); return 7 }
export async function exitAsync(): Promise<number> { setTimeout(() => process.exit(3), 10); await Promise.resolve(); return 7 }
export function throwThenSpin(): number { setTimeout(() => { setTimeout(() => { throw new Error("nested 3x30") }, 30) }, 30); return 9 }
export function chainOf(a: number, b: number): number { setTimeout(() => { setTimeout(() => { throw new Error("chain " + a + "+" + b) }, b) }, a); return 9 }
export function leakyIntervalUnref(): number { setInterval(() => {}, 10).unref(); return 1 }
export function leakyInterval(): number { setInterval(() => {}, 10); return 1 }
export async function slow(ms: number): Promise<number> { await new Promise<void>((r) => setTimeout(r, ms)); return ms }
export function leakyThenNever(): Promise<number> { void Promise.reject(new Error("own")); return new Promise<number>(() => {}) }
export function leakyThenExit(): number { void Promise.reject(new Error("before exit")); setTimeout(() => process.exit(4), 30); return 1 }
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
  { name: "throws-during-load.ts", source: "setTimeout(() => { throw new Error('during load') }, 5)\nawait new Promise((resolve) => setTimeout(resolve, 60))\nexport function f(): number { return 1 }\n" },
  { name: "rejects-on-load.ts", source: "void Promise.reject(new Error('at load'))\nexport function f(): number { return 1 }\n" },
  { name: "syntax-error.ts", source: "export function f(: number { return 1 }\n" },
  { name: "throws-on-load.ts", source: "throw new Error('top-level')\nexport function f(): number { return 1 }\n" },
  { name: "exits-on-load.ts", source: "process.exit(3)\nexport function f(): number { return 1 }\n" },
  { name: "hangs-on-load.ts", source: "await new Promise<void>(() => {})\nexport function f(): number { return 1 }\n" },
]
