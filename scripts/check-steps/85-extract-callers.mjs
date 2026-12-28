import { spawnSync } from "node:child_process"

export const title = "type-valid extraction: nothing outside packages/front imports the untyped extractProgram"
export const lane = "beside-tests"

export function run() {
  const result = spawnSync(process.execPath, ["scripts/check-extract-callers.mjs"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
