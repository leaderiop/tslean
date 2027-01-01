/** Each function reads something of its caller after code of the caller has run. Each must have `a:unwritten.<name>` or be refused. */
type L = readonly number[]
type F = () => void
type In = { readonly in: { readonly n: number }; readonly l: L }
const run = (f: F): void => { f() }
const len = (a: L): number => a.length
const twice = (a: L, f: F): number => { f(); return a.length }
export function u01(a: L, f: F): number { run(f); return a.length }
export function u02(a: L, f: F): number { f(); return len(a) }
export function u03(a: L, f: F): number { return twice(a, f) }
export function u04(a: L): () => number { return () => a.length }
export function u05(a: L): (n: number) => boolean { return (n) => a.includes(n) }
export function u06(a: L, f: () => number): number { return f() + a.length }
export function u07(a: L, f: () => number): string { return `${f()}${a.length}` }
export function u08(a: L, f: () => boolean): boolean { return f() && a.length === 0 }
export function u09(a: L, f: F): number { let s = 0; for (let i = 0; i < 3; i++) { s += a.length; f() } return s }
export function u10(a: L, f: F): number { let i = 0; while (i < a.length && i < 9) { f(); i++ } return i }
export function u11(o: In, f: F): number { const c = { ...o }; f(); return c.in.n }
export function u12(o: In, f: F): number { const b = o.in; f(); return b.n }
export function u13(o: In, f: F): number { const { l } = o; f(); return l.length }
export function u14(a: L, f: F): L { f(); return a }
export function u15(a: L, f: F): L { f(); return [...a, 1] }
export function u16(a: L, f: (x: number, y: number) => number): number { return a.reduce(f, 0) + a.length }
export function u17(a: L, f: (x: number) => boolean): boolean { return a.some(f) && a.length > 3 }
export function u18(a: L, f: F): number { try { f() } catch { return a.length } return 0 }
export function u19(a: L, f: F): number { try { f() } finally { run(f) } return a.length }
export function u20(a: L, fs: readonly F[]): number { for (const f of fs) f(); return a.length }
export function u21(a: L, o: { readonly f?: F }): number { o.f?.(); return a.length }
export function u22(m: ReadonlyMap<string, L>, f: F): number { const a = m.get("a"); f(); return a === undefined ? 0 : a.length }
export function u23(a: readonly L[], f: F): number { let s = 0; for (const b of a) { f(); s += b.length } return s }
export function u24(a: L, f: F): number { const g = (): number => a.length; f(); return g() }
export function u25(a: L, b: L, f: F): number { const c = a.length > 0 ? a : b; f(); return c.length }
export function u26(a: L, f: F): number { const c = [a, a]; f(); return c[0]?.length ?? 0 }
export function u27(a: L, f: F): number { const h = (x: L): L => x; const c = h(a); f(); return c.length }
export function u28(a: L | undefined, f: F): number { const c = a ?? []; f(); return c.length }
export async function u29(a: L, f: () => Promise<void>): Promise<number> { await f(); return a.length }
export function u30(a: L, k: (g: () => number) => number): number { return k(() => a.length) }
export class Holder { readonly l: L; constructor(l: L) { this.l = l } size(): number { return this.l.length } after(f: F): number { f(); return this.l.length } }
export function u31(h: Holder, f: F): number { f(); return h.size() }
export function u32(a: L, f: F): number { const h = new Holder(a); f(); return h.size() }
export function u33(a: L, f: F): boolean { const c = a.slice(0); f(); return c.length === a.length }
export function u34(a: readonly { readonly n: number }[], f: F): number { const c = a.filter((x) => x.n > 0); f(); return c[0]?.n ?? 0 }
export function u35(a: readonly { readonly n: number }[], f: F): number { const c = [...a].reverse(); f(); return c[0]?.n ?? 0 }
export function u36(a: L, f: F): number { const m = new Map([["k", a]]); f(); return m.get("k")?.length ?? 0 }
export function u37(a: L, f: F): number { function go(n: number): number { if (n === 0) return a.length; f(); return go(n - 1) } return go(2) }
export function u38(d: Date, f: F): number { f(); return d.getTime() }
export function u39(a: L, f: F): number { const r = { a, f }; r.f(); return r.a.length }
export function u40(a: L): number { const g = u04(a); return g() }
