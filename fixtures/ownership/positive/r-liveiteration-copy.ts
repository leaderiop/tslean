/** R-LiveIteration, safe variant: the loop writes a fresh copy, never the iterated array. */

export const sortedCopyInLoop = (xs: ReadonlyArray<number>, ys: ReadonlyArray<number>): number => {
  let total = 0
  for (const x of xs) {
    total = total + x + ([...ys].sort((a, b) => a - b)[0] ?? 0)
  }
  return total
}
