/** Its type names one of `a.ts`, and no function here does. */
import type { List } from "./a.ts"

export interface Named { readonly list: List; readonly name: string }

export function next(n: number): number {
  return n + 1
}
