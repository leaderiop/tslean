import { spawnSync } from "node:child_process"

export const title = "ts-lean report: the corpus's combined per-property claims report, re-judged (TSL-S8; T-CLAIM-05, EL-COMP-013 §7)"

/** The gate builds the corpus's combined report in a temporary directory (verify, analyze, drt pr, report) and
 * re-judges every level from the evidence it records (`scripts/check-report-claims.mjs`); it writes no tracked
 * file and skips nothing: a failing sub-command fails the step. */
export function run() {
  const result = spawnSync(process.execPath, ["scripts/check-report-claims.mjs"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
