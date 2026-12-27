// Which property is a constant: a constant of the program, a boolean, no number (`-0` is of the type `0`), no `null`, none that is optional (T-P6-279).
const E = { X: "x", Y: "y" } as const
type S = { readonly k: typeof E.X; readonly n: number }
type B = { readonly ok: true; readonly n: number }
type N = { readonly c: 404; readonly n: number }
type Z = { readonly z: null; readonly n: number }
type O = { readonly k?: "a"; readonly n: number }
type R = { readonly k: "a" }
interface F { readonly k: "a"; readonly n: number }
interface Q { readonly k: "a"; readonly next: Q | null; readonly n: number }
type H = { readonly k: "a"; readonly a: number } | { readonly b: number }
const f = (x: F): number => x.k.length + x.n
const a = (n: number): { readonly k: "a"; readonly n: number } => ({ k: "a", n })
const h = (x: H): number => ("a" in x ? x.a + x.k.length : x.b)
const h2 = (x: H): number => ("k" in x ? x.a : x.b)
const h3 = (x: H): number => ("b" in x ? x.b : x.k.length + x.a)
const sum = (q: Q | null): number => (q === null ? 0 : q.n + q.k.length + sum(q.next))
export function m1(n: number): boolean { const s: S = { k: E.X, n }; return s.k === E.X && s.k === "x" as string }
export function m2(n: number): boolean { const b: B = { ok: true, n }; return b.ok }
export function m3(n: number): number { const b: N = { c: 404, n }; return b.c + b.n }
export function m4(n: number): boolean { const b: Z = { z: null, n }; return b.z === null }
export function m5(n: number): number { const b: O = n > 1 ? { k: "a", n } : { n }; return (b.k ?? "zzz").length }
export function m6(n: number): number { const b: R = { k: "a" }; return b.k.length + n }
export function m7(n: number): number { return f(a(n)) + f({ k: "a", n }) }
export function m9(n: number): number { return sum({ k: "a", n, next: { k: "a", n: 1, next: null } }) }
export function m10(n: number): number { return h({ k: "a", a: n }) + h({ b: 3 }) }
export function m11(n: number): number { return h2({ k: "a", a: n }) + h2({ b: 3 }) }
export function m12(n: number): number { return h3({ k: "a", a: n }) + h3({ b: 3 }) }
export function m13(n: number): number { const x: F = { k: "a", n }; const y: { readonly k: "a"; readonly n: number } = x; return y.k.length + y.n }
