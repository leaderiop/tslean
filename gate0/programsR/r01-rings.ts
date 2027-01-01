// what an ordinary caller can pass: a value that holds itself, and one object in two places
export interface Link { readonly v: number; readonly next: Link | null }
//@ exact l
export function text(l: Link): string { try { const s = JSON.stringify(l); return s === "" ? "empty" : "ok" } catch { return "threw" } }
//@ exact l
export function text2(l: Link): string { return JSON.stringify(l) }
export type Nest = readonly (number | Nest)[]
export function joined(n: Nest): string { return n.join() }
export function flat(n: Nest): number { return n.flat().length }
export interface Tree { readonly kids: readonly Tree[] }
export function wide(t: Tree): number { return t.kids.reduce((a, k) => a + k.kids.length, 0) }
export function textU(x: unknown): string { try { return JSON.stringify(x) === undefined ? "none" : "ok" } catch { return "threw" } }
export function cause(e: Error): string { return e.cause instanceof Error ? "error" : "other" }
export function both(a: number[], b: number[]): number { a.push(1); return b.length }
export function into(a: number[], o: { readonly l: readonly number[] }): number { a.push(1); return o.l.length }
export function swap(o: { n: number }, p: { n: number }): number { o.n = 1; p.n = 2; return o.n }
export function mapBoth(m: Map<string, number>, r: ReadonlyMap<string, number>): boolean { m.set("new", 1); return r.has("new") }
export function copyThen(a: number[], b: readonly number[]): number { const c = [...b]; a.push(1); return c.length - b.length }
export function during(a: readonly number[], f: (x: number) => void): number { let n = 0; for (const x of a) { f(x); n++ } return n }
export function gen(it: Iterable<number>): boolean { let a = 0; for (const x of it) a++; let b = 0; for (const x of it) b++; return a === b }
export function dates(a: Date, b: Date): boolean { a.setTime(0); return b.getTime() === 0 }
