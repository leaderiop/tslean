// DoD 17 (T-M0-16): the DoD merge-gate table and the executed `pnpm check`
// chain must agree in both directions — see `spec/scripts/check-dod-table.mjs`.

import { spawnSync } from "node:child_process"

export const title = "DoD table equals the executed check chain"

export function run() {
  const result = spawnSync(process.execPath, ["spec/scripts/check-dod-table.mjs"], {
    stdio: "inherit",
  })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
