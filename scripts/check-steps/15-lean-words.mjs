import { spawnSync } from "node:child_process"

export const title = "the text of the Lean sources: no word that goes around the kernel (the audits after the builds read it again)"

/** The libraries that the steps after a build audit; tests/check-steps-fail.test.ts holds the two together. */
export const LIBRARIES = ["TsLean", "TsLean.Examples", "TsLeanCorpus", "TsLeanCorpus.Oracle", "TsLeanProofs"]

export function run() {
  const result = spawnSync(process.execPath, ["scripts/check-lean-axioms.mjs", "--text", ...LIBRARIES], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
