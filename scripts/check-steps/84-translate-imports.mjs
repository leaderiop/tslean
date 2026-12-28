import { spawnSync } from "node:child_process"

export const title = "translator interface: nothing outside packages/translate imports packages/translate/src/* but its entry"
export const lane = "beside-tests"

export function run() {
  const result = spawnSync(process.execPath, ["scripts/check-translate-imports.mjs"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
