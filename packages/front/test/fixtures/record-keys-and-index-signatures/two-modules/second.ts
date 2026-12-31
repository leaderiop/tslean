import { few, same, three } from "./generics.ts"
interface Point { readonly x: number }
export const kept = (p: Point, n: number): number => same(p, true, "other", n)
export const any = (p: Point, b: number): number => few(p, b, 3)
export const through = (p: Point, a: number): number => three(p, a, true, 3)
