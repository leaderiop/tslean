// tags of several kinds
type B = { readonly ok: true; readonly v: number } | { readonly ok: false; readonly e: string }
type N = { readonly k: 0; readonly a: number } | { readonly k: 1; readonly b: string }
type U = { readonly t: undefined; readonly a: number } | { readonly t: string; readonly b: number }
type M = { readonly kind: "a"; readonly n: number } | { readonly kind: "b" | "c"; readonly s: string }
type Two = { readonly p: "x"; readonly q: 1; readonly r: number } | { readonly p: "x"; readonly q: 2; readonly s: string } | { readonly p: "y"; readonly q: 1; readonly w: boolean }
export function b(x: B): string { return x.ok ? String(x.v) : x.e }
export function n(x: N): string { switch (x.k) { case 0: return String(x.a); case 1: return x.b } }
export function u(x: U): number { return x.t === undefined ? x.a : x.b }
export function m(x: M): string { return x.kind === "a" ? `${x.n}` : `${x.kind}${x.s}` }
export function two(x: Two): string { if (x.p === "y") return `${x.w}`; return x.q === 1 ? `${x.r}` : x.s }
export function mk(ok: boolean): B { return ok ? { ok, v: 1 } : { ok, e: "no" } }
export function flip(x: B): string { const y: B = x.ok ? { ok: false, e: `${x.v}` } : { ok: true, v: x.e.length }; return JSON.stringify(y) }
export function keys(x: B): string { return Object.keys(x).join() }
export function runKeys(): string { return keys({ v: 1, ok: true }) + keys({ ok: false, e: "" }) }
export function jsonM(x: M): string { return JSON.stringify(x) }
export function tagOnly(x: M): string { const { kind } = x; return kind }
export function wider(k: "a" | "b"): string { const s: string = k; return s + k.length }
