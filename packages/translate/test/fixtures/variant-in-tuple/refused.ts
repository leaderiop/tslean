// T-P6-166: a tuple with a member the model does not convert is refused as a whole, whatever its other members.
import type { U } from "./input.ts"

// A tuple is no list.
export const tupleAsList = (p: readonly [number, number], n: number): readonly [readonly number[], U] => [p, { _tag: "A", a: n }]
export const lastMember = (n: number, p: readonly [number, number]): readonly [U, readonly number[]] => [{ _tag: "A", a: n }, p]
export const wholeTuple = (p: readonly [number, number]): readonly number[] => p
