import { spawnSync } from "node:child_process"

export const title = "Lean seam: one toolchain module behind its doors (one lake discovery, no lake or lean spawned by name outside packages/cli/src/lean)"
export const lane = "beside-tests"

export function run() {
  const result = spawnSync(process.execPath, ["scripts/check-lean-seam.mjs"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
