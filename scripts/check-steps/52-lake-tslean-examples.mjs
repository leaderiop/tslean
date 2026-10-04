import { spawnSync } from "node:child_process"
import path from "node:path"
import { readdirSync, readFileSync } from "node:fs"
import { resolveLake } from "../../packages/cli/src/lean/index.ts"

export const title = "build TsLean examples, audit axioms, enforce the facade"

export function run() {
  // The example proofs must use the TsLean.Spec facade only: the raw mvcgen
  // tactic stays internal to TsLean.Spec so the Std.WP migration cannot break
  // user-level proof code (ADR-EL-011).
  for (const file of readdirSync(path.join("lean", "TsLean", "Examples")).sort()) {
    const source = readFileSync(path.join("lean", "TsLean", "Examples", file), "utf8")
    if (/\bmvcgen\b/.test(source)) {
      console.error(`check-step 52: ${file} uses the internal mvcgen tactic; use tsl_vcgen`)
      return 1
    }
  }

  const build = spawnSync(resolveLake().path, ["build", "TsLean.Examples"], { stdio: "inherit" })
  if (build.error !== undefined) throw build.error
  if (build.status !== 0) return build.status ?? 1

  // TsLean itself is kernel-audited once, by step 51 (T-TRK-02: it used to be audited here too).
  const audit = spawnSync(process.execPath, ["scripts/check-lean-axioms.mjs", "TsLean.Examples"], {
    stdio: "inherit",
  })
  if (audit.error !== undefined) throw audit.error
  return audit.status ?? 1
}
