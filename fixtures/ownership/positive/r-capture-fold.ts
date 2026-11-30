/** R-Capture, safe variants: the count is a fold, and a closure captures a local assigned only
 * before the closure is created. */

export const countItems = (items: ReadonlyArray<number>): number => items.reduce((n) => n + 1, 0)

export const capturedAfterAssignment = (items: ReadonlyArray<number>): number => {
  let n = 0
  n = items.length
  const read = (): number => n
  return read()
}
