import { size } from "./self-calls.ts"
/** T-P6-327: a record of the same members as the one of `other.ts`. */
interface Point { readonly x: number }
export const ofPoints = (n: number): number => size<Point>(n > 1 ? [{ x: n }, { x: 1 }, { x: 2 }] : [{ x: n }])
