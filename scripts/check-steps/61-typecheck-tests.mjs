import { spawnSync } from "node:child_process"

export const title = "typecheck of tests/ and features/, against a list that only shrinks"
export const lane = "beside-builds"

export function run() {
  const result = spawnSync(process.execPath, ["scripts/check-test-types.mjs"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
