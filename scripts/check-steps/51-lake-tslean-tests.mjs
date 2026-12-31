import { spawnSync } from "node:child_process"
import { processToolchain, resolveLake } from "../../packages/cli/src/lean/index.ts"
import { reportLeanRun } from "../lib/lean-run.mjs"
import { TSLEAN_FILES, TSLEAN_OPTIONAL, TS_LEAN_OPTIONAL } from "../lib/step-record.mjs"

export const title = "build TsLean tests and audit axioms"

/** What the result depends on (scripts/lib/step-record.mjs). Reused, the step leaves `TsLean.Tests` unbuilt: no later step
 * needs it (step 50 builds `TsLean`, and every other step builds what it needs itself). What lies there of another commit, step 80-old-compiled-files removes. */
export const inputs = {
  files: [...TSLEAN_FILES, "package.json", "packages/cli/package.json", "packages/cli/src/lean", "scripts/check-lean-axioms.mjs", "scripts/lib/handed-over.mjs", "scripts/lib/lean-run.mjs"],
  optional: [...TSLEAN_OPTIONAL, ...TS_LEAN_OPTIONAL, "packages/cli/src/package.json"],
  tools: ["lean"],
}

export function run() {
  // What the text alone shows comes before the build, which takes minutes (T-P6-753).
  const text = spawnSync(process.execPath, ["scripts/check-lean-axioms.mjs", "--text", "TsLean"], { stdio: "inherit" })
  if (text.error !== undefined) throw text.error
  if (text.status !== 0) return text.status ?? 1

  const build = reportLeanRun(processToolchain(resolveLake()).build(process.cwd(), ["TsLean.Tests"]), "lake build TsLean.Tests failed")
  if (build !== 0) return build

  const audit = spawnSync(process.execPath, ["scripts/check-lean-axioms.mjs", "TsLean"], {
    stdio: "inherit",
  })
  if (audit.error !== undefined) throw audit.error
  return audit.status ?? 1
}
