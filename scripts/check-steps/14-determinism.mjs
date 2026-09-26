import { spawnSync } from "node:child_process"

export const title = "legacy extraction and emission determinism"

export function run() {
  const result = spawnSync(process.execPath, ["scripts/check-determinism.mjs"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
