import { widen, tick } from "./lib.ts"
export function h10a(): string { const src = { a: 1, b: "s" }; const p: { a: number } = src; const t: Record<string, number> = { ...p }; let s = "ok"; for (const v of Object.values(t)) if (typeof v !== "number") s = typeof v; return s }
export function h10a2(): number { const src = { a: 1, b: "s" }; const p: { a: number } = src; const t: Record<string, number> = { ...p }; return Object.keys(t).length }
export function h10p(p: { readonly a: number }): number { const t: Record<string, number> = { ...p }; return Object.keys(t).length }
export function h10pD(): number { const src = { a: 1, b: "s" }; return h10p(src) }
export function h10p2(p: { readonly a: number }): number { return Object.keys(p).length }
export function h10p2D(): number { const src = { a: 1, b: "s" }; return h10p2(src) }
export function h10p3(p: { readonly a: number }): string { return JSON.stringify(p) }
export function h10p3D(): string { const src = { a: 1, b: "s" }; return h10p3(src) }
export function h10m(): number { const src = { a: 1, b: "s" }; return Object.keys(widen(src)).length }
export function h10in(p: { readonly a: number }): boolean { return "b" in p }
export function h10inD(): boolean { const src = { a: 1, b: "s" }; return h10in(src) }
export function h10r(p: { readonly a: number }): number { const { a, ...rest } = p; return Object.keys(rest).length + a }
export function h10rD(): number { const src = { a: 1, b: "s" }; return h10r(src) }
export function h10l(ps: readonly { readonly a: number }[]): number { let n = 0; for (const p of ps) n += Object.keys(p).length; return n }
export function h10lD(): number { const src = { a: 1, b: "s" }; return h10l([src]) }
export function h10fi(p: { readonly a: number }): number { let n = 0; for (const k in p) n += k.length; return n }
export function h10fiD(): number { const src = { a: 1, b: "s" }; return h10fi(src) }
export async function h10w(p: { readonly a: number }): Promise<number> { await tick(); return Object.keys(p).length }
export async function h10wD(): Promise<number> { const src = { a: 1, b: "s" }; return await h10w(src) }
