// TSIR determinism gate (T-P0-11): verify the TSIR serializer produces
// byte-identical output across two separate extraction runs.

import { spawnSync } from "node:child_process"

export const title = "TSIR determinism: two-process byte comparison"
export const lane = "beside-builds"

export function run() {
  const result = spawnSync(process.execPath, ["scripts/check-determinism.mjs", "--tsir"], {
    stdio: "inherit",
  })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
