import { spawnSync } from "node:child_process"
import path from "node:path"

const lake = path.join(process.env.HOME ?? "", ".elan/bin/lake")

export const title = "build TsLean tests and audit axioms"

export function run() {
  const build = spawnSync(lake, ["build", "TsLean.Tests"], { stdio: "inherit" })
  if (build.error !== undefined) throw build.error
  if (build.status !== 0) return build.status ?? 1

  const audit = spawnSync(process.execPath, ["scripts/check-lean-axioms.mjs", "TsLean"], {
    stdio: "inherit",
  })
  if (audit.error !== undefined) throw audit.error
  return audit.status ?? 1
}
