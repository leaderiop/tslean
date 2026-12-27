/** Two modules that call each other: `even` and `odd` are a cycle of values. `odd.ts` names `Chain` too. */
import { odd } from "./odd.ts"

export interface Chain { readonly n: number; readonly rest: Chain | null }

export function even(n: number): boolean {
  return n === 0 ? true : odd(n - 1)
}
export function last(c: Chain): number {
  return c.rest === null ? c.n : last(c.rest)
}
export function atLast(n: number): number {
  return last({ n: 1, rest: { n, rest: null } })
}
