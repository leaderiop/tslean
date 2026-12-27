// Programs that read a value after code the program does not show (T-P6-302), each with a caller in the test that writes it.
import { Effect } from "effect"
export interface C { v: number }
async function tick(): Promise<void> {}
export function twice(o: C, f: () => void): number { const a = o.v; f(); return o.v - a }
export function throughHelper(o: C, f: () => void): number { const a = o.v; run(() => { f() }); return o.v - a }
function run(f: () => void): void { f() }
export function afterMap(o: C, xs: readonly number[], f: (n: number) => number): number { const a = o.v; xs.map(f); return o.v - a }
export function answer(f: () => C, g: () => void): number { const c = f(); const a = c.v; g(); return c.v - a }
export async function gap(o: C): Promise<number> { const a = o.v; await tick(); return o.v - a }
export async function narrowed(o: { v: number | undefined }): Promise<string> { if (o.v !== undefined) { await tick(); const n: number = o.v; return typeof n } return "no" }
export async function answers(o: C): Promise<C> { return o }
export function getter(o: C): () => number { return () => o.v }
export const computed = (o: C): Effect.Effect<number> => Effect.gen(function* () { return o.v })
export const succeeds = (o: C): Effect.Effect<C> => Effect.succeed(o)
export class Box {
  readonly c: C
  constructor(c: C) { this.c = c }
  late(f: () => void): number { const a = this.c.v; f(); return this.c.v - a }
}
export const cfg: C = { v: 0 }
export function readCfg(): number { return cfg.v }
const leaked: C = { v: 0 }
export const leak = (): C => leaked
export function readLeaked(): number { return leaked.v }
// The same by a way that is not in the declaration itself: a helper, a callback, an async function, a literal, a new object.
const byHelper: C = { v: 0 }
function hand(c: C, f: (c: C) => void): void { f(c) }
export function giveHelper(f: (c: C) => void): void { hand(byHelper, f) }
export function readHelper(): number { return byHelper.v }
const byThunk: C = { v: 0 }
function pass(mk: () => C, f: (c: C) => void): void { f(mk()) }
export function giveThunk(f: (c: C) => void): void { pass(() => byThunk, f) }
export function readThunk(): number { return byThunk.v }
const byCallback: readonly C[] = [{ v: 0 }]
export function giveCallback(f: (c: C) => boolean): number { return byCallback.filter((c) => f(c)).length }
export function readCallback(): number { return byCallback.reduce((s, c) => s + c.v, 0) }
const byReduce: C = { v: 0 }
export function giveReduce(f: (c: C, x: number) => C): number { return [1].reduce(f, byReduce).v }
export function readReduce(): number { return byReduce.v }
const byLiteral: C = { v: 0 }
export function giveLiteral(f: (c: C) => void): void { const k = (c: C): void => { f(c) }; k(byLiteral) }
export function readLiteral(): number { return byLiteral.v }
const byThrow: C = { v: 0 }
function fail(c: C): number { throw c }
export function giveThrow(): number { return fail(byThrow) }
export function readThrow(): number { return byThrow.v }
const byAsync: C = { v: 0 }
async function handLater(c: C, f: (c: C) => void): Promise<void> { f(c); await tick() }
export async function giveAsync(f: (c: C) => void): Promise<void> { await handLater(byAsync, f) }
export function readAsync(): number { return byAsync.v }
const byPart: C = { v: 0 }
function handPart(n: { readonly in: C }, f: (c: C) => void): void { f(n.in) }
export function givePart(f: (c: C) => void): void { handPart({ in: byPart }, f) }
export function readPart(): number { return byPart.v }
function wrap(c: C): { readonly in: C } { return { in: c } }
export function ownWrapped(): { readonly n: { readonly in: C }; readonly now: () => number } { const c: C = { v: 1 }; return { n: wrap(c), now: () => c.v } }
export function gotByLiteral(f: () => C): number { const g = (): C => f(); const c = g(); const a = c.v; g(); return c.v - a }
const bySecond: C = { v: 0 }
export function giveSecond(f: (n: number, c: C) => void): void { f(1, bySecond) }
export function readSecond(): number { return bySecond.v }
export function builtInLoop(): { readonly get: () => C; readonly now: () => number } | undefined { for (const c of [{ v: 1 }]) return { get: () => c, now: () => c.v }; return undefined }
export function leftInLoop(h: (g: () => C) => void, f: () => void): number { let t = 0; for (const c of [{ v: 1 }]) { h(() => c); f(); t += c.v } return t }
export function builtInReduce(h: (g: () => C) => void, f: () => void): number { const c = [1].reduce<C>((_, n) => ({ v: n }), { v: 0 }); h(() => c); f(); return c.v }

// What the declaration owns, or has read before, is as it was: no entry, and Node agrees whatever the caller does.
export function own(o: C, f: () => void): number { const c = { ...o }; f(); return c.v }
export function before(o: C, f: () => void): number { const a = o.v; f(); return a }
export async function ownAcross(o: C): Promise<number> { const c = { v: o.v }; await tick(); return c.v }
const priv: C = { v: 0 }
export function readPrivate(f: () => void): number { f(); return priv.v }
export function madeByLiteral(f: () => void): number { const mk = (): C => { const c: C = { v: 1 }; return c }; const d = mk(); f(); return d.v }

// A function literal that calls a parameter of the function it is in: its own operands say nothing of that one.
function nothing(): void {}
function takes(g: (n: number) => void): void { g(1) }
function make(f: () => void): (n: number) => void { return (n: number): void => { f() } }
function ownParam(f: () => void): void { const g = (n: number): void => { f() }; g(1) }
export function ownParamGiven(o: C, f: () => void): number { const x = o.v; ownParam(f); return o.v - x }
function inTwo(f: () => void): void { const g = (n: number): void => { const h = (m: number, k: number): void => { f() }; h(n, 2) }; g(1) }
export function inTwoGiven(o: C, f: () => void): number { const x = o.v; inTwo(f); return o.v - x }
function aliased(f: () => void): void { const g = (n: number): void => { f() }; const k = g; k(1) }
export function aliasedGiven(o: C, f: () => void): number { const x = o.v; aliased(f); return o.v - x }
function chosen(f: () => void): void { const g = 1 < 2 ? (n: number): void => { f() } : (n: number): void => {}; g(1) }
export function chosenGiven(o: C, f: () => void): number { const x = o.v; chosen(f); return o.v - x }
function onward(f: () => void): void { const g = (n: number): void => { ownParam(f) }; g(1) }
export function onwardGiven(o: C, f: () => void): number { const x = o.v; onward(f); return o.v - x }
function swapped(f: () => void): void { const g = (h: () => void, n: number): void => { f() }; g(nothing, 1) }
export function swappedGiven(o: C, f: () => void): number { const x = o.v; swapped(f); return o.v - x }
function innerDefault(f: () => void): void { const g = (n: number = 1): void => { f() }; g() }
export function innerDefaultGiven(o: C, f: () => void): number { const x = o.v; innerDefault(f); return o.v - x }
function shadowed(f: () => void): void { const g = (f: () => void): void => { f() }; g(f) }
export function shadowedGiven(o: C, f: () => void): number { const x = o.v; shadowed(f); return o.v - x }
function copied(f: () => void): void { const h = f; const g = (n: number): void => { h() }; g(1) }
export function copiedGiven(o: C, f: () => void): number { const x = o.v; copied(f); return o.v - x }
function stored(f: () => void): void { const gs = [(n: number): void => { f() }]; for (const g of gs) g(1) }
export function storedGiven(o: C, f: () => void): number { const x = o.v; stored(f); return o.v - x }
function handed(f: () => void): void { takes((n: number): void => { f() }) }
export function handedGiven(o: C, f: () => void): number { const x = o.v; handed(f); return o.v - x }
function returned(f: () => void): void { const g = make(f); g(1) }
export function returnedGiven(o: C, f: () => void): number { const x = o.v; returned(f); return o.v - x }
function destructured({ run }: { readonly run: () => void }): void { const g = (n: number): void => { run() }; g(1) }
export function destructuredGiven(o: C, f: () => void): number { const x = o.v; destructured({ run: f }); return o.v - x }
function defaulted(f: () => void = nothing): void { const g = (n: number): void => { f() }; g(1) }
export function defaultedGiven(o: C, f: () => void): number { const x = o.v; defaulted(f); return o.v - x }
export function madeGiven(o: C, f: () => void): number { const x = o.v; const g = make(f); g(1); return o.v - x }
export function ownParamKnown(o: C, f: () => void): number { const x = o.v; ownParam(nothing); inTwo(nothing); swapped(nothing); return o.v - x }
