// S1, S9, S10, S11, S12 and S13 as the study's report gives them, in one module: each program beside the others
import { tick } from "./lib.ts"
export function tup(): number { const t: [number[]] = [[1, 2]]; t.pop(); return t.length }
export const cfg: { n: number } = { n: 0 }
export function readCfgN(): number { return cfg.n }
export function voidCb(f: () => void): boolean { return f() === undefined }
export function twice(o: { v: number }, f: () => void): number { const a = o.v; f(); return o.v - a }
export function fromLen(): boolean { return Array.from<number>({ length: 1 }).every((x) => typeof x === "number") }
export async function gap(o: { v: number }): Promise<number> { const a = o.v; await tick(); return o.v - a }
