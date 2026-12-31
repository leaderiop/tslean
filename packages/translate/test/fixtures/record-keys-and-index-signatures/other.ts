import { size, swap } from "./self-calls.ts"
/** T-P6-327: generics of another module that call themselves, at a record of this one. */
interface Point { readonly x: number }
export const ofPoints = (n: number): number => size<Point>(n > 1 ? [{ x: n }, { x: 1 }] : [{ x: n }])
export const swappedPoint = (n: number): number => swap<Point, string>({ x: n }, "abcde", n, (p) => p.x * 100, (s) => s.length)
