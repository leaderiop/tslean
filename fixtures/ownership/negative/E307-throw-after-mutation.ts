/**
 * R-ThrowPath (spec 007 §8): a parameter is written, then the function may throw.
 *
 * JS keeps a partial mutation: after `try { setThenCheck(cell, -1) } catch {}` the caller reads
 * `cell.n === -1`. A naive translation discards the update on the exceptional path and the caller
 * reads 0.
 *
 * The lowering refuses the field write first (TSL-E314); with `keepReceiverMutation` the pass
 * reports TSL-E307. The caller is refused with TSL-E217 either way.
 */

export interface Cell {
  n: number
}

const setThenCheck = (c: Cell, n: number): void => {
  c.n = n
  if (n < 0) throw "negative"
}

export const callsSetThenCheck = (n: number): number => {
  const c: Cell = { n: 0 }
  setThenCheck(c, n)
  return n
}
