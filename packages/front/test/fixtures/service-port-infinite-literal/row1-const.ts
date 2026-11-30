/** Row 1 (T-CHK-38): a const-form port typed by an infinite literal spelled in place. */
import { Context } from "effect"

export const before1 = (x: number): number => x + 1

export interface Before1 {
  readonly a: number
}

export const K = Context.Service<1e999>("app/K")

export const ok = 1

export type After1 = readonly Before1[]
