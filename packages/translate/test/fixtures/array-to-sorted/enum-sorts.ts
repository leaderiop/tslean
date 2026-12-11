// T-P2-53: a string `enum` element (imported) reaches the comparator-less
// string row, for `toSorted` and for `sort` alike. The test computes the
// expected values with Node's own `toSorted`/`sort` over the enum's values.
import type { Color } from "./colors.ts"

export const toSortedColors = (xs: readonly Color[]): Color[] => xs.toSorted()
export const sortColors = (xs: readonly Color[]): Color[] => [...xs].sort()
