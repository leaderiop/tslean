// getters made by the program
class Temp { readonly c: number; constructor(c: number) { this.c = c } get f(): number { return this.c * 2 } static zero(): Temp { return new Temp(0) } }
interface HasF { readonly f: number }
export function f(t: Temp): number { return t.f }
export function run(): number { return f(new Temp(5)) }
export function keys(): string { return Object.keys(new Temp(1)).join() }
export function asF(): number { const h: HasF = new Temp(4); return h.f }
export function spreadF(): string { const h: HasF = new Temp(4); return JSON.stringify({ ...h }) }
export function lit(): number { let n = 0; const o = { get v(): number { n += 1; return n } }; return o.v + o.v }
export function litJson(): string { const o: { readonly v: number } = { get v() { return 7 } }; return JSON.stringify(o) }
export function pick(): number { const { f: g } = new Temp(3); return g }
export function zero(): number { return Temp.zero().f }
export function has(): boolean { return "f" in new Temp(1) }
