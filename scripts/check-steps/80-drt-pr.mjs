import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

export const title = "ts-lean drt --profile pr (DRT gate: Node vs the Lean oracle on every exported corpus function)"

/** T-P4-05 (ADR-EL-014, EL-COMP-009 §8, TSL-S3). The PR profile runs every
 * exported corpus function on its seeded cases in Node (the real TypeScript)
 * and in the `tsl-oracle` (the generated Lean) and fails on any divergence,
 * any flaky divergence and any harness error (an oracle request error, a
 * protocol violation, a module that does not load). Outcomes outside the
 * model are counted, never passed. The command builds `tsl-oracle` itself
 * (incremental after step 75). The reports go to a temporary directory:
 * a check step writes no tracked file. */
export function run() {
  const out = mkdtempSync(path.join(tmpdir(), "tsl-drt-pr-"))
  try {
    const result = spawnSync(
      process.execPath,
      ["--experimental-strip-types", "packages/cli/src/main.ts", "drt", "--profile", "pr", "--jobs", "2", "--out", out],
      { stdio: ["ignore", "inherit", "inherit"] },
    )
    if (result.error !== undefined) throw result.error
    return result.status ?? 1
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
}
