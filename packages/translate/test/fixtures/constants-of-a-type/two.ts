// Records of two constants: each is read, whichever tells the union of the value apart (T-P6-279, T-P6-398).
type M = { readonly code: "1"; readonly kind: "2"; readonly n: number }
type U = M | { readonly code: "x"; readonly kind: "y"; readonly s: string }
type V = M | { readonly kind: "3"; readonly t: boolean }
type C = { readonly code: "1"; readonly z: number } | { readonly code: "9" }
const mk = (n: number): M => ({ code: "1", kind: "2", n })
const len = (s: string): number => s.length * 10 + (s === "2" ? 1 : 0) + (s === "1" ? 2 : 0)
const u = (x: U): number => (x.kind === "2" ? x.n + len(x.code) : x.s.length)
const u2 = (x: U): number => (x.code === "1" ? x.n + len(x.kind) : x.s.length)
const v = (x: V): number => (x.kind === "2" ? x.n + len(x.code) : 5)
const w = (x: V): number => { switch (x.kind) { case "2": return u(x); case "3": return x.t ? 1 : 2 } }
const conv = (x: V): U => (x.kind === "2" ? x : { code: "x", kind: "y", s: "abc" })
export function t1(n: number): number { return u(mk(n)) }
export function t2(n: number): number { return v(mk(n)) }
export function t3(n: number): number { return w(mk(n)) + w({ kind: "3", t: true }) }
export function t4(n: number): number { return u(conv(n > 1 ? mk(n) : { kind: "3", t: false })) }
export function t5(n: number): number { const m = mk(n); return len(m.code) + len(m.kind) + m.n }
export function t6(n: number): number { return u2(mk(n)) + u2({ code: "x", kind: "y", s: "q" }) }
export function t7(n: number): number { const m = { ...mk(n), n: 9 }; return u(m) + v(m) }
export function t8(n: number): boolean { const x: C = { ...mk(n), z: 1 }; return x.code === "1" }
export function t9(n: number): number { const x: { readonly code: string; readonly n: number } = mk(n); return x.code.length + x.n }
export function t10(n: number): number { const xs: V[] = [mk(n), { kind: "3", t: true }]; return xs.map(v).reduce((a, b) => a + b, 0) }
// The second constant of a union, read of the union itself: also through an option, in a test, a `switch` and a destructuring.
const o = (n: number): U | undefined => (n > 0 ? (n > 1 ? mk(n) : { code: "x", kind: "y", s: "q" }) : undefined)
const e = (n: number): U | undefined | null => (n === 0 ? null : o(n))
const whole = (n: number): U => o(n) ?? { code: "x", kind: "y", s: "" }
export function s1(n: number): boolean { return o(n)?.code === "1" }
export function s2(n: number): number { return len(o(n)?.code ?? "none") }
export function s3(n: number): number { const x = whole(n); return x.code === "1" ? x.n : x.s.length }
export function s4(n: number): number { const x = e(n); return x?.code === "1" ? x.n : 7 }
export function s5(n: number): number { const x = whole(n); switch (x.code) { case "1": return x.n; case "x": return 9 } }
export function s6(n: number): number { const { code } = whole(n); return len(code) }
export function s7(n: number): boolean { return [whole(n), whole(0)].some((x) => x.code === "1") }
export function s8(n: number): number { const x = whole(n); const is = (q: U): q is M => q.code === "1"; return is(x) ? len(x.code) + x.n : len(x.code) }
export function s9(n: number): boolean { return (n > 1 ? whole(n) : mk(n)).code === "1" }
