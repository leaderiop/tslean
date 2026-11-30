/** The `this`-mutation rule, safe variant: the record holds data only and a function returns the
 * updated copy. */

export interface Counter {
  readonly n: number
}

export const bump = (c: Counter): Counter => ({ ...c, n: c.n + 1 })
