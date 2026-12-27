import type { Effect } from "effect"

export type F1 = (a: number) => string
export type F2 = (a: number, b: number) => string
export function call2(f: F2): string { return f(1, 2) }
export function plain(g: F1): string { const h: F2 = g; return h(1, 2) }
export function inField(g: F1): string { const r: { readonly f: F2 } = { f: g }; const f = r.f; return f(1, 2) }
export function fromField(r: { readonly f: F1 }): string { const q: { readonly f: F2 } = r; const f = q.f; return f(1, 2) }
export function inList(g: F1): string[] { const r: readonly F2[] = [g]; return r.map((f) => f(1, 2)) }
export function fromList(gs: readonly F1[]): string[] { const r: readonly F2[] = gs; return r.map((f) => f(1, 2)) }
export function answer(g: F1): F2 { return g }
export function answered(k: () => F1): string { const h: () => F2 = k; const f = h(); return f(1, 2) }
export function param(g: F1): string { return call2(g) }
export function paramOfParam(k: (f: F2) => string): string { const h: (f: F1) => string = k; return h((a) => String(a)) }
export function choice(c: boolean, g: F1): string { return call2(c ? g : (a, b) => String(a + b)) }
export function maybe(g: F1 | undefined): string { const h: F2 | undefined = g; return h === undefined ? "" : h(1, 2) }
export function fallback(g: F1 | undefined, k: F2): string { return call2(g ?? k) }
export function lib(xs: readonly number[], g: F1): string[] { return xs.map(g) }
export function libAll(xs: readonly number[], g: (a: number, i: number, all: readonly number[]) => string): string[] { return xs.map(g) }
export function sorts(xs: readonly number[], g: (a: number) => number): number[] { return [...xs].sort(g) }
export function enough(xs: readonly number[], g: (a: number, b: number) => number): number[] { return [...xs].sort(g) }
export function reduces(xs: readonly number[], g: (s: number, a: number) => number): number { return xs.reduce(g, 0) }
export function froms(xs: readonly number[], g: F1): string[] { return Array.from(xs, g) }
export function wrapped(xs: readonly number[], g: F1): string[] { return xs.map((a) => g(a)) }
export function replaces(s: string, g: (m: string) => string): string { return s.replace("a", g) }
export type Maker = (a: number) => F1
export function inAlias(m: Maker): F2 { return m(1) }
export function mapped(m: ReadonlyMap<string, F1>): ReadonlyMap<string, F2> { return m }
export function pair(p: readonly [F1, number]): readonly [F2, number] { return p }
export interface Tree { readonly f: F1; readonly kids: readonly Tree[] }
export interface Tree2 { readonly f: F2; readonly kids: readonly Tree2[] }
export function tree(t: Tree): Tree2 { return t }
export function built(g: F1): { readonly f: F2; readonly n: number } { return { f: g, n: 1 } }
export function builtPair(g: F1): readonly [F2, number] { return [g, 1] }
export function pairAsList(p: readonly [F1, F1]): readonly F2[] { return p }
export function inEffect(e: Effect.Effect<F1>): Effect.Effect<F2> { return e }
export function sortsMaybe(xs: readonly number[], g?: (a: number) => number): number[] { return [...xs].sort(g) }
export type T1 = { readonly t: "a"; readonly f: F1 } | { readonly t: "b"; readonly n: number }
export type T2 = { readonly t: "a"; readonly f: F2 } | { readonly t: "b"; readonly n: number }
export function inUnion(u: T1): T2 { return u }
export function besideText(u: string | { readonly f: F1 }): string | { readonly f: F2 } { return u }
export function inAnswer(xs: readonly number[], k: (n: number, i: number, all: readonly number[]) => F1): readonly F2[] { return xs.map<F2>(k) }
export function cast(g: F1): F2 { return g as F2 }
export function eitherField(g: F1 | undefined, k: F2): { readonly f: F2 } { return { f: g ?? k } }
export function spreadList(gs: readonly F1[]): readonly F2[] { return [...gs] }
export function chosenFrom(xs: readonly number[], c: boolean, g: F1, h: F2): string[] { return Array.from(xs, c ? g : h) }
export function eitherFrom(xs: readonly number[], g: F1 | undefined, h: F2): string[] { return Array.from(xs, g ?? h) }
export function chosenMap(xs: readonly number[], c: boolean, g: F1, h: F2): string[] { return xs.map(c ? g : h) }
export function knownArm(xs: readonly number[], c: boolean, g: F1): string[] { return Array.from(xs, c ? (a) => String(a) : g) }
// The instance of a generic body gives the function more than its type shows.
function callsTwo<F extends F2>(f: F): string { return f(1, 2) }
function callsThree<F extends (a: number, b: number, c: number) => string>(f: F): string { const k = (): string => f(1, 2, 3); return k() }
function callsNamed<F extends F2>(f: F): string { const h = f; return h(1, 2) }
export function instances(g: F1): string { return callsTwo(g) + callsThree(g) + callsNamed(g) }
function callsKnown<F extends F2>(f: F): string { const h = ((a: number) => String(a)) as F; return h(1, 2) }
export function instanceKnown(g: F1): string { return callsKnown(g) }
type FR = (...a: readonly number[]) => string
function callsPacked<F extends FR>(f: F): string { return f(1, 2) }
export function instancePacked(g: F1): string { return callsPacked(g) }
function callsSpread<F extends FR>(f: F, xs: readonly number[]): string { return f(1, ...xs) }
export function instanceSpread(g: F1, xs: readonly number[]): string { return callsSpread(g, xs) }
function callsPackedOne<F extends FR>(f: F): string { return f(1) }
export function instancePackedOne(g: F1): string { return callsPackedOne(g) }
function callsEnough<F extends F2>(f: F): string { return f(1, 2) }
export function instanceEnough(g: F2): string { return callsEnough(g) }
// Nothing to state: the type shows all that is given, or the body is in the program.
export function known(): string { const p: F1 = (a) => String(a); return call2(p) }
export function knownBuilt(): { readonly f: F2; readonly n: number } { return { f: (a) => String(a), n: 1 } }
export function knownList(xs: readonly number[]): number[] { const one: (a: number) => number = (a) => a + 1; return xs.map(one) }
export function same(g: F2): F2 { return g }
export function knownPair(): readonly [F2, number] { return [(a) => String(a), 1] }
// A rest list that a type hides, where a function of such a type is given more.
export const count = (...a: readonly number[]): number => a.length
type N1 = (a: number) => number
type N2 = (a: number, b: number) => number
function apply(f: N1): number { const g = f; return g(1) }
export function hidParam(): number { return apply(count) }
export function hidResult(): N1 { return count }
export function hidField(): { readonly f: N1 } { return { f: count } }
export function hidList(): readonly N1[] { return [count] }
export function hidLet(c: boolean): number { let f: N1 = count; if (c) f = (a) => a; return f(1) }
export function hidChoice(c: boolean): number { const f: N1 = c ? count : (a) => a; return f(1) }
export function hidIn(k: () => typeof count): () => N1 { return k }
export function hidWide(c: boolean): N2 { return c ? count : (a) => a }
export function hidGiven(g: (...a: readonly number[]) => number): N1 { return g }
