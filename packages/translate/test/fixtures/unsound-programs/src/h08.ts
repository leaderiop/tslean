import { bump, tick, type MV, type RV } from "./lib.ts"
export function h08a(): number { const r: RV = { v: 1 }; const w: MV = r; w.v = 2; return r.v }
export function h08a2(): number { const w: MV = { v: 1 }; const r: RV = w; w.v = 2; return r.v }
export function h08p(r: RV): number { const w: MV = r; w.v = 2; return r.v }
export function h08pD(): number { return h08p({ v: 1 }) }
export function h08m(): number { const r: RV = { v: 1 }; bump(r); return r.v }
export function h08m2(r: RV): number { bump(r); return r.v }
export function h08m2D(): number { return h08m2({ v: 1 }) }
export function h08two(r: RV, w: MV): number { const b = r.v; w.v = 5; return r.v - b }
export function h08twoD(): number { const w: MV = { v: 1 }; return h08two(w, w) }
export function h08l(): number { const w: MV = { v: 1 }; const rs: readonly RV[] = [w]; w.v = 2; return rs[0]!.v }
export function h08l2(): number { const xs: number[] = [1]; const rs: readonly number[] = xs; xs.push(2); return rs.length }
export function h08c(): number { const w: MV = { v: 1 }; const f = (): number => w.v; w.v = 2; return f() }
export function h08cb(r: RV, f: () => void): number { const b = r.v; f(); return r.v - b }
export function h08cbD(): number { const w: MV = { v: 1 }; return h08cb(w, () => { w.v = 7 }) }
export function h08cb2(r: readonly number[], f: (n: number) => number): number { const b = r.length; f(1); return r.length - b }
export function h08cb2D(): number { const xs: number[] = [1]; return h08cb2(xs, (n) => xs.push(n)) }
export async function h08w(): Promise<number> { const r: RV = { v: 1 }; const w: MV = r; await tick(); w.v = 2; return r.v }
