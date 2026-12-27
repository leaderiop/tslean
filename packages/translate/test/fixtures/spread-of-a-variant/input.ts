// The spread of a record whose type says a constant (T-P6-341). Each function also runs in Node.
type A = { readonly _tag: "A"; readonly v: number }
type U = A | { readonly _tag: "B"; readonly v: number }
interface W { readonly _tag: "A"; readonly v: number; readonly w: number }
type B = { readonly ok: true; readonly v: number }
interface X { readonly ok: boolean; readonly v: number; readonly w?: number }
const tagOf = (u: U): string => u._tag
const len = (s: string): number => s.length * 10 + (s === "A" ? 1 : 0)
const isA = (u: U): u is A => u._tag === "A"
const K: A = { _tag: "A", v: 5 }
const mk = (v: number): A => ({ _tag: "A", v })
export function s1(v: number): number { const a: A = { _tag: "A", v }; const w: W = { ...a, w: 1 }; return len(w._tag + tagOf(a)) }
export function s2(v: number): number { const a: A = { _tag: "A", v }; const p = { ...a, z: 1 }; return len(p._tag) + len(tagOf(a)) }
export function s3(v: number): number { const a: A = { _tag: "A", v }; const p = { q: 1 }; const w = { ...a, ...p }; return len(w._tag) + w.q + w.v }
export function s4(v: number): boolean { const b: B = { ok: true, v }; const x: X = { ...b, w: 1 }; return x.ok }
export function s5(v: number): number { const p: { readonly v?: number } = v > 1 ? { v: 7 } : {}; const w: W = { ...K, ...p, w: 2 }; return len(w._tag) + w.v }
export function s6(v: number): number { const u: U = v > 1 ? { _tag: "A", v } : { _tag: "B", v }; if (!isA(u)) return 0; const w = { ...u, w: 1 }; return len(w._tag) + w.v }
export function s7(v: number): number { const w: W = { ...K, w: v }; const y: W = { ...w, ...mk(3) }; return len(y._tag) + y.v + y.w }
export function s8(v: number): number { const o: { readonly _tag?: "A"; readonly z?: number } = v > 1 ? { _tag: "A" } : { z: 1 }; const y = { ...K, ...o }; return len(y._tag) + (y.z ?? 0) }
export function s9(v: number): number { const y = { ...mk(v), ...(v > 1 ? { _tag: "B" as const } : {}) }; return len(y._tag) }
export function s10(v: number): boolean { const u: U = { ...mk(v), _tag: "B" }; return u._tag === "B" }
export function s11(v: number): number { const o: { readonly _tag?: string } = v > 1 ? { _tag: "zz" } : {}; const y = { ...o, ...mk(v) }; const z = { ...mk(v), ...o }; return len(y._tag) + len(z._tag) }
export function s12(v: number): number { const y: W = { ...(v > 1 ? { w: 1 } : { w: 2 }), ...mk(v) }; return len(y._tag) + y.w }
// Records with no tag, narrowed to two of three members where the union is expected: the value keeps every key (T-P6-349).
type When = { readonly date: string; readonly time: string } | { readonly date: string } | { readonly time: string }
const isDate = (x: When): x is { readonly date: string } => "date" in x
const timed = (x: When): boolean => "time" in x
const when = (n: number): When => (n > 1 ? { date: "d", time: "t" } : n > 0 ? { date: "d" } : { time: "t" })
export function s13(v: number): boolean { const x = when(v); return isDate(x) ? timed({ ...x }) : false }
const code = (x: When): number => ("date" in x ? x.date.length : 0) + ("time" in x ? x.time.length * 100 : 0)
const afterTest = (x: When): When => ("date" in x ? { ...x } : x)
const beside = (x: When): When => ("date" in x ? { ...x, date: "long" } : x)
const nested = (h: { readonly f: When }): When => ("date" in h.f ? { ...{ ...h.f } } : h.f)
export function s14(v: number): number { return code(afterTest(when(v))) }
export function s15(v: number): number { return code(beside(when(v))) }
export function s16(v: number): number { return code(nested({ f: when(v) })) }
type Three = { readonly a: number; readonly t: number } | { readonly b: number } | { readonly c: number }
const either = (x: Three, k: boolean): Three => ("a" in x ? x : { ...(k ? x : x) })
const one = (n: number): Three => either(n > 1 ? { a: n, t: 2 } : n > 0 ? { b: 3 } : { c: 4 }, n > 0)
export function s17(v: number): number { const x = one(v); return "a" in x ? x.a + x.t : "b" in x ? x.b * 100 : x.c * 1000 }
// A copy of a tagged union is the value, whichever its variant is.
export function s18(v: number): number { const u: U = v > 1 ? { _tag: "B", v } : { _tag: "A", v }; const y = { ...u }; return y._tag === "A" ? y.v + 10 : y.v + 20 }
// Once the tag of a union is tested, its variant is spread beside other properties.
type Two = { readonly a: "1"; readonly n: number } | { readonly a: "2"; readonly n: number; readonly s: string }
export function s19(v: number): number { const x: Two = v > 1 ? { a: "1", n: v } : { a: "2", n: v, s: "q" }; const s = x.a === "1" ? { ...x, n: 7 } : { ...x, s: "long" }; return s.a === "1" ? s.n : s.s.length }
