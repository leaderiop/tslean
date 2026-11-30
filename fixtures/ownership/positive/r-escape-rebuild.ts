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

/** Accepted by the pass (an owned, unescaped local builder); the lowering still refuses the push
 * (TSL-E313) until the update is emitted. */
export const localBuilder = (): ReadonlyArray<number> => {
  const out: number[] = []
  out.push(1)
  return out
}
