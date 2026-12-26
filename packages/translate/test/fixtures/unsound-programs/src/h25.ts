import { keysOf, tick, type N } from "./lib.ts"
function ks<T extends object>(o: T): (keyof T)[] { return Object.keys(o) as (keyof T)[] }
export function h25a(): number { const p: { a: number } = { a: 1, ...{ z: 1 } }; return ks(p).length }
export function h25a2(): number { const p: N = { a: 1, ...{ z: 1 } }; return Object.keys(p).length }
export function h25p(p: N): number { return (Object.keys(p) as (keyof N)[]).length }
export function h25pD(): number { const q = { a: 1, z: 2 }; return h25p(q) }
export function h25m(): number { const q = { a: 1, z: 2 }; const p: N = q; return keysOf(p).length }
export function h25s(p: { readonly a: number; readonly b: number }): number { let t = 0; for (const k of Object.keys(p) as ("a" | "b")[]) t += p[k]; return t }
export function h25sD(): string { const q = { a: 1, b: 2, z: "s" }; return typeof h25s(q) }
export function h25v(p: N): number { let t = 0; for (const v of Object.values(p)) t += v as number; return t }
export function h25vD(): number { const q = { a: 1, z: 2 }; return h25v(q) }
export function h25e(p: N): number { return Object.entries(p).length }
export function h25eD(): number { const q = { a: 1, z: 2 }; return h25e(q) }
export async function h25w(p: N): Promise<number> { await tick(); return ks(p).length }
export async function h25wD(): Promise<number> { const q = { a: 1, z: 2 }; return await h25w(q) }
