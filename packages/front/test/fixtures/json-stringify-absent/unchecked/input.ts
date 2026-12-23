// T-P6-94, `noUncheckedIndexedAccess` off: the checker types `xs[i]` as its element, and past the end it is `undefined`.
export const absentIndex = (xs: readonly number[], i: number): string => JSON.stringify(xs[i])
export const absentIndexIndent = (xs: readonly number[], i: number): string => JSON.stringify(xs[i], null, 2)
export const absentKey = (r: Record<string, number>, k: string): string => JSON.stringify(r[k])
export const replacerIndex = (xs: readonly number[], i: number): string => JSON.stringify(1, () => xs[i])
export const textIndexed = (xs: readonly number[], i: number): string => JSON.stringify(xs[i] ?? 0)
