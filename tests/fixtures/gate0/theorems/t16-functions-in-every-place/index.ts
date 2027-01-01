type F = () => number
export interface Has { readonly f: F }
export interface Deep { readonly h: { readonly g?: F } }
export interface Meth { m(): number }
export function inRec(h: Has): boolean { return h.f() === h.f() }
export function inDeep(d: Deep): boolean { const g = d.h.g; return g === undefined || g() === g() }
export function inList(fs: readonly F[]): boolean { const f = fs[0]; return f === undefined || f() === f() }
export function inMap(m: ReadonlyMap<string, F>): boolean { const f = m.get("a"); return f === undefined || f() === f() }
export function asMethod(o: Meth): boolean { return o.m() === o.m() }
export function inOption(f: F | undefined): boolean { return f === undefined || f() === f() }
export function given(k: (f: F) => number): boolean { const f: F = () => 1; return k(f) === k(f) }
export function returned(k: () => F): boolean { return k()() === k()() }
export function inTuple(t: readonly [F, number]): boolean { return t[0]() === t[0]() }
export class Box { readonly f: F; constructor(f: F) { this.f = f } twice(): boolean { return this.f() === this.f() } }
export function inBox(b: Box): boolean { return b.twice() }
export function generic<T>(f: () => T, g: (x: T) => number): boolean { return g(f()) === g(f()) }
export function during(a: readonly number[], f: (x: number) => void): number { let n = 0; for (const x of a) { f(x); n++ } return n }
export function mapped(a: readonly number[], f: (x: number) => number): number { return a.map(f).length - a.length }
