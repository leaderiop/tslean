// tuples: length and element facts after a write
import { tick } from "./lib.ts"
export function t1(): number { const t: [number, number] = [1, 2]; t.pop(); return t.length }
export function t2(): string { const t: [number, number] = [1, 2]; t.pop(); return typeof t[1] }
export function t3(): number { const t: [number, number] = [2, 1]; t.reverse(); return t[0] }
export function t4(): number { const t: [number] = [1]; const u = t.concat([2]); return u.length }
export function t5(t: readonly [number, number]): number { return t.length }
export function t6(): number { const t: [number, ...number[]] = [1]; t.pop(); return t[0] }
export function t7(): number { const t: [number, ...number[]] = [1]; t.push(2); return t.length }
