import { spawnSync } from "node:child_process"
import { processToolchain, resolveLake } from "../../packages/cli/src/lean/index.ts"
import { reportLeanRun } from "../lib/lean-run.mjs"

export const title = "lake build TsLeanProofs (the proof scaffold compiles) + proof axiom audit and kernel replay"

/** The proofs are what a PROVEN claim rests on, so they get the same merge
 * gate as the libraries (T-P2-45): forbidden tokens, disallowed axioms, and a
 * kernel replay of every declaration outside the toolchain. */
export function run() {
  const build = reportLeanRun(processToolchain(resolveLake()).build(process.cwd(), ["TsLeanProofs"]), "lake build TsLeanProofs failed")
  if (build !== 0) return build
  const audit = spawnSync(process.execPath, ["scripts/check-lean-axioms.mjs", "TsLeanProofs"], { stdio: "inherit" })
  if (audit.error !== undefined) throw audit.error
  return audit.status ?? 1
}
