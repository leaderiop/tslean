import { tick } from "./lib.ts"
type OV = { v?: number }
type OW = { v?: number | string }
export function h24a(): string { const a: OV = { v: 1 }; const s: OW = a; s.v = "q"; return typeof a.v }
export function h24p(a: OV): string { const s: OW = a; s.v = "q"; return typeof a.v }
export function h24pD(): string { return h24p({ v: 1 }) }
function setQ(s: OW): void { s.v = "q" }
export function h24m(): string { const a: OV = { v: 1 }; setQ(a); return typeof a.v }
export function h24d(): boolean { const a: { v: number } = { v: 1 }; const s: OV = a; delete s.v; return a.v === undefined }
function del(s: OV): void { delete s.v }
export function h24d2(a: { v: number }): number { del(a); return a.v }
export function h24d2D(): number { return h24d2({ v: 1 }) }
export function h24l(): string { const xs: OV[] = [{ v: 1 }]; const ys: OW[] = xs; ys[0] = { v: "q" }; return typeof xs[0]!.v }
export async function h24w(): Promise<string> { const a: OV = { v: 1 }; const s: OW = a; await tick(); s.v = "q"; return typeof a.v }
