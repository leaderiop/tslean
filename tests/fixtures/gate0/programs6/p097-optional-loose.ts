// an optional key that holds undefined (plain `strict`)
interface Opts { readonly a?: number; readonly b?: string }
const DEF = { a: 1, b: "d" }
export function merge(o: Opts): string { const r = { ...DEF, ...o }; return typeof r.a + typeof r.b }
export function mergeText(o: Opts): string { const r = { a: 1, ...o }; return `${r.a}` }
export function runMerge(): string { return merge({ a: undefined }) }
export function runIn(): string { const r = { ...DEF, ...{ a: undefined } }; return typeof r.a }
export function typed(o: Opts): string { const r: { readonly a: number; readonly b: string } = { ...DEF, ...o }; return `${r.a === undefined}` }
export function dfl({ a = 5 }: Opts): number { return a }
export function part(p: Partial<{ readonly x: number }>): string { const r = { x: 0, ...p }; return typeof r.x }
export function runPart(): string { return part({ x: undefined }) }
export function req(o: Opts): string { const r = { a: 1, b: "q", ...o }; const f = (x: { readonly a: number; readonly b: string }): string => typeof x.a; return f(r) }
export function cond(o: Opts, b: boolean): string { const r = { a: 1, ...(b ? o : {}) }; return typeof r.a }
export function condAnd(n: number, b: boolean): string { const r = { n, ...(b && { m: 1 }) }; return typeof r.m }
export function twice(o: Opts, p: Opts): string { const r = { ...o, ...p }; return typeof r.a }
