import { call2, tick } from "./lib.ts"
const f0 = (a: number, b?: string): string => typeof b
export function h23a(): string { const f: (a: number, b?: string) => string = (a: number, b?: string): string => typeof b; const g: (a: number) => string = f; const h: (a: number, b: number) => string = g; return h(1, 2) }
export function h23a2(): string { const g: (a: number) => string = f0; const h: (a: number, b: number) => string = g; return h(1, 2) }
export function h23p(g: (a: number) => string): string { const h: (a: number, b: number) => string = g; return h(1, 2) }
export function h23pD(): string { return h23p(f0) }
export function h23m(): string { const g: (a: number) => string = f0; return call2(g) }
export function h23m2(g: (a: number) => string): string { return call2(g) }
export function h23m2D(): string { return h23m2(f0) }
const g0 = (a: number, b?: number): number => a + (b ?? 0)
export function h23x(xs: readonly number[]): readonly number[] { const g: (a: number) => number = g0; return xs.map(g) }
export function h23xD(): number { return h23x([5, 5])[1]! }
export function h23x2(xs: readonly number[]): readonly number[] { return xs.map(g0) }
export function h23x2D(): number { return h23x2([5, 5])[1]! }
export function h23y(xs: readonly number[], g: (a: number) => number): readonly number[] { return xs.map(g) }
export function h23yD(): number { return h23y([5, 5], g0)[1]! }
export async function h23w(g: (a: number) => string): Promise<string> { await tick(); return call2(g) }
export async function h23wD(): Promise<string> { return await h23w(f0) }
