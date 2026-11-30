/** Row 3 (T-CHK-38): a class-form port whose shape is an infinite literal. */
import { Context } from "effect"

export interface Before3 {
  readonly c: boolean
}

export const before3 = (x: number): number => x - 3

export class Tag extends Context.Service<Tag, 1e999>()("app/Tag") {}

export const after3 = (x: number): number => x + 33

export type After3 = readonly Before3[]
