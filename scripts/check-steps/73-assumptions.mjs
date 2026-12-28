import { spawnSync } from "node:child_process"

export const title = "assumption-completeness lint (TSL-S4): 0 undeclared assumptions"
export const lane = "beside-builds"

export function run() {
  // --experimental-strip-types: the engine imports the front end's .ts API.
  const result = spawnSync(
    process.execPath,
    ["--experimental-strip-types", "scripts/check-assumptions.mjs"],
    { stdio: "inherit" },
  )
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
