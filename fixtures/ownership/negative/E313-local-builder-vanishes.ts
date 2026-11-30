/**
 * R-ReceiverMutation (spec 007 §4a): a receiver-mutating built-in on a value other names hold.
 *
 * JS: `groupByHead([["a", "x"], ["b", "y"], ["a", "z"]])` is `Map { a => [["x"], ["z"]], b => [["y"]] }`.
 * A naive translation lowers `set` and `push` to calls whose results are discarded, and the emitted
 * function returns the empty map.
 */

export const groupByHead = (tails: ReadonlyArray<ReadonlyArray<string>>): Map<string, string[][]> => {
  const groups = new Map<string, string[][]>()
  for (const tail of tails) {
    const h = tail[0]
    if (h === undefined) continue
    const e = groups.get(h)
    if (e === undefined) groups.set(h, [tail.slice(1)])
    else e.push(tail.slice(1))
  }
  return groups
}
