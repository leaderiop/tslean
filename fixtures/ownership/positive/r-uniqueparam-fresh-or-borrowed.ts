/** R-UniqueParam, safe variants: a parameter that is only read may be shared, and a written one is
 * passed a fresh literal at every call site. */

export interface Config {
  timeout: number
}

const read = (c: Config): number => c.timeout

export const sharedRead = (): number => {
  const config: Config = { timeout: 1 }
  const alias = config
  return read(config) + alias.timeout
}

/** Accepted by the pass (every call site passes fresh storage); the lowering still refuses the
 * field write (TSL-E314), and the caller with TSL-E217. */
const touch = (c: Config): void => {
  c.timeout = 5
}

export const freshArgument = (): number => {
  touch({ timeout: 1 })
  return 0
}
