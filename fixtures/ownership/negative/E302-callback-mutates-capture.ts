/**
 * R-Capture (spec 007 §9): a closure writes a local it captures.
 *
 * JS: the callback increments the shared `n`, so `countItems([1, 2, 3])` is 3. A naive functional
 * translation hands the closure a snapshot of `n` and returns 0.
 */

export const countItems = (items: ReadonlyArray<number>): number => {
  let n = 0
  items.forEach(() => {
    n += 1
  })
  return n
}
