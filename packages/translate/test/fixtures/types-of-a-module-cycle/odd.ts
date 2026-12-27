import { type Chain, even } from "./even.ts"

/** Only this module names it. */
export interface Own { readonly n: number; readonly up: Own | null }

export function odd(n: number): boolean {
  return n === 0 ? false : even(n - 1)
}
export function first(c: Chain): number {
  return c.n
}
export function top(o: Own): number {
  return o.up === null ? o.n : top(o.up)
}
export function atTop(n: number): number {
  return top({ n: 1, up: { n, up: null } })
}
