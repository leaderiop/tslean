// T-P6-287: an object literal that spreads one of two literals, where the program does not fix its tag. `tagOfValue`,
// `tagOfSideOrBase` and `tagOfTest` are records here, which the translator converts by the value of the tag (T-P6-338).
import type { B, V, VA } from "./input.ts"

export const tagOfValue = (t: "a" | "b", x: boolean): V => ({ k: t, ...(x ? { n: 1 } : { n: 2 }) })
export const tagOfSide = (t: "a" | "b", x: boolean): V => ({ n: 1, ...(x ? { k: t } : { k: "c" }) })
export const tagOfSideOrBase = (a: VA, t: "b" | "c", x: boolean): V => ({ ...a, ...(x ? { k: t } : {}) })
export const tagOfTest = (x: boolean, y: boolean): B => ({ ok: y, ...(x ? { n: 1 } : { n: 2 }) })
export const noRecord = (x: boolean): number => ({ a: 1, ...(x ? { b: x, c: 1 } : { b: false }) }).a
