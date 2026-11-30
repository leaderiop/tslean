/** R-ThrowPath, safe variant: the check throws before any update, and the update is a rebuilt
 * value returned to the caller. */

export interface Cell {
  readonly n: number
}

const checkThenSet = (c: Cell, n: number): Cell => {
  if (n < 0) throw "negative"
  return { ...c, n }
}

export const callsCheckThenSet = (n: number): number => {
  const c: Cell = { n: 0 }
  return checkThenSet(c, n).n
}
