import { spawnSync } from "node:child_process"
import path from "node:path"

const lake = path.join(process.env.HOME ?? "", ".elan/bin/lake")

export const title = "lake build TsLeanCorpus (every corpus module builds) + whole-library axiom audit"

/** A REAL gate (T-P2-09-F4): the whole library must build, so any red corpus
 * module fails `pnpm check` loudly, and the whole library must be free of
 * `axiom` / `sorry` / `admit` / `native_decide` and of non-allowlisted axiom
 * dependencies. Nothing here is skippable or advisory. */
export function run() {
  const build = spawnSync(lake, ["build", "TsLeanCorpus"], { stdio: "inherit" })
  if (build.error !== undefined) throw build.error
  if ((build.status ?? 1) !== 0) {
    console.error("lake build TsLeanCorpus failed: at least one corpus module does not build")
    return build.status ?? 1
  }
  const audit = spawnSync(process.execPath, ["scripts/check-lean-axioms.mjs", "TsLeanCorpus"], { stdio: "inherit" })
  if (audit.error !== undefined) throw audit.error
  return audit.status ?? 1
}
