/** R-Escape, safe variants: the value is rebuilt instead of written after it escaped, and a local
 * builder is written only before it is moved into the result. */

export interface Config {
  readonly timeout: number
}

export const storeThenZero = (): ReadonlyArray<Config> => {
  const o: Config = { timeout: 30 }
  const zeroed: Config = { ...o, timeout: 0 }
  return [o, zeroed]
}

/** Accepted by the pass (an owned, unescaped local builder) and, since T-P2-31, by the lowering: the
 * push is emitted as a rebinding of `out` (spec 007 §4a). */
export const localBuilder = (): ReadonlyArray<number> => {
  const out: number[] = []
  out.push(1)
  return out
}
