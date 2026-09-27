// Verifies that the generated Lean grid tests are current with their
// generators (scripts/grids/<area>.mjs). Runs before the lake build steps so
// an out-of-date committed grid fails `pnpm check` deterministically, without
// building anything.

import { spawnSync } from "node:child_process"

export const title = "verify generated Lean grids are current"

export function run() {
  const result = spawnSync(process.execPath, ["scripts/gen-lean-grids.mjs", "--check"], {
    stdio: "inherit",
  })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
