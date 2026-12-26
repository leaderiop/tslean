import { idNum, tick } from "./lib.ts"
export function h03a(): string { const m = new Map<string, number>(); const v: number = m.get("q")!; return typeof v }
export function h03a2(): number { const m = new Map<string, number>(); return m.get("q")! }
export function h03p(m: ReadonlyMap<string, number>, k: string): string { const v: number = m.get(k)!; return typeof v }
export function h03pD(): string { return h03p(new Map<string, number>(), "q") }
export function h03m(m: ReadonlyMap<string, number>): number { return idNum(m.get("q")!) }
export function h03mD(): number { return h03m(new Map<string, number>()) }
export function h03l(xs: readonly number[]): number { return xs[5]! }
export function h03lD(): number { return h03l([1]) }
export function h03l2(xs: readonly number[]): boolean { return xs[5]! === 0 }
export function h03l2D(): boolean { return h03l2([1]) }
export function h03n(x: number | undefined): readonly number[] { return [x!] }
export function h03nD(): number { return h03n(undefined).length }
export function h03dead(x: number | undefined): number { const y = x!; void y; return 1 }
export function h03deadD(): number { return h03dead(undefined) }
export function h03rec(x: number | undefined): number { const r = { a: 1, b: x! }; return r.a }
export function h03recD(): number { return h03rec(undefined) }
export async function h03w(x: number | undefined): Promise<string> { await tick(); return typeof x! }
export async function h03wD(): Promise<string> { return await h03w(undefined) }
