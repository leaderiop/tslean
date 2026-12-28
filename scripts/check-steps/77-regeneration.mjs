import { spawnSync } from "node:child_process"

export const title = "regeneration guard: corpus Lean equals a fresh translation"
export const lane = "beside-builds"

export function run() {
  // The corpus-level byte-compare (T-P2-13); `check-regeneration.mjs` is that
  // compare (T-OUT-06 removed the header unit guard it used to run first).
  const guard = spawnSync(process.execPath, ["scripts/check-regeneration.mjs"], { stdio: "inherit" })
  if (guard.error !== undefined) throw guard.error
  return guard.status ?? 1
}
