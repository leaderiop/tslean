// T-P6-201: a read of the size admits no other use of the map.

/** The iteration hands out the stored arrays. */
export function iterated(xs: readonly string[]): number {
  const m = new Map<string, number[]>()
  for (const x of xs) {
    const h = m.get(x)
    if (h === undefined) m.set(x, [0])
    else h.push(2)
  }
  let total = m.size
  for (const entry of m) total += entry[1].length
  return total
}

/** `m.forEach` hands the stored arrays to its callback. */
export function visited(xs: readonly string[]): number {
  const m = new Map<string, number[]>()
  for (const x of xs) {
    const h = m.get(x)
    if (h === undefined) m.set(x, [0])
    else h.push(2)
  }
  m.forEach((v) => v.length)
  return m.size
}

/** The other name holds the array the push writes. */
export function kept(xs: readonly string[], k: string): number {
  const m = new Map<string, number[]>()
  const saved = m.get(k)
  for (const x of xs) {
    const h = m.get(x)
    if (h === undefined) m.set(x, [m.size])
    else h.push(2)
  }
  return m.size + (saved === undefined ? 0 : saved.length)
}
