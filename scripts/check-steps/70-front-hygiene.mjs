import { spawnSync } from "node:child_process"

export const title = "front-end AST and corpus-name hygiene"
export const lane = "beside-builds"

export function run() {
  const result = spawnSync(process.execPath, ["scripts/check-front-hygiene.mjs"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
