// T-FLOW-23 (C01.17, D-02): each `<T>x` type assertion beside its `x as T` spelling. The two spellings must lower to
// the same TSIR (an `assumeCast` with a recorded `cast` assumption); the `<const>` form is `as const`'s.

export interface Rule {
  readonly condition: string
  readonly effect: string
}

/** An index read asserted to its element type. */
export const angleAt = (xs: number[], i: number): number => <number>xs[i]
export const asAt = (xs: number[], i: number): number => xs[i] as number

/** An optional record asserted to the record. */
export const angleRule = (r: Rule | undefined): string => (<Rule>r).condition
export const asRule = (r: Rule | undefined): string => (r as Rule).condition

/** An array asserted to its own type. */
export const angleArr = (xs: number[]): number => (<number[]>xs).length
export const asArr = (xs: number[]): number => (xs as number[]).length

/** The const assertion. */
export const angleConst = (): number => {
  const t = <const>[1, 2]
  return t.length
}
export const asConst = (): number => {
  const t = [1, 2] as const
  return t.length
}
