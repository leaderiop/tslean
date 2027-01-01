/** T-P6-826: each question about a name that no JavaScript gives goes to the checker here, and Node loads the file: the compiler drops all of them. */
import { Shape, Space, unset } from "./given.ts"

declare namespace Types { interface Point { readonly x: number } }
import Point = Types.Point
import inner = Space.inner

interface Whole { readonly part: number }
export default Whole

export const same = (n: number): number => {
  const unset = n
  const held = { unset }
  return held.unset + unset
}
export const sizeOf = (shape: Shape, more: typeof unset): number => shape.size + more
export const xOf = (point: Point): number => point.x

/** Refused, whatever a question gives. */
export const text = (n: number): string => n.toFixed(Math.random())
