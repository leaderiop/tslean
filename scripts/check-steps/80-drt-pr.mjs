import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { TSLEAN_FILES, TSLEAN_OPTIONAL, TS_LEAN_FILES, TS_LEAN_OPTIONAL } from "../lib/step-record.mjs"

export const title = "ts-lean drt --profile pr (DRT gate: Node vs the Lean oracle on every exported corpus function)"

/** T-P4-05 (ADR-EL-014, EL-COMP-009 §8, TSL-S3). The PR profile runs every
 * exported corpus function on its seeded cases in Node (the real TypeScript)
 * and in the `tsl-oracle` (the generated Lean) and fails on any divergence,
 * any flaky divergence and any harness error (an oracle request error, a
 * protocol violation, a module that does not load). Outcomes outside the
 * model are counted, never passed. The command builds `tsl-oracle` itself
 * (incremental after step 75). The reports go to a temporary directory:
 * a check step writes no tracked file.
 *
 * T-P4-13 (EL-COMP-009 §8.6): the run is held to the committed PR report
 * (`--pin`): a declaration whose outside count of a reason rises above it
 * fails the gate, so a translation defect whose only effect is a model
 * failure is caught. A declaration with more cases stopped early than the pin
 * has fails too: a rise could be hidden in one (T-P6-408, `--full-limits`
 * decides). A change that legitimately raises an outside count
 * re-pins by regenerating the report (`ts-lean drt --profile pr`, then commit
 * `.reports/tsl/drt/pr.json`) and justifies the rise in its handoff. */
/** The committed PR report the run is held to (the outside pin). */
export const PIN = ".reports/tsl/drt/pr.json"

/** What the result depends on (scripts/lib/step-record.mjs). */
export const inputs = {
  files: [...TS_LEAN_FILES, ...TSLEAN_FILES, "lean/TsLeanCorpus.lean", "lean/TsLeanCorpus", "fixtures/apps", "fixtures/golden/tsir", PIN],
  optional: [...TS_LEAN_OPTIONAL, ...TSLEAN_OPTIONAL],
  tools: ["lean"],
}

/** The `ts-lean drt` argv of the gate, reports written to `out`. */
export function drtArgv(out) {
  return ["--experimental-strip-types", "packages/cli/src/main.ts", "drt", "--profile", "pr", "--pin", PIN, "--out", out]
}

/** `spawn` is injectable for tests/check-step-80-pin.test.ts (the default is the real `spawnSync`). */
export function run({ spawn = spawnSync } = {}) {
  const out = mkdtempSync(path.join(tmpdir(), "tsl-drt-pr-"))
  try {
    const result = spawn(process.execPath, drtArgv(out), { stdio: ["ignore", "inherit", "inherit"] })
    if (result.error !== undefined) throw result.error
    return result.status ?? 1
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
}
