import { spawnSync } from "node:child_process"

export const title = "lake build TsLeanProofs (the proof scaffold compiles, axiom-clean by construction)"

export function run() {
  const result = spawnSync(process.env.HOME + "/.elan/bin/lake", ["build", "TsLeanProofs"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
