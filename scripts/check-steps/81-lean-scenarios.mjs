import { spawnSync } from "node:child_process"
import { TSLEAN_FILES, TSLEAN_OPTIONAL, TS_LEAN_FILES, TS_LEAN_OPTIONAL } from "../lib/step-record.mjs"

export const title = "recorded Lean scenarios equal the real toolchain's answers (lean-scenarios --check)"
export const lane = "beside-tests"

/** What the result depends on (scripts/lib/step-record.mjs). */
export const inputs = {
  files: [...TS_LEAN_FILES, ...TSLEAN_FILES, "lean/TsLeanJudge.lean", "lean/TsLeanCorpus.lean", "lean/TsLeanCorpus", "packages/cli/test/fixtures/lean", "scripts/lean-scenarios.mjs", "scripts/lib/left-files.mjs"],
  optional: [...TS_LEAN_OPTIONAL, ...TSLEAN_OPTIONAL, "packages/cli/test/package.json", "packages/cli/test/fixtures/package.json"],
  tools: ["lean"],
}

/** T-PIPE-03 (D-07 Decision 6). `recordedToolchain` is trusted only because
 * this step replays every `tsl-lean-scenario/0` recording through the real
 * toolchain and fails on any difference. It runs after steps 75 and 76, so
 * `TsLean` and the corpus are built (the scenarios require the repository).
 * The scenarios are materialized in temporary directories: nothing tracked is
 * written. A toolchain bump fails here until the recordings are re-recorded:
 * node scripts/lean-scenarios.mjs --write */
export function run() {
  const result = spawnSync(process.execPath, ["scripts/lean-scenarios.mjs", "--check"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
