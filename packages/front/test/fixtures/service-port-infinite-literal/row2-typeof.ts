/** Row 2 (T-CHK-38): a const-form port typed through `typeof` a constant whose type is an infinite literal. */
import { Context } from "effect"

export const before2 = (x: number): number => x + 2

const V = 1e999
export const KT = Context.Service<typeof V>("app/KT")

export interface After2 {
  readonly b: string
}

export const after2 = (x: number): number => x * 2
