import { look, tick } from "./lib.ts"
export function h16a(): string { const d: Record<string, number> = {}; return typeof d["toString"] }
export function h16a2(): boolean { const d: Record<string, number> = {}; return d["toString"] === undefined }
export function h16p(d: Record<string, number>, k: string): string { return typeof d[k] }
export function h16pD(): string { return h16p({}, "toString") }
export function h16p2(d: Record<string, number>, k: string): boolean { return d[k] === undefined }
export function h16p2D(): boolean { return h16p2({}, "toString") }
export function h16p3(d: Record<string, number>, k: string): number { return d[k] ?? 0 }
export function h16p3D(): number { return h16p3({}, "constructor") }
export function h16m(): boolean { return look({}, "valueOf") === undefined }
export function h16in(d: Record<string, number>, k: string): boolean { return k in d }
export function h16inD(): boolean { return h16in({}, "toString") }
export function h16own(d: Record<string, number>, k: string): boolean { return Object.hasOwn(d, k) }
export function h16ownD(): boolean { return h16own({}, "toString") }
export function h16l(ds: readonly Record<string, number>[]): number { let n = 0; for (const d of ds) if (d["toString"] !== undefined) n++; return n }
export function h16lD(): number { return h16l([{}]) }
export function h16w1(): number { const d: Record<string, number> = {}; d["__proto__"] = 5; return Object.keys(d).length }
export function h16w2(ks: readonly string[]): number { const d: Record<string, number> = {}; for (const k of ks) d[k] = (d[k] ?? 0) + 1; return Object.keys(d).length }
export function h16w2D(): number { return h16w2(["__proto__"]) }
export async function h16w(): Promise<boolean> { const d: Record<string, number> = {}; await tick(); return d["toString"] === undefined }
