// a one-element tuple of an array is modelled as the array itself
export function u1(): number { const t: [number[]] = [[1, 2]]; t.pop(); return t[0].length }
export function u2(): number { const t: [number[]] = [[1, 2]]; t.pop(); return t.length }
export function u3(): number { const t: [number[]] = [[1, 2]]; t.shift(); return t[0].length }
export function u4(): number { const t: [number[]] = [[1, 2]]; let n = 0; for (const x of t) n += x.length; return n }
export function u5(): string { const t: [string[]] = [["a", "b"]]; const x = t.pop(); return x === undefined ? "none" : typeof x }
export function u6(): number { const t: [number[]] = [[1, 2]]; t[0].push(3); return t[0].length }
export function u7(): boolean { const t: [number[]] = [[1, 2]]; t.pop(); return t[0] === undefined }
import { tick } from "./lib.ts"
export async function u8(): Promise<number> { const t: [number[]] = [[1, 2]]; await tick(); t.pop(); return t.length }
export function u9(): boolean { const t: [number[]] = [[1, 2]]; const xs: readonly number[] = [1, 2]; return JSON.stringify(t) === JSON.stringify(xs) }
export function u10(): number { const t: readonly [readonly number[]] = [[1, 2]]; return [...t].length }
export function u11(): number { const t: [readonly { readonly a: number }[]] = [[{ a: 1 }, { a: 2 }]]; t.pop(); return t.length }
export function u12(xs: readonly number[]): number { const t: [readonly number[]] = [xs]; t.pop(); return t[0].length }
export function u12D(): number { return u12([4, 5, 6]) }
export function u13(): number { const t: [number, number[]] = [1, [2]]; t.pop(); return t.length }
export function u14(xs: readonly number[]): boolean { return JSON.stringify([xs] as const) === JSON.stringify(xs) }
export function u14D(): boolean { return u14([1]) }
export function u15(): number { const t: [number[]] = [[2, 1]]; t.sort(); return t[0][0] ?? -1 }
