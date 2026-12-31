import { few, same, three } from "./generics.ts"
interface Point { readonly x: number }
export const kept = (p: Point, n: number): number => same(p, true, "other", n)
export const one = (p: Point, b: 1 | 2): number => few(p, b, 3)
export const through = (p: Point, a: 1 | 2): number => three(p, a, true, 3)
