/**
 * R-UniqueParam (spec 007 §4): a parameter is written although a call site passes a shared value.
 *
 * JS: `config` and `alias` are one object, so `aliasObserves()` returns 5. A naive functional
 * translation returns the updated parameter and rebinds only the caller's `config`; `alias` keeps
 * the stale 1.
 *
 * The lowering refuses the field write first (TSL-E314); with `keepReceiverMutation` the pass
 * reports TSL-E301 on `touch`. The caller is refused with TSL-E217 either way.
 */

export interface Config {
  timeout: number
}

const touch = (c: Config): void => {
  c.timeout = 5
}

export const aliasObserves = (): number => {
  const config: Config = { timeout: 1 }
  const alias = config
  touch(config)
  return alias.timeout
}
