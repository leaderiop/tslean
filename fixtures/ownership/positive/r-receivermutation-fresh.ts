/** R-ReceiverMutation, safe variants: the mutated operand is fresh storage nobody else holds. */

export const sortedCopy = (xs: ReadonlyArray<number>): ReadonlyArray<number> => [...xs].sort((a, b) => a - b)

export const freshMap = (k: string): number => new Map<string, number>().set(k, 1).size

/** The owned local builder (spec 007 §4a, T-P2-31): one name holds the map, its entry is written back
 * by the get-then-push idiom, and it is moved out at the return. Emitted as a rebinding of `groups`. */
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
