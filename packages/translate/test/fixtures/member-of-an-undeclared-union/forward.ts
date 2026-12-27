// The members `A`, `B` and `Box<number>` of unions that no alias declares, each read before and after a function has its union.
type A = { readonly k: "a"; readonly n: number }
type B = { readonly k: "b"; readonly s: string }
type Box<T> = { readonly k: "box"; readonly v: T }
const held: A = { k: "a", n: 4 }
function make(n: number): A { return { k: "a", n } }
function before(x: A): number { return x.n }
function asResult(n: number): A | { readonly k: "none" } { return n > 1 ? make(n) : { k: "none" } }
function after(x: A): number { return x.n + x.k.length }
function asParameter(x: B | A): number { return x.k === "a" ? before(x) : x.s.length }
function text(n: number): B { return { k: "b", s: String(n) } }
function inferred(n: number) { if (n > 1) return make(n); return text(n) }
function box(n: number): Box<number> { return { k: "box", v: n } }
function boxed(n: number): Box<number> | { readonly k: "empty" } | null { return n > 2 ? box(n) : n > 1 ? null : { k: "empty" } }
function unbox<T>(x: Box<T>): T { return x.v }
export function result(n: number): number { const v = asResult(n); return v.k === "a" ? before(v) + after(v) : after(make(3)) }
export function parameter(n: number): number { return asParameter(make(n)) + asParameter(text(n)) }
export function local(n: number): number { const v: A | B = n > 1 ? make(n) : text(n); return v.k === "a" ? after(v) : v.s.length }
export function constant(n: number): number { return asParameter(held) + after(held) + n }
export function noAnnotation(n: number): number { const v = inferred(n); return v.k === "a" ? after(v) : v.s.length }
export function joined(n: number): number { const v = (n > 1 ? make(n) : undefined) ?? text(n); return v.k === "a" ? after(v) : v.s.length }
export function list(n: number): number { const xs: readonly A[] = [make(n), held]; const us: readonly (A | B)[] = xs; return us.map(asParameter).reduce((a, b) => a + b, 0) }
export function callback(n: number): number { return [n, 1].map(make).map(after).reduce((a, b) => a + b, 0) }
export function field(n: number): number { const h: { readonly u: A | B; readonly a: A } = { u: text(n), a: make(n) }; return asParameter(h.u) + asParameter(h.a) + after(h.a) }
export function generic(n: number): number { const v = boxed(n); return v === null ? -1 : v.k === "box" ? unbox(v) : unbox(box(3)) }
export function tag(n: number): boolean { return make(n).k === "a" && box(n).k === "box" }
