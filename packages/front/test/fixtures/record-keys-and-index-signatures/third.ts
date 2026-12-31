import { same, size } from "./self-calls.ts"
/** T-P6-327: a record of the same members as the one of `other.ts`. */
interface Point { readonly x: number }
export const sized = (ps: readonly Point[]): number => size(ps)
export const sameHere = (p: Point, n: number): number => same(p, true, "other", n)
