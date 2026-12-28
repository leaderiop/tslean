/** The random numbers of every test and script that makes its own cases (T-P6-555): the same for the same seed. `state * 1103515245`,
 * which six tests used, is larger than a number holds exactly: the last digits were lost, and 6,000 cases were 307 different ones. */

/** Whole numbers from 0 to 2^32 - 1 (mulberry32). The state takes each of the 2^32 values once before it comes back to the first. */
export function words(seed: number): () => number {
  let state = seed | 0
  return () => {
    state = (state + STEP) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (t ^ (t >>> 14)) >>> 0
  }
}
/** What the state grows by: odd, so it meets every value before one a second time. */
export const STEP = 0x6d2b79f5

/** Numbers from 0 up to 1, without 1. */
export function fractions(seed: number): () => number {
  const next = words(seed)
  return () => next() / 2 ** 32
}

/** Whole numbers from 0 to `n - 1`. */
export function below(seed: number): (n: number) => number {
  const next = fractions(seed)
  return (n) => Math.floor(next() * n)
}
