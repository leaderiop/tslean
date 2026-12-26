import { tick } from "./lib.ts"
type OU = { readonly a?: number | undefined }
export function k8(): boolean { const o: OU = { a: undefined }; const p: OU = {}; return Object.hasOwn(o, "a") === Object.hasOwn(p, "a") }
export function k9(): boolean { const o: OU = { a: undefined }; const p: OU = {}; return Object.keys(o).length === Object.keys(p).length }
export function s1(x: number | undefined): string { return typeof JSON.stringify(x) }
export function s1D(): string { return s1(undefined) }
export function s2(x: number | undefined): boolean { const s: string = JSON.stringify(x); return s === undefined }
export function s2D(): boolean { return s2(undefined) }
export function s3(o: { readonly v?: number }): number { return JSON.stringify(o.v).length }
export function s3D(): number { return s3({}) }
export function s4(f: () => number): string { return typeof JSON.stringify(f) }
export function s4D(): string { return s4(() => 1) }
export function s5(): string { return typeof new Date(NaN).toJSON() }
export function s6(ms: number): string { return typeof new Date(ms).toJSON() }
export async function s7(x: number | undefined): Promise<string> { await tick(); return typeof JSON.stringify(x) }
export async function s7D(): Promise<string> { return await s7(undefined) }
export function s8(xs: readonly (number | undefined)[]): readonly string[] { return xs.map((x) => JSON.stringify(x)) }
export function s8D(): string { return typeof s8([undefined])[0] }
export function f1(): number { const ys: number[] = [...Array.from({ length: 2 }) as number[]]; let n = 0; for (const y of ys) if (y === undefined) n++; return n }
export function f2(): string { const al: { readonly length: number; readonly [i: number]: number } = { length: 2, 0: 5 }; const xs = Array.from(al); return typeof xs[1] }
export function f3(): number { const xs: number[] = Array.from({ length: 2 }); return xs.length }
export function f4(): number { const xs: number[] = Array.from({ length: 2 }, (_, i) => i); let n = 0; for (const x of xs) n += x; return n }
export function f5(): number { const xs: boolean[] = Array.from({ length: 2 }); let n = 0; for (const x of xs) n += x ? 1 : x === false ? 2 : 3; return n }
type AorB = { readonly a: number } | { readonly b: string }
export function w1(u: AorB): boolean { return "b" in u }
export function w1D(): boolean { const w = { a: 1, b: 5 }; const v: { readonly a: number } = w; return w1(v) }
export function c1(): number { const xs: number[] = [1]; const f = (): number => xs.length; xs.push(2); return f() }
export function c2(): number { const o = { v: 1 }; const f = (): number => o.v; o.v = 2; return f() }
export function g1(f: () => number): boolean { return f() === f() }
export function g2(o: { readonly v: number }, f: (n: number) => void): boolean { const a = o.v; f(1); return o.v === a }
export function g3(o: { readonly v: number }, xs: readonly number[], f: (n: number) => number): number { let t = 0; const a = o.v; for (const x of xs) t += f(x); return t + o.v - a }
export function g4(o: { readonly v: number }, f: (p: { readonly v: number }) => number): boolean { const a = o.v; f(o); return o.v === a }
export function g5(m: ReadonlyMap<string, number>, f: () => void): boolean { const a = m.size; f(); return m.size === a }
export function lk(d: Record<string, number>): boolean { if (d["a"] !== undefined) { const x = d["a"]; return typeof x === "number" } return true }
