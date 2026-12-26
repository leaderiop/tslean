import { tick } from "./lib.ts"
export function h26a(): number { const t: [number] = [1]; t.push(2); const l: 1 = t.length; return l }
export function h26a2(): boolean { const t: [number, string] = [1, "a"]; t.pop(); return typeof t[1] === "string" }
export function h26p(t: [number]): number { t.push(2); return t.length }
export function h26pD(): number { return h26p([1]) }
function push2(xs: number[]): void { xs.push(2) }
export function h26m(): number { const t: [number] = [1]; push2(t); return t.length }
export function h26s(): number { const t: [number, number] = [2, 1]; t.sort(); return t[0] }
export function h26l(ts: readonly [number][]): number { let n = 0; for (const t of ts) n += t.length; return n }
export function h26lD(): number { const t: [number] = [1]; const a: number[] = t; a.push(2); return h26l([t]) }
export function h26c(xs: readonly number[]): number { const t = xs as readonly [number, number]; return t.length }
export function h26cD(): number { return h26c([1]) }
export function h26c2(xs: readonly number[]): string { const t = xs as readonly [number, number]; return typeof t[1] }
export function h26c2D(): string { return h26c2([1]) }
export async function h26w(): Promise<number> { const t: [number] = [1]; await tick(); t.push(2); return t.length }
