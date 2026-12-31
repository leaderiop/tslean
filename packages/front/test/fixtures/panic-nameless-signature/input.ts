// T-P6-669: the signature of the default function has no name, and its implementation has one. A lost read of the declarations
// of the name never lets a use through that the set refuses (`misfit.ts`), nor takes the use for one of another declaration.
import { wrong } from "./misfit.ts"
export default function(a: string): number
export default function size(a: string): number {
  return a.length > 3 ? size(a.slice(1)) : a.length
}
export const called = (s: string): number => size(s) + 1
export const listed = (l: readonly string[]): readonly number[] => l.map(size)
export const misled = (): number => wrong() + 1
