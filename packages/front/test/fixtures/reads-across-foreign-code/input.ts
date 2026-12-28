// What a declaration reads after code the program does not show can have run (T-P6-302). `lines` of the test say which entry each has.
import { Context, Effect } from "effect"
export interface C { v: number }
export interface N { in: C; readonly name: string }
export async function tick(): Promise<void> {}

// after a call of a given function
export function twice(o: C, f: () => void): number { const a = o.v; f(); return o.v - a }
export function before(o: C, f: () => void): number { const a = o.v; f(); return a }
export function inOrder(o: C, f: () => number): number { return o.v + f() }
export function outOfOrder(o: C, f: () => number): number { return f() + o.v }
export function readonlyField(o: { readonly v: number }, f: () => void): number { f(); return o.v }
export function readonlyList(xs: readonly number[], f: () => void): number { f(); return xs.length }
export function pair(p: readonly [number, number], f: () => void): number { f(); return p[0] }
export function nested(o: N, f: () => void): number { f(); return o.in.v }
export function date(d: Date, f: () => void): number { f(); return d.getTime() }
export function primitive(n: number, s: string, f: () => void): string { f(); return s + n }
export function maybe(o: C | undefined, f: () => void): number { f(); return o === undefined ? 0 : o.v }
export function onlyWhich(o: C | undefined, f: () => void): boolean { f(); return o === undefined }
export function alias(o: N, f: () => void): number { const c = o.in; f(); return c.v }
export function copied(o: C, f: () => void): number { const c = { ...o }; f(); return c.v }
export function copiedDeep(o: N, f: () => void): number { const c = { ...o }; f(); return c.in.v }
export function copiedList(xs: C[], f: () => void): number { const ys = [...xs]; f(); return ys.length }
export function passedOn(o: C, f: () => void): number { f(); return read(o) }
export function answered(o: C, f: () => void): C { f(); return o }
export function oneWay(o: C, b: boolean, f: () => void): number { if (b) f(); return o.v }
export function wayOut(o: C, b: boolean, f: () => void): number { if (b) { f(); return 0 } return o.v }
export function inLoop(o: C, n: number, f: () => void): number { let t = 0; for (let i = 0; i < n; i++) { t += o.v; f() } return t }
export function overList(xs: readonly number[], f: (n: number) => void): number { let t = 0; for (const x of xs) { f(x); t += x } return t }
export function handed(f: (c: C) => void): number { const c: C = { v: 1 }; f(c); return c.v }
export function own(f: () => void): number { const c: C = { v: 1 }; f(); return c.v }
export function got(f: () => C): number { const c = f(); return c.v }
export function gotThen(f: () => C, g: () => void): number { const c = f(); g(); return c.v }
export function gotTwice(f: () => C): number { const c = f(); const d = f(); return c.v - d.v }
export function gotDirect(f: () => C): number { return f().v }
export function caught(o: C, f: () => void): number { try { f() } catch { return o.v } return 0 }
export function atLast(o: C, f: () => void): number { let r = 0; try { f() } finally { r = o.v } return r }
export function chosen(o: C, k: number, f: () => void): number { switch (k) { case 1: f(); break; default: break } return o.v }

// after a call of a function of the program, or of the library, that calls one
export function read(o: C): number { return o.v }
export function run(f: () => void): void { f() }
export function through(o: C, f: () => void): number { run(f); return o.v }
export function throughKnown(o: C): number { run(() => {}); return o.v }
export function throughSafe(o: C): number { read({ v: 1 }); return o.v }
export function throughOther(o: C, f: () => void): number { run(() => { f() }); return o.v }
export function fold(xs: readonly number[], f: (a: number, x: number) => number): number { let a = 0; for (const x of xs) a = f(a, x); return a }
export function folds(xs: readonly number[], o: C): number { return fold(xs, (a, x) => a + x * o.v) + xs.length }
export function foldsOther(xs: readonly number[], o: C, f: () => void): number { return fold(xs, (a, x) => { const v = o.v; f(); return a + x * v }) }
export function foldTwice(xs: readonly number[], f: (a: number, x: number) => number): number { return fold(xs, f) }
export function foldsTwice(xs: readonly number[], o: C): number { return foldTwice(xs, (a, x) => a + x * o.v) + o.v }
export function keep(f: () => number): () => number { return f }
export function kept(o: C): () => number { return keep(() => o.v) }
export function countdown(n: number, f: () => void): void { if (n > 0) { f(); countdown(n - 1, f) } }
export function countsDown(o: C): number { countdown(3, () => {}); return o.v }
export function countsOther(o: C, f: () => void): number { countdown(3, f); return o.v }
export function byLambda(o: C, f: () => void): number { const g = (): void => { f() }; g(); return o.v }
export function inLambda(o: C, f: () => void): number { const g = (): number => o.v; f(); return g() }
export function mapped(xs: readonly number[], f: (n: number) => number): number { return xs.map(f).length }
export function mappedThen(xs: readonly number[], o: C, f: (n: number) => number): number { xs.map(f); return o.v }
export function mappedOwn(xs: readonly number[], f: (n: number) => number): readonly number[] { return xs.map((x) => x + 1).map(f) }
export function mappedKnown(xs: readonly number[]): readonly number[] { return xs.map((x) => x + 1) }
export function capturedByMap(xs: readonly number[], o: C, f: () => void): readonly number[] { return xs.map((x) => { f(); return x + o.v }) }
export function picked(o: C, p: C): C { return o.v > p.v ? o : p }
export function viaPicked(o: C, p: C, f: () => void): number { const c = picked(o, p); f(); return c.v }
export function make(): C { return { v: 1 } }
export function viaMade(f: () => void): number { const c = make(); f(); return c.v }

// after an `await`
export async function gap(o: C): Promise<number> { const a = o.v; await tick(); return o.v - a }
export async function readAfter(o: C): Promise<number> { await tick(); return o.v }
export async function readBefore(o: C): Promise<number> { const a = o.v; await tick(); return a }
export async function narrowed(o: { v: number | undefined }): Promise<number> { if (o.v !== undefined) { await tick(); return o.v } return 0 }
export async function map(m: ReadonlyMap<string, number>): Promise<number> { await tick(); return m.size }
export async function each(xs: readonly C[]): Promise<number> { let t = 0; for (const x of xs) { t += x.v; await tick() } return t }
export async function ownAfter(): Promise<number> { const c: C = { v: 1 }; await tick(); return c.v }
export async function answersIt(o: C): Promise<C> { return o }
export async function answersNumber(o: C): Promise<number> { return o.v }
export async function both(o: C): Promise<number> { const [a, b] = await Promise.all([answersNumber(o), answersNumber(o)]); return a + b + o.v }

// after a caller has got a function or a computation
export function getter(o: C): () => number { return () => o.v }
export function getterOfCopy(o: C): () => number { const v = o.v; return () => v }
export function ownGetter(): () => number { const c: C = { v: 1 }; return () => c.v }
export function held(o: C): { readonly get: () => number } { return { get: () => o.v } }
export function calledHere(o: C): number { const g = (): number => o.v; return g() }
export function applies(o: C): (c: C) => number { return (c) => c.v }
export function appliesLate(f: () => void): (c: C) => number { return (c) => { f(); return c.v } }
export const computed = (o: C): Effect.Effect<number> => Effect.gen(function* () { return o.v })
export const succeeds = (o: C): Effect.Effect<C> => Effect.succeed(o)
export const succeedsNumber = (o: C): Effect.Effect<number> => Effect.succeed(o.v)
export const runs = (e: Effect.Effect<C>): Effect.Effect<number> => Effect.gen(function* () { const c = yield* e; return c.v })
export const runsTwice = (e: Effect.Effect<C>): Effect.Effect<number> => Effect.gen(function* () { const c = yield* e; yield* e; return c.v })
export const runsHere = (o: C): Effect.Effect<number> => Effect.gen(function* () { return yield* Effect.succeed(o.v) })

export class Box {
  readonly c: C
  constructor(c: C) { this.c = c }
  late(f: () => void): number { f(); return this.c.v }
  now(): number { return this.c.v }
  static lateIn(self: Box, f: () => void): number { f(); return self.c.v }
}

// through what a declaration builds, binds and assigns
export function boxedField(o: C, f: () => void): number { const b = new Box(o); f(); return b.c.v }
export function pushes(o: C, f: () => void): number { const xs: C[] = []; xs.push(o); f(); let t = 0; for (const x of xs) t += x.v; return t }
export function sorted(xs: C[], f: () => void): number { const ys = xs.slice().sort((a, b) => a.v - b.v); f(); return ys.length }
export function destr({ v, }: C, f: () => void): number { f(); return v }
export function destrDeep({ i }: { i: C }, f: () => void): number { f(); return i.v }
export function rest(f: () => void, ...os: C[]): number { f(); return os.length }
export function reassigned(o: C, f: () => C, n: number): number { let c = o; let t = 0; for (let i = 0; i < n; i++) { t += c.v; c = f() } return t }
export function tern(o: C, b: boolean, f: () => number): number { return b ? f() : o.v }
export function argOrder(o: C, f: () => number): number { return add(o, f()) }
function add(o: C, n: number): number { return o.v + n }
export function tag(o: { readonly k: "a"; v: number } | { readonly k: "b" }, f: () => void): string { f(); return o.k }
export function group(xs: readonly string[], f: (s: string) => string): number { return xs.map((x) => f(x)).filter((x) => x !== "").length }
export function whileRead(o: C, f: () => void): number { let n = 0; while (o.v > n) { f(); n++ } return n }
export function lambdaArgs(o: C, f: (g: () => number) => number): number { return f(() => o.v) }
export function viaRecord(o: C, f: () => void): number { const r = { get: () => o.v }; f(); const g = r.get; return g() }

// module constants
export const cfg: C = { v: 0 }
export function readCfg(): number { return cfg.v }
export const list: number[] = [1]
export const fixedList: readonly number[] = [1]
export const fixedOfOpen: readonly C[] = [{ v: 1 }]
export const readonlyRecord: { readonly v: number } = { v: 0 }
export const frozen = Object.freeze({ v: 0 })
export const frozenOutside: { readonly in: C } = Object.freeze({ in: { v: 0 } })
export const seven = 7
const own1: C = { v: 0 }
export function readOwn(): number { return own1.v }
const leaked: C = { v: 0 }
export const leak = (): C => leaked
const leakedInside: C = { v: 0 }
export function leakInside(): N { return { in: leakedInside, name: "n" } }
const leakedByInner: C = { v: 0 }
const inner = (): C => leakedByInner
export const outer = (): C => inner()
const unread: C = { v: 0 }
const readUnread = (): C => unread
export function numberOf(): number { return readUnread().v }
const passed: C = { v: 0 }
export function passes(f: (c: C) => void): void { f(passed) }
const thrown: C = { v: 0 }
export const holder: { readonly c: C } = { c: thrown }
const named: C = { v: 0 }
export { named }
const byFunction: C = { v: 0 }
const answersIts = (): C => byFunction
export function givesFunction(): () => C { return answersIts }
export function ownKept(): { readonly c: C; readonly get: () => number } { const c: C = { v: 1 }; return { c, get: () => c.v } }
export function recursive(n: number, o: C, f: () => void): number { let go = (k: number): number => k; go = (k: number): number => { const v = o.v; if (k > 0) { f(); return go(k - 1) } return v }; return go(n) }
const byLiteral: C = { v: 0 }
export function givesLiteral(): () => C { return () => byLiteral }
const quiet: C = { v: 0 }
export function givesNumber(): () => number { return () => quiet.v }
const succeeded: C = { v: 0 }
export const effectLeak = (): Effect.Effect<C> => Effect.succeed(succeeded)
const generated: C = { v: 0 }
export const genLeak = (): Effect.Effect<C> => Effect.gen(function* () { return generated })
const listed: C = { v: 0 }
export const lists = (xs: readonly number[]): readonly C[] => xs.map(() => listed)
const byDefault: C = { v: 0 }
export default byDefault
// A declaration that is refused is not in the program, and what it does with a constant is not seen.
const lost: C = { v: 0 }
export function refused(): C { for (const k in { a: 1 }) { if (k === "b") return lost } return lost }
export function readLost(): number { return lost.v }

// The same rules at the types, calls and ways that the rows above do not have.
export interface Held { readonly f: () => void }
export enum E { A = "a", B = "b" }
export const roTuple: readonly [C, number] = [{ v: 1 }, 1]
export const fixedTuple: readonly [number, number] = [1, 1]
export const fixedLists: readonly (readonly number[])[] = [[1]]
export const frozenList: readonly C[] = Object.freeze([{ v: 1 }])
export const assignedTo = Object.assign({ v: 0 }, { w: 1 })
export const frozenNums: readonly number[] = Object.freeze([1, 2])
export function mixed(x: string | number, f: () => void): string | number { f(); return x }
export function copiedPair(p: [number, number], f: () => void): number { const q: [number, number] = [p[0], p[1]]; f(); return q[0] }
export function copiedMap(m: ReadonlyMap<string, number>, f: () => void): number { const q = new Map(m); f(); return q.size }
export function copiedMapOf(m: ReadonlyMap<string, C>, f: () => void): number { const q = new Map(m); f(); return q.size }
export function runHeld(h: Held): void { const g = h.f; g() }
export function throughHeld(o: C, h: Held): number { runHeld(h); return o.v }
export function throughTwo(o: C, xs: readonly number[], f: (a: number, x: number) => number): number { return foldTwice(xs, f) + o.v }
export function runMaybe(f: (() => void) | undefined): void { if (f !== undefined) f() }
export function throughMaybe(o: C, f: (() => void) | undefined): number { runMaybe(f); return o.v }
export function quietRun(): void { run(() => {}) }
export function throughQuiet(o: C): number { quietRun(); return o.v }
export function mapAll(xs: readonly number[], f: (n: number) => number): number { return xs.map(f).length }
export function throughMap(o: C, f: (n: number) => number): number { return mapAll([1], f) + o.v }
export function throughMapKnown(o: C): number { return mapAll([1], (n) => n) + o.v }
export function runOther(f: () => void, h: Held): void { f = h.f; f() }
export function throughOtherRun(o: C, h: Held): number { runOther(() => {}, h); return o.v }
export function keepIn(f: () => number): () => number { return () => f() }
export function keptIn(o: C): () => number { return keepIn(() => o.v) }
export function makeNamed(): C { const c: C = { v: 1 }; return c }
export function viaNamed(f: () => void): number { const c = makeNamed(); f(); return c.v }
export function keptAlias(o: C): { readonly c: C; readonly get: () => number } { const c = o; return { c, get: () => c.v } }
export function givesCounted(o: C): { readonly n: number; readonly get: () => number } { const n = read(o); const r = { n, get: () => n }; return r }
export function madeKept(): { readonly c: C; readonly get: () => number } { const c = makeNamed(); return { c, get: () => c.v } }
export function eitherKept(b: boolean): { readonly c: C; readonly get: () => number } { const c: C = b ? { v: 1 } : { v: 2 }; return { c, get: () => c.v } }
export function last(o: C, n: number, f: () => void): C { if (n > 0) { const c = last(o, n - 1, f); f(); return c } return o }
const sameA = (o: C): C => o
const sameB = (o: C): C => (o.v > 1 ? o : o)
const either: (o: C) => C = [1].length > 1 ? sameA : sameB
export function viaEither(o: C, f: () => void): number { const c = either(o); f(); return c.v }
export function viaLocal(o: C, f: () => void): number { const id = (c: C): C => c; const c = id(o); f(); return c.v }
export function bornAfter(f: () => void, g: (c: C) => void): number { f(); const c: C = { v: 1 }; const n = c.v; g(c); return n }
export function continues(o: C, n: number, f: () => void): number { let t = 0; for (let i = 0; i < n; i += o.v) { if (i > 2) { f(); continue } t++ } return t }
const tossed: C = { v: 0 }
export function tosses(): number { throw tossed }
export async function throwsIt(o: C): Promise<number> { throw o }
export function bothLeave(o: C, b: boolean, f: () => void): number { let n = 0; if (b) { try { f(); return 0 } finally { n = 1 } } return o.v + n }
export function ownThrough(f: () => void): number { const c: C = { v: 1 }; const g = (): C => c; f(); return g().v }
export function ownThroughBlock(f: () => void): number { const c: C = { v: 1 }; const g = (): C => { return c }; f(); return g().v }
export function succeedsOne(o: C, p: C): { readonly e: Effect.Effect<C>; readonly n: number } { const e = Effect.succeed(o); return { e, n: p.v } }
export function handedThen(f: (c: C) => void, g: () => void): number { const c: C = { v: 1 }; f(c); g(); return c.v }
export function orElse(o: C, b: boolean, f: () => void, g: () => boolean): number { f(); const r = b && g(); return r ? o.v : 0 }
export function whichKind(o: string | C, f: () => void): boolean { f(); return typeof o === "string" }
export function whichTag(o: { readonly k: "a"; v: number } | { readonly k: "b" }, f: () => void): boolean { f(); return o.k === "a" }
export const runsKept = (e: Effect.Effect<C>): Effect.Effect<number> => Effect.gen(function* () { const c = yield* e; yield* Effect.succeed(c); return 0 })
export function maybeMapped(o: C, xs: readonly number[], f: () => void, g: (n: number) => number): number { f(); xs.map(g); return o.v }
const byClass: C = { v: 0 }
export class Keeper { readonly n: number; constructor(n: number) { this.n = n } give(): C { return byClass } }
const byHidden: C = { v: 0 }
class Hidden { readonly n: number; constructor(n: number) { this.n = n } give(): C { return byHidden } }
export function mapsLater(e: Effect.Effect<number>, o: C, f: (n: number) => number): { readonly e: Effect.Effect<number>; readonly n: number } { const g = Effect.map(e, f); return { e: g, n: o.v } }
export const callsGen = (o: C, e: Effect.Effect<C>): { readonly e: Effect.Effect<number>; readonly n: number } => ({ e: callsGen0(e), n: o.v })
export const callsGen0 = (e: Effect.Effect<C>): Effect.Effect<number> => Effect.gen(function* () { const c = yield* e; return c.v })
export function parsed(s: string, f: () => void): unknown { const c: unknown = JSON.parse(s); f(); return c }
export interface Port { readonly save: (c: C) => Effect.Effect<number> }
export const PortTag = Context.Service<Port>("t/Port")
export function saves(o: C): Effect.Effect<number, never, Port> { return Effect.gen(function* () { const p = yield* PortTag; const n = yield* p.save(o); return n + o.v }) }
const saved: C = { v: 0 }
export function savesConst(): Effect.Effect<number, never, Port> { return Effect.gen(function* () { const p = yield* PortTag; return yield* p.save(saved) }) }
export function savesOwn(): Effect.Effect<number, never, Port> { return Effect.gen(function* () { const p = yield* PortTag; const c: C = { v: 1 }; yield* p.save(c); return c.v }) }
export function ofEnum(e: E, f: () => void): E { f(); return e }
export function builtOrGiven(o: C, b: boolean): { readonly c: C; readonly get: () => number } { const c: C = b ? { v: 1 } : o; return { c, get: () => c.v } }
export function savesFor(p: Port, o: C): Effect.Effect<number> { return p.save(o) }
export function throughSave(p: Port, o: C): { readonly e: Effect.Effect<number>; readonly n: number } { const e = savesFor(p, { v: 1 }); return { e, n: o.v } }
export function chosenOf(o: C | string | number, f: () => void): number { f(); return typeof o === "object" ? o.v : 0 }
export function swaps(f: () => C, n: number): number { let c = f(); let t = 0; for (let i = 0; i < n; i++) { const d = f(); t += c.v; c = d } return t }
export function getsMany(xs: readonly number[], f: (n: number) => C, g: () => void): number { const cs = xs.map((x) => f(x)); g(); return cs.length }
export function bothRefs(f: () => void): number { const c: C = { v: 1 }; const d = { in: c }; f(); return d.in.v }
export function indexOwn(o: C, f: () => number): number { const m = new Map<number, number>(); m.set(f(), o.v); return o.v }
export function gotOf(m: ReadonlyMap<string, C>, f: () => void): number { const c = m.get("a"); f(); return c === undefined ? 0 : c.v }
export function spreadPair(p: readonly [number, number], f: () => void): number { const q: readonly [number, number] = [...p]; f(); return q[0] }
export const makesCalling = (f: () => void): Effect.Effect<number> => Effect.gen(function* () { f(); return 1 })
export const afterMade = (o: C, f: () => void): { readonly e: Effect.Effect<number>; readonly n: number } => { const e = makesCalling(f); return { e, n: o.v } }
export function givesBoxed(o: C): { readonly get: () => { readonly n: number } } { const n = read(o); const r = { n }; return { get: () => r } }
export function bornThenGiven(f: () => void, g: (c: C) => void): number { f(); const c: C = { v: 1 }; const n = c.v; const h = (): void => { g(c) }; h(); return n }
export function ownTwoGetters(): { readonly get: () => C; readonly now: () => number } { const c: C = { v: 1 }; return { get: () => c, now: () => c.v } }
export function madeInSwitch(o: C, p: C, k: number): { readonly e: Effect.Effect<C>; readonly n: number } { let e = Effect.succeed(o); switch (k) { case 1: e = Effect.succeed(o); break; default: break } return { e, n: p.v } }
export function madeInTry(o: C, p: C): number { let n = 0; try { const e = Effect.succeed(o); n = 1 } finally { n = p.v } return n }
export function answersFromInner(f: () => void): { readonly c: C; readonly n: number } { const g = (): { readonly c: C; readonly n: number } => { const c: C = { v: 1 }; f(); const n = c.v; return { c, n } }; return g() }
type T2 = { readonly k: "a"; v: number } | { readonly k: "b"; w: number }
export function tagInSwitch(o: T2, f: () => void): number { f(); switch (o.k) { case "a": return 1; default: return 2 } }
export function tagInCond(o: T2, f: () => void): number { f(); return o.k === "a" ? 1 : 0 }
export function dateList(d: Date, f: () => void): readonly Date[] { const ds = [d]; f(); return ds }
interface TA { readonly k: "a"; v: number }
interface TB { readonly k: "b"; w: number }
export function tagNamed(o: TA | TB, f: () => void): number { f(); return o.k === "a" ? 1 : 0 }
export function givesMixed(o: C): { readonly get: () => { readonly n: number; readonly c: C } } { const n = read(o); const r = { n, c: o }; return { get: () => r } }
export function tagField(o: { readonly _tag: "a"; v: number } | { readonly _tag: "b"; w: number }, f: () => void): boolean { f(); return o._tag === "a" }
