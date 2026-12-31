import type { D } from "./interface.ts"
import { same, size, swap } from "./self-calls.ts"
/** T-P6-327: both forms from another module. */
interface Point { readonly x: number }
export const read = (d: D, key: string): number => d[key] ?? 0
export const swapped = (p: Point, n: number): number => swap(p, true, n)
export const sized = (ps: readonly Point[]): number => size(ps)
export const sameHere = (p: Point, n: number): number => same(p, true, "other", n)
