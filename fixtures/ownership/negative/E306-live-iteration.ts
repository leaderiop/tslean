/**
 * R-LiveIteration (spec 007 §7): the loop body pushes onto the array it iterates.
 *
 * JS: for-of is live over the array's storage, so the pushed elements are visited too and
 * `visits()` is 4. A naive translation iterates a snapshot of `[1, 2]` and returns 2.
 *
 * The lowering refuses the push on the local first (TSL-E313); with `keepReceiverMutation` the
 * pass reports TSL-E306.
 */

export const visits = (): number => {
  const a = [1, 2]
  let n = 0
  for (const x of a) {
    if (x < 3) a.push(x + 3)
    n = n + 1
  }
  return n
}
