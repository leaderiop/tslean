// T-P6-298: which optional field of records with no tag may hold `undefined`, by the marker of T-P6-277, and where the marker is
// believed. Each claim is about a key of its own, since a claim about a key is one about every field of that name.
import { tightened, type LooseM } from "./other.ts"

type U = { readonly a: number } | { readonly b: string }
type Exact = { readonly a: number; readonly b?: string }
type Loose = { readonly a: number; readonly b?: string | undefined }
type R = { readonly n: number }
type V = { readonly a: number; readonly c?: string | undefined } | { readonly b: string }
type W = { readonly a: number; readonly d?: string } | { readonly b: string }
type ThreeC = { readonly a: number } | { readonly b: string } | { readonly c: string }
type ThreeD = { readonly a: number } | { readonly b: string } | { readonly d: string }

// --- A key of one union, at another.
export function lost(v: V): boolean { const t: ThreeC = v; return "c" in t }
export function lostInList(vs: readonly V[]): readonly ThreeC[] { return vs }
export function lostInResult(f: () => V): () => ThreeC { return f }
export function between(v: W): boolean { const t: ThreeD = v; return "d" in t }

// --- An exact optional field, at the union.
export function param(w: Exact): U { return w }
export function local(k: boolean): U { const w: Exact = k ? { a: 0, b: "x" } : { a: 0 }; return w }
export function element(ws: readonly Exact[]): readonly U[] { return ws }
export function inField(h: { readonly o: Exact }): { readonly o: U } { return h }
export function ofRecord(w: { readonly a: number; readonly r?: R }): { readonly a: number } | { readonly r: R } { return w }
export function copied(w: Exact): U { return { ...w, a: 1 } }
export function loose(w: Loose): U { return w }

// --- A slot that says `undefined` takes it, and no `null`.
export function marked(s: string | undefined): V { return { a: 0, c: s } }
export function markedByName(s: string | undefined): V { const w = { a: 0, c: s }; return w }
export function nullAtMarked(): V { const w: { readonly a: number; readonly c: null; readonly b: string } = { a: 0, c: null, b: "s" }; return w }

// --- A claim that the key is absent or has a value, which nothing checks.
type L1 = { readonly a: number; readonly p1?: string | undefined }
type E1 = { readonly a: number; readonly p1?: string }
export function castInPlace(x: L1): { readonly a: number } | { readonly p1: string } { return x as E1 }
type L2 = { readonly a: number; readonly p2?: string | undefined }
type E2 = { readonly a: number; readonly p2?: string }
export function castName(x: L2): { readonly a: number } | { readonly p2: string } { const w = x as E2; return w }
type L3 = { readonly a: number; readonly p3?: string | undefined }
type E3 = { readonly a: number; readonly p3?: string }
function is3(x: L3): x is E3 { return x.a === 0 }
export function predicate(x: L3): { readonly a: number } | { readonly p3: string } { if (!is3(x)) return { a: 1 }; const y = x; return y }
type L4 = { readonly a: number; readonly p4?: string | undefined }
type E4 = { readonly a: number; readonly p4?: string }
function is4(x: L4): x is E4 { return x.a === 0 }
export function filtered(xs: readonly L4[]): readonly ({ readonly a: number } | { readonly p4: string })[] { const ys = xs.filter(is4); return ys }
type L5 = { readonly a: number; readonly p5?: string | undefined }
type E5 = { readonly a: number; readonly p5?: string }
function is5(x: { readonly o: L5 }): x is { readonly o: E5 } { return x.o.a === 0 }
export function predicateOfHolder(h: { readonly o: L5 }): { readonly a: number } | { readonly p5: string } { return is5(h) ? h.o : { a: 1 } }
interface M6 { m(x: { readonly a: number; readonly p6?: string | undefined }): number }
type E6 = { readonly a: number; readonly p6?: string }
type U6 = { readonly a: number } | { readonly p6: string }
export function methodParameter(g: { m(x: E6): number }): M6 { return g }
export function afterMethodParameter(w: E6): U6 { return w }
export function claimedElsewhere(x: LooseM): { readonly a: number } | { readonly m: string } { return tightened(x) }
type L7 = { readonly a: number; readonly p7?: unknown }
type E7 = { readonly a: number; readonly p7?: string }
function is7(x: L7): x is E7 { return x.a === 0 }
export function ofUnknown(x: L7): { readonly a: number } | { readonly p7: string } { if (!is7(x)) return { a: 1 }; const y = x; return y }
type E8 = { readonly a: number; readonly p8?: string }
export function castOfRequired(x: { readonly a: number; readonly p8: string | undefined }): { readonly a: number } | { readonly p8: string } { const w = x as E8; return w }

// --- The same claim at the union itself.
type LL = { readonly a?: number; readonly b?: string | undefined }
function isU(x: LL): x is U { return x.a === 0 }
function isUs(xs: readonly LL[]): xs is readonly U[] { return xs.length === 0 }
function isHolder(h: { readonly o: LL | string }): h is { readonly o: U } { return typeof h.o !== "string" }
function isOfText(x: LL | string): x is U { return typeof x !== "string" }
export function readAtUnion(x: LL): U { return isU(x) ? x : { a: 1 } }
export function filteredAtUnion(xs: readonly LL[]): readonly U[] { return xs.filter(isU) }
export function foundAtUnion(xs: readonly LL[]): U | undefined { return xs.find(isU) }
export function listAtUnion(xs: readonly LL[]): readonly U[] { return isUs(xs) ? xs : [] }
export function holderAtUnion(h: { readonly o: LL | string }): U { return isHolder(h) ? h.o : { a: 1 } }
export function besideText(x: LL | string): U { return isOfText(x) ? x : { a: 1 } }
export function builtInCallback(xs: readonly LL[]): readonly U[] { return xs.map((x): U => (x.b === undefined ? { a: 0 } : { b: x.b })) }
type E9 = { readonly a: number; readonly p9?: string }
function is9(h: { readonly o: unknown }): h is { readonly o: E9 } { return h.o !== null }
export function fieldOfUnknown(h: { readonly o: unknown }): { readonly a: number } | { readonly p9: string } { return is9(h) ? h.o : { a: 1 } }

// --- A predicate that narrows the union to one of its members says nothing of a key without a value.
type A = { readonly a: number }
function isA(u: U): u is A { return "a" in u }
export function memberFiltered(us: readonly U[]): readonly A[] { return us.filter(isA) }
export function memberFound(us: readonly U[]): number { const x = us.find(isA); return x === undefined ? 0 : x.a }
