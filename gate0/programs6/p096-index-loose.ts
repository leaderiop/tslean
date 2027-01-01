// index access that the type calls a value (plain `strict`)
export function first(xs: readonly number[]): string { return typeof xs[0] }
export function past(): string { const a = [1]; return typeof a[5] }
export function pastText(): string { const a = ["x"]; return `${a[3]}` }
export function isU(xs: readonly number[], i: number): boolean { const x = xs[i]; return x === undefined }
export function dict(d: Readonly<Record<string, number>>, k: string): string { return typeof d[k] }
export function dictLit(): string { const d: Record<string, number> = { a: 1 }; const v = d["zz"]; return typeof v }
export function dictNn(d: Readonly<Record<string, number>>): number { return d["a"] ?? 5 }
export function str(s: string): string { return typeof s[0] }
export function strEq(s: string): boolean { return s[0] === undefined }
export function destr(xs: readonly number[]): string { const [a, b] = xs; return typeof a + typeof b }
export function dflt(xs: readonly number[]): number { const [a = 4] = xs; return a }
export function rec(rs: readonly { readonly n: number }[]): string { const r = rs[0]; return r === undefined ? "u" : "r" }
export function recTyp(rs: readonly { readonly n: number }[]): string { return typeof rs[0] }
export function sum(xs: readonly number[]): number { let s = 0; for (let i = 0; i <= xs.length; i++) s += xs[i] ?? 100; return s }
export function add(xs: readonly number[]): string { const r = xs[0] + 1; return `${r}` }
export function tern(xs: readonly string[]): string { return xs[0] ? "t" : "f" }
export function lastOne(xs: readonly string[]): string { const l = xs[xs.length - 1]; return `[${l}]` }
export function matchG(s: string): string { const m = /^(a)|(b)/.exec(s); return m ? typeof m[2] : "no" }
export function split(s: string): string { const [a, b] = s.split("="); return typeof b + a }
export function mapRec(d: Readonly<Record<string, { readonly n: number }>>, k: string): string { const r = d[k]; return r ? "r" : "u" }
export function wrap(xs: readonly number[]): string { const o = { v: xs[0] }; return typeof o.v }
export function list2(xs: readonly number[]): number { const l: readonly number[] = [xs[0], xs[1]]; return l.filter((x) => x === undefined).length }
export function pass(xs: readonly number[]): string { const f = (x: number): string => typeof x; return f(xs[0]) }
