/**
 * R-Escape (spec 007 §3): a place is written after its root escaped.
 *
 * JS: `o` is stored in `result` and then written, so `storeThenZero()[0].timeout` is 0.
 * A naive functional translation copies `o` into `result` at the push and rebinds `o` at the
 * write, so the returned element still reads 30.
 *
 * The lowering refuses the field write first (TSL-E314; the push on the owned local builder `result`
 * is admitted as a rebinding since T-P2-31); with the test-only `keepReceiverMutation` the pass itself
 * reports TSL-E300.
 */

export interface Config {
  timeout: number
}

export const storeThenZero = (): ReadonlyArray<Config> => {
  const o: Config = { timeout: 30 }
  const result: Config[] = []
  result.push(o)
  o.timeout = 0
  return result
}
