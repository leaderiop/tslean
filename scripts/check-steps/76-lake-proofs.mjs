import { spawnSync } from "node:child_process"
import { resolveLake } from "../../packages/cli/src/lean/index.ts"

export const title = "lake build TsLeanProofs (the proof scaffold compiles) + proof axiom audit and kernel replay"

/** The proofs are what a PROVEN claim rests on, so they get the same merge
 * gate as the libraries (T-P2-45): forbidden tokens, disallowed axioms, and a
 * kernel replay of every declaration outside the toolchain. */
export function run() {
  const build = spawnSync(resolveLake().path, ["build", "TsLeanProofs"], { stdio: "inherit" })
  if (build.error !== undefined) throw build.error
  if ((build.status ?? 1) !== 0) return build.status ?? 1
  const audit = spawnSync(process.execPath, ["scripts/check-lean-axioms.mjs", "TsLeanProofs"], { stdio: "inherit" })
  if (audit.error !== undefined) throw audit.error
  return audit.status ?? 1
}
