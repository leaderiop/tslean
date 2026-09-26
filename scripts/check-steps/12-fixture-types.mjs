import { spawnSync } from "node:child_process"

export const title = "fixture TypeScript errors match the shrinking baseline"

export function run() {
  const result = spawnSync(process.execPath, ["scripts/check-fixture-types.mjs"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
