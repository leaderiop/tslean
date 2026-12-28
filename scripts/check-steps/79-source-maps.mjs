import { spawnSync } from "node:child_process"

export const title = "corpus source maps round-trip (Lean declaration <-> TS span)"
export const lane = "beside-builds"

export function run() {
  const result = spawnSync(
    process.execPath,
    ["--experimental-strip-types", "scripts/check-corpus-sourcemaps.mjs"],
    { stdio: "inherit" },
  )
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
