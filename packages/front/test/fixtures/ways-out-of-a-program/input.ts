import { Effect } from "effect"

/** T-P6-302 (EL-COMP-007 §9). Each `gone…` is an object that code outside the program can write, by the way its neighbour shows; each
 * `kept…` is used by the program alone. No constant is exported. `ways-out-of-a-program.test.ts` says the way of each. */
export interface C { v: number }
interface N { readonly in: C }
type F = (c: C) => void
type Test = (c: C) => boolean
async function tick(): Promise<void> {}

// A helper gives its parameter away.
function hand(c: C, f: F): void { f(c) }
const goneByHelper: C = { v: 0 }
export function u1(f: F): void { hand(goneByHelper, f) }
function handTwice(c: C, f: F): void { hand(c, f) }
const goneByTwo: C = { v: 0 }
export function u2(f: F): void { handTwice(goneByTwo, f) }
async function handLater(c: C, f: F): Promise<void> { await tick(); f(c) }
const goneByAsync: C = { v: 0 }
export async function u3(f: F): Promise<void> { await handLater(goneByAsync, f) }
function handPart(n: N, f: F): void { f(n.in) }
const gonePart: C = { v: 0 }
export function u4(f: F): void { handPart({ in: gonePart }, f) }
function pass(mk: () => C, f: F): void { f(mk()) }
const goneByThunk: C = { v: 0 }
export function u5(f: F): void { pass(() => goneByThunk, f) }
const goneByLocal: C = { v: 0 }
export function u6(f: F): void { const k = (c: C): void => { f(c) }; k(goneByLocal) }
function fail(c: C): number { throw c }
const goneThrown: C = { v: 0 }
export function u7(): number { return fail(goneThrown) }
const later = (c: C): (() => C) => () => c
const goneLater: C = { v: 0 }
export function u8(): () => C { return later(goneLater) }
const goneAtOnce: C = { v: 0 }
export function u9(): C { const get = later(goneAtOnce); return get() }
function wrap(c: C): N { return { in: c } }
const goneWrapped: C = { v: 0 }
export function u10(): N { return wrap(goneWrapped) }
function down(c: C, f: F, n: number): void { if (n === 0) { f(c) } else { down(c, f, n - 1) } }
const goneByRecursion: C = { v: 0 }
export function u11(f: F): void { down(goneByRecursion, f, 3) }
function apply(c: C, f: F): void { f(c) }
const goneByHandedLiteral: C = { v: 0 }
export function u12(f: F): void { apply(goneByHandedLiteral, (c) => { f(c) }) }
function relay(c: C, g: F): void { apply(c, g) }
const goneByRelay: C = { v: 0 }
export function u13(f: F): void { relay(goneByRelay, (c) => { hand(c, f) }) }
const goneInConstant: C = { v: 0 }
const holding: N = { in: goneInConstant }
export function u14(f: F): void { handPart(holding, f) }
function either(b: boolean, x: C, y: C): C { return b ? x : y }
const goneChosen: C = { v: 0 }
export function u15(b: boolean): C { return either(b, goneChosen, { v: 1 }) }
function rest(...cs: readonly C[]): C | undefined { return cs[0] }
const goneByRest: C = { v: 0 }
export function u16(): C | undefined { return rest({ v: 1 }, goneByRest) }

function firstOf(c: C, f: F): void { secondOf(c, f) }
function secondOf(c: C, f: F): void { thirdOf(c, f) }
function thirdOf(c: C, f: F): void { f(c) }
const goneForward: C = { v: 0 }
export function u17(f: F): void { firstOf(goneForward, f) }
const goneFromHelper: C = { v: 0 }
function tells(f: F): void { f(goneFromHelper) }
export function u18(f: F): void { tells((c) => { f(c) }) }
function applyTwo(a: C, b: C, f: (a: C, b: C) => void): void { f(a, b) }
const goneIntoRest: C = { v: 0 }
export function u19(f: F): void { applyTwo({ v: 1 }, goneIntoRest, (...cs: readonly C[]) => { cs.forEach(f) }) }
const goneByChosen: C = { v: 0 }
export function u20(f: F, b: boolean): void { const g: F = b ? f : () => {}; g(goneByChosen) }
interface Listener { readonly on: F }
const goneToField: C = { v: 0 }
export function u21(o: Listener): void { hand(goneToField, o.on) }
function handLast(c: C, f: F, g: F): void { f = g; f(c) }
const goneReassigned: C = { v: 0 }
export function u22(g: F): void { handLast(goneReassigned, () => {}, g) }
function echo(c: C, f: (c: C) => C): C { return f(c) }
const goneEchoed: C = { v: 0 }
export function u23(): C { return echo(goneEchoed, (c) => c) }

// A built-in gives it to a function code outside made.
const goneFiltered: readonly C[] = [{ v: 0 }]
export function b1(f: Test): number { return goneFiltered.filter(f).length }
const goneFilteredIn: readonly C[] = [{ v: 0 }]
export function b2(f: Test): number { return goneFilteredIn.filter((c) => f(c)).length }
const goneReduced: C = { v: 0 }
export function b3(xs: readonly number[], f: (c: C, x: number) => C): number { return xs.reduce(f, goneReduced).v }
const goneEach: readonly C[] = [{ v: 0 }]
export function b4(f: F): void { goneEach.forEach(f) }
const goneOfMap: ReadonlyMap<string, C> = new Map([["a", { v: 0 }]])
export function b5(f: F): void { goneOfMap.forEach(f) }
function count(xs: readonly C[], f: Test): number { return xs.filter(f).length }
const goneCounted: readonly C[] = [{ v: 0 }]
export function b6(f: Test): number { return count(goneCounted, f) }
const goneMapped: C = { v: 0 }
export function b7(xs: readonly number[]): readonly C[] { return xs.map(() => goneMapped) }
const goneByCallback: C = { v: 0 }
export function b8(xs: readonly number[], f: (c: C) => number): number { return xs.reduce((n, x) => n + x + f(goneByCallback), 0) }
const goneAccumulated: C = { v: 0 }
export function b9(xs: readonly number[]): C { return xs.reduce((c) => c, goneAccumulated) }
const gonePushed: C = { v: 0 }
export function b10(): readonly C[] { const xs: C[] = []; xs.push(gonePushed); return xs }
const goneSecond: readonly C[] = [{ v: 0 }]
export function b11(f: (c: C) => number): number { return goneSecond.reduce((n, c) => n + f(c), 0) }
const goneInMap: C = { v: 0 }
export function b12(): ReadonlyMap<string, C> { return new Map([["a", goneInMap]]) }
const goneInEffect: C = { v: 0 }
export const e1 = (): Effect.Effect<C> => Effect.map(Effect.succeed(1), () => goneInEffect)
const goneTapped: C = { v: 0 }
export const e2 = (f: (c: C) => number): Effect.Effect<number> => Effect.map(Effect.succeed(goneTapped), f)

// An operator, a statement or a literal hands it on.
const goneByOr: C = { v: 0 }
export function s1(c: C | undefined): C { return c ?? goneByOr }
const goneByLoop: readonly C[] = [{ v: 0 }]
export function s2(f: F): void { for (const c of goneByLoop) f(c) }
const goneAssigned: C = { v: 0 }
export function s3(b: boolean): C { let c: C = { v: 1 }; if (b) { c = goneAssigned } return c }
const goneSpread: readonly C[] = [{ v: 0 }]
export function s5(): readonly C[] { return [...goneSpread] }
const goneCopied: N = { in: { v: 0 } }
export function s6(): N { return { ...goneCopied } }
const goneCaught: C = { v: 0 }
export function s7(f: F, g: () => void): void { try { g() } catch { f(goneCaught) } }
const goneInSwitch: C = { v: 0 }
export function s8(k: number): C { switch (k) { case 1: return goneInSwitch; default: return { v: 1 } } }
const goneAsVoid: C = { v: 0 }
export function s9(f: (g: () => void) => void): void { f(() => goneAsVoid) }
const goneInFunctions: C = { v: 0 }
export function s11(): readonly (() => C)[] { return [() => goneInFunctions] }
const held: C = { v: 0 }
const goneHolder: N = { in: held }
export function s10(): N { return goneHolder }

// Every use keeps it.
const keptRead: C = { v: 0 }
export function k1(): number { return keptRead.v }
const keptByHelper: C = { v: 0 }
function valueOf(c: C): number { return c.v }
export function k2(): number { return valueOf(keptByHelper) }
const keptByRecursion: C = { v: 0 }
function sink(c: C, n: number): number { return n === 0 ? c.v : sink(c, n - 1) }
export function k3(): number { return sink(keptByRecursion, 3) }
const keptByKnown: C = { v: 0 }
function applied(c: C, f: (c: C) => number): number { return f(c) }
export function k4(): number { return applied(keptByKnown, (c) => c.v) }
const keptByNamed: C = { v: 0 }
export function k5(): number { return applied(keptByNamed, valueOf) }
const keptByRelay: C = { v: 0 }
function relayed(c: C, g: (c: C) => number): number { return applied(c, g) }
export function k6(): number { return relayed(keptByRelay, (c) => c.v) }
const keptFiltered: readonly C[] = [{ v: 0 }]
export function k7(): number { return keptFiltered.filter((c) => c.v > 0).length }
const keptFolded: readonly C[] = [{ v: 0 }]
export function k8(): number { return keptFolded.reduce((n, c) => n + c.v, 0) }
const keptCompared: C = { v: 0 }
export function k9(): boolean { return keptCompared === undefined }
const keptAnswered: C = { v: 0 }
function same(c: C): C { return c }
export function k10(): number { return same(keptAnswered).v }
const keptWrapped: C = { v: 0 }
export function k11(): number { return wrap(keptWrapped).in.v }
const keptLater: C = { v: 0 }
export function k12(): number { const get = later(keptLater); return get().v }
const keptCopied: number[] = [1, 2]
export function k13(): readonly number[] { return [...keptCopied] }
const keptMapped: readonly C[] = [{ v: 0 }]
export function k14(): readonly number[] { return keptMapped.map((c) => c.v) }
const keptBeside: C = { v: 0 }
export function k15(f: F): number { const c: C = { v: keptBeside.v }; f(c); return keptBeside.v }
const keptInMap: ReadonlyMap<string, C> = new Map([["a", { v: 0 }]])
export function k16(): number { return keptInMap.get("a")?.v ?? 7 }
const keptInSlot: C = { v: 0 }
export function k17(f: () => void): number { const xs: C[] = []; xs.push(keptInSlot); f(); return xs.length }
const keptExtra: C = { v: 0 }
export function k19(f: F): void { applyTwo({ v: 1 }, keptExtra, (c) => { f(c) }) }
function inner(c: C, f: F): void { const k = (x: C): void => { f(x) }; k(c) }
const keptByInnerLiteral: C = { v: 0 }
export function k20(): void { inner(keptByInnerLiteral, () => {}) }
const keptFromHelper: C = { v: 0 }
function asks(f: (c: C) => number): number { return f(keptFromHelper) }
export function k21(): number { return asks((c) => c.v) }
const keptDate: Date = new Date(0)
export function k22(): Date { return new Date(keptDate) }
const keptTimes: C = { v: 0 }
export function k18(f: (n: number) => void): void { [1, 2].forEach((n) => { f(n + keptTimes.v) }) }

/** What a declaration builds, and reads when code outside can have written it. */
export function ownLater(): { readonly get: () => C; readonly now: () => number } { const c: C = { v: 1 }; return { get: later(c), now: () => c.v } }
export function ownWrapped(): { readonly n: N; readonly now: () => number } { const c: C = { v: 1 }; return { n: wrap(c), now: () => c.v } }
export function ownHandedLater(h: (g: () => C) => void, f: () => void): number { const c: C = { v: 1 }; h(later(c)); f(); return c.v }
export function ownInClosure(h: (g: () => C) => void, f: () => void): number { const c: C = { v: 1 }; h(() => c); f(); return c.v }
export function ownBoth(f: F, h: (g: () => C) => void, k: () => void): number { const c: C = { v: 1 }; f(c); h(later(c)); k(); return c.v }
export function ownKept(f: () => void): { readonly now: () => number } { const c: C = { v: 1 }; f(); return { now: () => valueOf(c) } }
export function ownKeptBeside(f: () => void): { readonly n: C; readonly now: () => number } { const c: C = { v: 1 }; const d: C = { v: c.v }; f(); return { n: d, now: () => c.v } }
/** A place in a function literal is another one at each call of it. */
export function gotByLiteral(f: () => C): number { const g = (): C => f(); const c = g(); const a = c.v; g(); return c.v - a }
export function gotOnce(f: () => C): number { const g = (): C => f(); const c = g(); return c.v }
export function onlyElse(o: C, b: boolean, f: () => void): number { if (b) { } else { f() } return o.v }

/** What a function hands to its function parameter leaves at each position, one it does not have itself included. */
const goneAtTwo: C = { v: 0 }
export function p1(f: (n: number, c: C) => void): void { f(1, goneAtTwo) }
const goneAtThree: C = { v: 0 }
export function p2(xs: readonly number[], f: (s: number, x: number, c: C) => number): number { return xs.reduce((s, x) => f(s, x, goneAtThree), 0) }
const goneAtTwoByHelper: C = { v: 0 }
function second(n: number, f: (n: number, c: C) => void): void { f(n, goneAtTwoByHelper) }
export function p3(f: (n: number, c: C) => void): void { second(1, f) }
const goneInFinally: C = { v: 0 }
export function p4(f: (n: number, c: C) => void): number { try { return 1 } finally { f(1, goneInFinally) } }
const keptAtTwo: C = { v: 0 }
function third(n: number, f: (n: number, c: C) => number): number { return f(n, keptAtTwo) }
export function p5(): number { return third(1, (n, c) => n + c.v) }
/** A spread that makes a new object, whose parts it shares. */
const goneMerged: C = { v: 0 }
export function p6(b: boolean): N { const n: N = { in: goneMerged }; return { ...n, ...(b ? { in: { v: 1 } } : {}) } }

/** The forms that bind a name to what the declaration builds. */
export function builtInLoop(): { readonly get: () => C; readonly now: () => number } | undefined { for (const c of [{ v: 1 }]) return { get: () => c, now: () => c.v }; return undefined }
export function builtInLoopByCall(h: (g: () => C) => void, f: () => void): number { let t = 0; for (const c of listed()) { h(() => c); f(); t += c.v } return t }
function listed(): readonly C[] { return [{ v: 1 }] }
export function builtInLoopKept(f: () => void): number { let t = 0; for (const c of [{ v: 1 }]) { f(); t += c.v } return t }
export function builtInPart(h: (g: () => C) => void, f: () => void): number { const { in: c } = { in: { v: 1 } }; h(() => c); f(); return c.v }
export function builtInTuple(h: (g: () => C) => void, f: () => void): number { const [c] = [{ v: 1 }]; h(() => c!); f(); return c!.v }
export function builtInReduce(h: (g: () => C) => void, f: () => void): number { const c = [1].reduce<C>((_, n) => ({ v: n }), { v: 0 }); h(() => c); f(); return c.v }
export function builtInFind(h: (g: () => C) => void, f: () => void): number { const c = [{ v: 1 }].find((x) => x.v > 0) ?? { v: 2 }; h(() => c); f(); return c.v }
export function builtInMap(h: (g: () => C) => void, f: () => void): number { const cs = [1].map((n): C => ({ v: n })); h(() => cs[0]!); f(); return cs[0]!.v }
export function builtInOr(o: C | undefined, h: (g: () => C) => void, f: () => void): number { const c = o ?? { v: 1 }; h(() => c); f(); return c.v }
export function builtByDefault(h: (g: () => C) => void, f: () => void, c: C = { v: 1 }): number { h(() => c); f(); return c.v }
export function builtLater(h: (g: () => C) => void, f: () => void): number { let c: C | undefined; c = { v: 1 }; const d = c; h(() => d); f(); return d.v }
export function builtForCallback(h: (g: () => C) => void, f: () => void): number { return [{ v: 1 }].reduce((n, c) => { h(() => c); f(); return n + c.v }, 0) }
/** What a member hands to a function the declaration was given, at any position. */
function toEach(cs: readonly C[], f: (c: C) => void): void { cs.forEach(f) }
export function builtToEach(h: (g: () => C) => void, f: () => void): number { const c: C = { v: 1 }; toEach([c], (x) => { h(() => x) }); f(); return c.v }
/** What a function literal builds is what its call answers. */
export function madeByLiteral(f: () => void): number { const mk = (): C => { const c: C = { v: 1 }; return c }; const d = mk(); f(); return d.v }
export function madeByLiteralGone(h: (g: () => C) => void, f: () => void): number { const mk = (): C => { const c: C = { v: 1 }; h(() => c); return c }; const d = mk(); f(); return d.v }
export function madeThenGone(h: (g: () => C) => void, f: () => void): number { const mk = (): C => { const c: C = { v: 1 }; return c }; const d = mk(); h(() => d); f(); return d.v }
export function madeByLiteralKept(h: (g: () => C) => void, f: () => void): number { const mk = (): C => { const c: C = { v: 1 }; try { return c } finally { h(later(c)) } }; const d = mk(); f(); return d.v }
export function builtInLoopAfter(f: () => void): { readonly n: number; readonly get: () => C } | undefined { f(); for (const c of [{ v: 1 }]) return { n: c.v, get: later(c) }; return undefined }
export function builtByOne(b: boolean, h: (g: () => C) => void, f: () => void): number { const a: C = { v: 0 }; let c = a; if (b) c = { v: 1 }; const d = c; h(() => d); f(); return d.v }
/** What code outside made has the entry of the call that got it, and no second one. */
export function gotGone(g: () => C, h: (g: () => C) => void, f: () => void): number { const c = g(); h(() => c); f(); return c.v }
export const ranGone = (e: Effect.Effect<C>, h: (g: () => C) => void, f: () => void): Effect.Effect<number> => Effect.gen(function* () { const c = yield* e; h(() => c); f(); return c.v })
