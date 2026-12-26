import { E, nameE, tick } from "./lib.ts"
export function h13a(): string { const k: number = 7; const e: E = k; return typeof nameE(e) }
export function h13a2(): number { const k: number = 7; const e: E = k; return e }
export function h13p(k: number): string { return nameE(k) }
export function h13pD(): string { return typeof h13p(7) }
export function h13q(e: E): boolean { return e === E.A || e === E.B }
export function h13qD(): boolean { const k: number = 7; return h13q(k) }
export function h13sw(e: E): number { switch (e) { case E.A: return 1; case E.B: return 2 } }
export function h13swD(): number { const k: number = 7; return h13sw(k) }
export function h13l(): string { const ks: number[] = [7]; const es: E[] = ks; let r = "none"; for (const e of es) r = typeof nameE(e); return r }
export function h13rec(k: number): boolean { const r: { readonly e: E } = { e: k }; return r.e === E.A || r.e === E.B }
export function h13recD(): boolean { return h13rec(7) }
export async function h13w(): Promise<string> { const k: number = 7; await tick(); return typeof nameE(k) }
