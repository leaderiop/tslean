import { spawnSync } from "node:child_process"

export const title = "workspace package typecheck"
export const lane = "beside-builds"

export function run() {
  const result = spawnSync("pnpm", ["typecheck:packages"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
