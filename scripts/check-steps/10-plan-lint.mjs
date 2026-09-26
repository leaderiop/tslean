import { spawnSync } from "node:child_process"

export const title = "plan schema, dependency graph, and tracker lint"

export function run() {
  const result = spawnSync(process.execPath, ["scripts/check-plan.mjs"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
