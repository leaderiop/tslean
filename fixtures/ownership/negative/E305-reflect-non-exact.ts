/**
 * R-Exact (spec 007 §6): reflection over a value whose runtime key set is not its declared type.
 *
 * JS: a `Config` built by `JSON.parse` or passed structurally may carry an excess key
 * (`{ timeout: 1, debug: true }`), so `keyCount` returns 2. A naive translation reads the
 * declaration's one field and returns 1.
 */

export interface Config {
  readonly timeout: number
}

export const keyCount = (raw: Config): number => Object.keys(raw).length
