import type { D } from "./interface.ts"
import { swap } from "./self-calls.ts"
/** T-P6-327: both forms from another module. */
interface Point { readonly x: number }
export const read = (d: D, key: string): number => d[key] ?? 0
export const swapped = (p: Point, n: number): number => swap(p, true, n)
