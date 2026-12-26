import { writeWide, tick, type MV } from "./lib.ts"
type W = { v: number | string }
export function h07a(): string { const a: MV = { v: 1 }; const b: W = a; b.v = "s"; return typeof a.v }
export function h07a2(): number { const a: MV = { v: 1 }; const b: W = a; b.v = "s"; return a.v }
export function h07p(a: MV): string { const b: W = a; b.v = "s"; return typeof a.v }
export function h07pD(): string { return h07p({ v: 1 }) }
export function h07m(): string { const a: MV = { v: 1 }; writeWide(a); return typeof a.v }
export function h07m2(a: MV): number { writeWide(a); return a.v }
export function h07m2D(): number { return h07m2({ v: 1 }) }
export function h07l(): string { const xs: MV[] = [{ v: 1 }]; const ys: W[] = xs; for (const y of ys) y.v = "s"; return typeof xs[0]!.v }
export async function h07w(): Promise<string> { const a: MV = { v: 1 }; const b: W = a; await tick(); b.v = "s"; return typeof a.v }
export function h07two(a: MV, b: W): number { b.v = "s"; return a.v }
export function h07twoD(): number { const a: MV = { v: 1 }; return h07two(a, a) }
export function h07two2(a: MV, b: MV): number { b.v = 9; return a.v }
export function h07two2D(): number { const a: MV = { v: 1 }; return h07two2(a, a) }
