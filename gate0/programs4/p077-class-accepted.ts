// classes of readonly fields
export class Vec { readonly x: number; readonly y: number; constructor(x: number, y: number) { this.x = x; this.y = y } }
export class Pair { readonly a: string; readonly b: string; constructor(a: string, b = a + "!") { this.b = b; this.a = a } }
export class WithInit { readonly k = "k"; readonly n: number; readonly l: readonly number[] = [1]; constructor(n: number) { this.n = n } }
export function add(a: Vec, b: Vec): Vec { return new Vec(a.x + b.x, a.y + b.y) }
export function swap(v: Vec): Vec { return new Vec(v.y, v.x) }
export function len(): number { return new Vec(3, 4).x }
export function pair(s: string): string { const p = new Pair(s); return p.a + p.b }
export function init(n: number): string { const w = new WithInit(n); return `${w.k}${w.n}${w.l.length}` }
export function fake(): number { const v: Vec = { x: 1, y: 2 }; return v.x }
export function inst(v: Vec): boolean { return v instanceof Vec }
export function fakeInst(): boolean { const v: Vec = { x: 1, y: 2 }; return v instanceof Vec }
export function trueInst(): boolean { return new Vec(1, 2) instanceof Vec }
export function spread(v: Vec): number { const w = { ...v, x: 9 }; return w.x + w.y }
export function kind(v: Vec): string { return typeof v }
