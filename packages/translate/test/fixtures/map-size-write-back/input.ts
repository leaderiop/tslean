// T-P6-201: `m.size` reads no stored value of a local map, so the map keeps its get-then-push update.

export function sizeAfter(xs: readonly string[]): number {
  const m = new Map<string, number[]>()
  for (const x of xs) {
    const h = m.get(x)
    if (h === undefined) m.set(x, [0])
    else h.push(2)
  }
  return m.size
}

/** The size is read by the very push, and by the `set` that adds the entry. */
export function sizePushed(xs: readonly string[]): Map<string, number[]> {
  const m = new Map<string, number[]>()
  for (const x of xs) {
    const h = m.get(x)
    if (h === undefined) m.set(x, [m.size])
    else h.push(m.size)
  }
  return m
}

/** The size is read between the `get` and the push, by a condition and by a local. */
export function sizeBetween(xs: readonly string[]): Map<string, number[]> {
  const m = new Map<string, number[]>()
  for (const x of xs) {
    const h = m.get(x)
    const n = m.size
    if (h === undefined) m.set(x, [n])
    else if (m.size > 1) h.unshift(n, m.size + 10)
  }
  return m
}
