import { spawnSync } from "node:child_process"
import { TSLEAN_FILES, TSLEAN_OPTIONAL, TS_LEAN_FILES, TS_LEAN_OPTIONAL } from "../lib/step-record.mjs"

export const title = "ts-lean report: the corpus's combined per-property claims report, re-judged (TSL-S8; T-CLAIM-05, EL-COMP-013 §7)"
export const lane = "beside-tests"

/** What the result depends on (scripts/lib/step-record.mjs). */
export const inputs = {
  files: [
    ...TS_LEAN_FILES,
    ...TSLEAN_FILES,
    "lean/TsLeanCarry.lean",
    "lean/TsLeanCarry",
    "lean/TsLeanCorpus.lean",
    "lean/TsLeanCorpus",
    "proof/TsLeanProofs.lean",
    "proof/TsLeanProofs",
    "fixtures",
    ".reports/tsl/drt/pr.json",
    "scripts/check-report-claims.mjs",
  ],
  optional: [...TS_LEAN_OPTIONAL, ...TSLEAN_OPTIONAL],
  tools: ["lean"],
}

/** The gate builds the corpus's combined report in a temporary directory (verify, analyze, drt pr, report) and
 * re-judges every level from the evidence it records (`scripts/check-report-claims.mjs`); it writes no tracked
 * file and skips nothing: a failing sub-command fails the step. A check that reuses nothing, the first of a day on `main`
 * among them, also compares two runs of `analyze` over the whole corpus (T-P6-531). `spawn` and `env` are injectable for a test. */
export function run({ spawn = spawnSync, env = process.env } = {}) {
  const result = spawn(process.execPath, ["scripts/check-report-claims.mjs", ...(env.TSL_CHECK_FRESH === "1" ? ["--twice"] : [])], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
