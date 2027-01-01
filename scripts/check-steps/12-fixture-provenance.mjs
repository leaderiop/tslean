import { spawnSync } from "node:child_process"

export const title = "every fixture folder has its file in fixtures/provenance/"

export function run() {
  const result = spawnSync(process.execPath, ["scripts/check-fixture-provenance.mjs"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
