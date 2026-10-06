import { spawnSync } from "node:child_process"

export const title = "built-in ids parsed only by the catalogue"

export function run() {
  const result = spawnSync(process.execPath, ["scripts/check-builtin-ids.mjs"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
