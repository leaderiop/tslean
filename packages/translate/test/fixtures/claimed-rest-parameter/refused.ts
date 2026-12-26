/** T-P6-255: each exported function uses a function in the way a type predicate, a cast or the type of a constant says that it is called,
 * and its declaration says another one: a rest list where it takes one list, or the reverse. The two have one Lean type, so nothing but
 * the refusal tells them apart. `kept` is emitted beside them. */
import { Effect } from "effect"
type L = (xs: readonly unknown[]) => number
type R = (...xs: readonly unknown[]) => number
type Pair = (a: number, xs: readonly unknown[]) => number
type PairRest = (a: number, ...xs: readonly unknown[]) => number
const isPairRest = (f: Pair, n: number): f is PairRest => n > 1
interface Z { readonly length: number }
type ZL = (xs: readonly Z[]) => number
type ZR = (...xs: readonly Z[]) => number
interface HoldsL { readonly f: ZL; readonly v: number }
interface HoldsR { readonly f: ZR; readonly v: number }
interface In { readonly v: number; readonly in: { readonly f: ZL } }
interface InR { readonly v: number; readonly in: { readonly f: ZR } }
interface Rec { readonly f: ZL; readonly next: Rec | null }
interface RecR { readonly f: ZR; readonly next: RecR | null }
type U = { readonly _tag: "A"; readonly f: ZL } | { readonly _tag: "B"; readonly n: number }
type UR = { readonly _tag: "A"; readonly f: ZR } | { readonly _tag: "B"; readonly n: number }
type V = { readonly _tag: "A"; readonly h: ZL } | { readonly _tag: "B"; readonly n: number }
type E = Effect.Effect<ZL>
type ER = Effect.Effect<ZR>
const isR = (f: L, n: number): f is R => n > 1
const isZR = (f: ZL, n: number): f is ZR => n > 1
const areZR = (fs: readonly ZL[], n: number): fs is readonly ZR[] => n > 1
const isER = (e: E, n: number): e is ER => n > 1
const areER = (es: readonly E[], n: number): es is readonly ER[] => n > 1
function assertR(f: L, n: number): asserts f is R { if (n < 2) throw new Error("no") }
const takesR = (f: R): number => f(1, 2)
const takesZR = (f: ZR): number => f({ length: 5 }, { length: 6 })
const takesTagged = (a: { readonly _tag: "A"; readonly h: ZR }): number => takesZR(a.h)
const topList: L = (xs) => xs.length
const topZ: ZL = (xs) => xs.length
const topOne: R = (x) => (typeof x === "number" ? 1 : 2)
const topNone: L = () => 3
export function kept(n: number): number { const f: L = (xs) => xs.length; if (n > 1) return f([1, 2]); return 0 }
// The function itself, called with other arguments than one list.
export function local(n: number): number { const f: L = (xs) => xs.length; if (isR(f, n)) return f(1, 2); return 0 }
export function none(n: number): number { const f: L = (xs) => xs.length; if (isR(f, n)) return f(); return 0 }
export function listAndMore(n: number): number { const f: L = (xs) => xs.length; if (isR(f, n)) return f([1, 2, 3], 4); return 0 }
export function spread(n: number, ys: readonly number[]): number { const f: L = (xs) => xs.length; if (isR(f, n)) return f(...ys); return 0 }
export function option(n: number, some: boolean): number { const f: L | undefined = some ? (xs) => xs.length : undefined; const is = (a: L | undefined): a is R | undefined => n > 1; if (is(f)) return f === undefined ? 0 : f(1, 2); return 0 }
export function chained(n: number, f: L | undefined): number { const is = (a: L | undefined): a is R | undefined => n > 1; if (is(f)) return f?.(1, 2) ?? 0; return 0 }
export function constant(n: number): number { if (isR(topList, n)) return topList(1, 2); return 0 }
export function asserted(n: number): number { const f: L = (xs) => xs.length; assertR(f, n); return f(1, 2) }
export function closure(n: number, f: ZL): number { if (isZR(f, n)) { const o = (): number => f({ length: 5 }, { length: 6 }); return o() } return 0 }
export function pairTwo(n: number): number { const f: Pair = (a, xs) => a + xs.length; return isPairRest(f, n) ? f(1, 3, 4) : 0 }
export function pairOne(n: number): number { const f: Pair = (a, xs) => a; return isPairRest(f, n) ? f(1) : 0 }
// Named, passed on, returned, stored.
export function named(n: number): number { const f: L = (xs) => xs.length; if (isR(f, n)) { const g = f; return g(1, 2) } return 0 }
export function passed(n: number): number { const f: L = (xs) => xs.length; return isR(f, n) ? takesR(f) : 0 }
export function assigned(n: number, f: ZL): number { let g: ZR = (..._) => 0; if (isZR(f, n)) g = f; return g({ length: 5 }, { length: 6 }) }
export function conditional(n: number, f: ZL, h: ZR): number { if (isZR(f, n)) { const g = n > 2 ? f : h; return g({ length: 5 }, { length: 6 }) } return 0 }
export function built(n: number, f: ZL): number { if (isZR(f, n)) { const o = { f }; const g = o.f; return g({ length: 5 }, { length: 6 }) } return 0 }
export function listed(n: number, f: ZL): number { if (isZR(f, n)) { const o = [f]; const g = o[0]; return g === undefined ? 0 : g({ length: 5 }, { length: 6 }) } return 0 }
export function returned(n: number, f: ZL): ZR | null { return isZR(f, n) ? f : null }
export function closureGiven(n: number, f: ZL): number { if (isZR(f, n)) { const o = () => f; const g = o(); return g({ length: 5 }, { length: 6 }) } return 0 }
export function logic(n: number, f: ZL | undefined, h: ZR): number { const i = (a: ZL | undefined): a is ZR | undefined => n > 1; if (i(f)) { const g = f ?? h; return g({ length: 5 }, { length: 6 }) } return 0 }
export function constantNamed(n: number): number { if (isZR(topZ, n)) { const g = topZ; return g({ length: 5 }, { length: 6 }) } return 0 }
export function constantPassed(n: number): number { return isZR(topZ, n) ? takesZR(topZ) : 0 }
// Inside a list, a tuple, a map, a record, a tagged union, a union of kinds, the result of a function and a computation.
export function each(n: number, xs: readonly ZL[]): number { let t = 0; if (areZR(xs, n)) for (const g of xs) t += g({ length: 5 }, { length: 6 }); return t }
export function mapped(n: number, xs: readonly ZL[]): number { return areZR(xs, n) ? xs.map((g) => g({ length: 5 }, { length: 6 })).length : 0 }
export function filtered(n: number, xs: readonly ZL[]): number { const is = (f: ZL): f is ZR => n > 1; const ys = xs.filter(is); const g = ys[0]; return g === undefined ? 0 : g({ length: 5 }, { length: 6 }) }
export function found(n: number, xs: readonly ZL[]): number { const is = (f: ZL): f is ZR => n > 1; const g = xs.find(is); return g === undefined ? 0 : g({ length: 5 }, { length: 6 }) }
export function element(n: number): number { const xs: readonly L[] = [(x) => x.length]; const all = (a: readonly L[]): a is readonly R[] => n > 1; if (all(xs)) { const g = xs[0]; return g === undefined ? 0 : g(1, 2) } return 0 }
export function tuple(n: number): number { const h: readonly [L, number] = [(x) => x.length, 1]; const is = (a: readonly [L, number]): a is readonly [R, number] => n > 1; if (is(h)) { const g = h[0]; return g(1, 2) } return 0 }
export function entry(n: number, h: ReadonlyMap<string, ZL>): number { const is = (a: ReadonlyMap<string, ZL>): a is ReadonlyMap<string, ZR> => n > 1; if (is(h)) { const g = h.get("a"); return g === undefined ? 0 : g({ length: 5 }, { length: 6 }) } return 0 }
export function field(n: number): number { const h: HoldsL = { f: (x) => x.length, v: 1 }; const is = (a: HoldsL): a is HoldsR => n > 1; if (is(h)) { const g = h.f; return g({ length: 5 }, { length: 6 }) } return 0 }
export function fieldAdded(n: number): number { const h: HoldsL = { f: (x) => x.length, v: 1 }; const is = (a: HoldsL): a is HoldsR & { readonly z: number } => n > 1; if (is(h)) { const g = h.f; return g({ length: 5 }, { length: 6 }) } return 0 }
export function fieldAddedListed(n: number, h: HoldsL): number { const is = (a: HoldsL): a is HoldsR & { readonly z: number } => n > 1; if (is(h)) { const hs = [h]; return hs.length } return 0 }
export function inner(n: number, p: In): number { const i = (a: In): a is InR => n > 1; if (i(p)) { return takesZR(p.in.f) } return 0 }
export function innerNamed(n: number, p: In): number { const i = (a: In): a is InR => n > 1; if (i(p)) { const q = p.in; return takesZR(q.f) } return 0 }
export function destructured(n: number, p: In): number { const i = (a: In): a is InR => n > 1; if (i(p)) { const { in: { f } } = p; return f({ length: 5 }, { length: 6 }) } return 0 }
export function recursive(n: number, p: Rec): number { const i = (a: Rec): a is RecR => n > 1; if (i(p)) { const q = p.next; return q === null ? 0 : takesZR(q.f) } return 0 }
export function union(n: number, u: U): number { const is = (a: U): a is UR => n > 1; if (is(u) && u._tag === "A") { const g = u.f; return g({ length: 5 }, { length: 6 }) } return 0 }
export function unionMember(n: number, u: U): number { const is = (a: U): a is Extract<UR, { readonly _tag: "A" }> => n > 1; if (is(u)) { const g = u.f; return g({ length: 5 }, { length: 6 }) } return 0 }
export function unionRecord(n: number, u: V): number { const is = (a: V): a is { readonly _tag: "A"; readonly h: ZR } => n > 1; if (is(u)) { const g = u.h; return g({ length: 5 }, { length: 6 }) } return 0 }
export function unionRecordPassed(n: number, u: V): number { const is = (a: V): a is { readonly _tag: "A"; readonly h: ZR } => n > 1; return is(u) ? takesTagged(u) : 0 }
export function unionAdded(n: number, u: U): number { const is = (a: U): a is { readonly _tag: "A"; readonly f: ZR; readonly z: number } => n > 1; if (is(u)) { const g = u.f; return g({ length: 5 }, { length: 6 }) } return 0 }
export function kinds(n: number, h: boolean | HoldsL): number { const is = (a: boolean | HoldsL): a is boolean | HoldsR => n > 1; if (is(h) && typeof h !== "boolean") { const g = h.f; return g({ length: 5 }, { length: 6 }) } return 0 }
export function result(n: number): number { const f = (): L => (xs) => xs.length; const is = (a: () => L): a is () => R => n > 1; if (is(f)) { const g = f(); return g(1, 2) } return 0 }
export function effectMapped(n: number, e: E): Effect.Effect<number> { return isER(e, n) ? Effect.map(e, (g) => takesZR(g)) : Effect.succeed(0) }
export function effectRun(n: number, e: E): Effect.Effect<number> { return Effect.gen(function* () { if (isER(e, n)) { const g = yield* e; return takesZR(g) } return 0 }) }
export function effectReturned(n: number, e: E): ER | null { return isER(e, n) ? e : null }
export function effects(n: number, es: readonly E[]): readonly ER[] { return areER(es, n) ? es : [] }
export function effectMade(n: number, f: ZL): ER | null { return isZR(f, n) ? Effect.succeed(f) : null }
// A parameter that takes a rest function, claimed to take one that takes a list: the claim the other way round.
export function parameter(n: number): number { const k: (f: R) => number = (f) => f(1, 2); const is = (a: (f: R) => number): a is (f: L) => number => n > 1; const r: L = (xs) => xs.length; return is(k) ? k(r) : 0 }
export function parameterNamed(n: number): number { const k: (f: R) => number = (f) => f(1, 2); const is = (a: (f: R) => number): a is (f: L) => number => n > 1; const r: L = (xs) => xs.length; if (is(k)) { const j = k; return j(r) } return 0 }
// A cast.
export function cast(): number { const f: ZL = (xs) => xs.length; const g = f as ZR; return g({ length: 5 }, { length: 6 }) }
// A constant whose initialiser takes other parameters than its type says.
export function oneGivenTwo(n: number): number { return topOne(1, 2) + n }
export function onePassed(n: number): number { return takesR(topOne) + n }
export function noneGiven(n: number): number { return topNone([1, 2]) + n }
