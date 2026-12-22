import path from "node:path"
import { fileURLToPath } from "node:url"

export const title = "DRT mutation report .reports/tsl/drt/mutation.json is the report of one complete, passing, default run of the current corpus and mutant list (drt-mutation.mjs --check-fresh, T-RUN-07, T-TRK-45, D-22, TSL-S3)"

/** T-RUN-07, T-TRK-45 (D-06, D-22, ADR-EL-014). The committed DRT harness mutation
 * report (`.reports/tsl/drt/mutation.json`) is the output of a full
 * `node scripts/drt-mutation.mjs --jobs 3` run (hours), so the run is never part of
 * `pnpm check`. What the check does make is the cheap comparison: `--check-fresh`
 * recomputes the report's `corpus` digest (`lean/TsLeanCorpus/Apps/*.lean` and the
 * synthetic backward program) and the current mutant list, exactly as a run does,
 * and fails when the report has another digest or other mutant ids, a `selection`,
 * a non-default profile, seed or case count, totals that are not those of its
 * mutants, or a survivor, an error, or a wrong or stale equivalence claim. It runs
 * no mutant, builds no Lean and writes no tracked file. A change to the corpus text
 * or to the mutant list therefore regenerates the report in its own diff.
 *
 * It does not see a change of the DRT harness, `lean/TsLean/**` or the
 * `EQUIVALENT` register, nor a change of a corpus `Oracle.lean` file that leaves
 * the mutant ids alone (D-22 M1).
 *
 * In-process (no child process): `checkFresh` is imported from the script. The
 * `root` option is for tests/drt-mutation-fresh.test.ts (default: this
 * repository). */
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

export async function run({ root = REPO_ROOT } = {}) {
  const { checkFresh } = await import("../drt-mutation.mjs")
  const r = checkFresh(root)
  if (r.code === 0) console.log(r.message)
  else console.error(r.message)
  return r.code
}
