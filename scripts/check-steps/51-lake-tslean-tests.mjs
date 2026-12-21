import { spawnSync } from "node:child_process"
import { processToolchain, resolveLake } from "../../packages/cli/src/lean/index.ts"
import { reportLeanRun } from "../lib/lean-run.mjs"

export const title = "build TsLean tests and audit axioms"

export function run() {
  const build = reportLeanRun(processToolchain(resolveLake()).build(process.cwd(), ["TsLean.Tests"]), "lake build TsLean.Tests failed")
  if (build !== 0) return build

  const audit = spawnSync(process.execPath, ["scripts/check-lean-axioms.mjs", "TsLean"], {
    stdio: "inherit",
  })
  if (audit.error !== undefined) throw audit.error
  return audit.status ?? 1
}
