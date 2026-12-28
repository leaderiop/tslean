import path from "node:path"
import { fileURLToPath } from "node:url"

export const title = "DRT mutation report .reports/tsl/drt/mutation.json is what a complete, passing, default run gives for the current mutants and modules; which results are older than a change of the library or the harness is said (drt-mutation.mjs --check-fresh --scope program, T-RUN-07, T-TRK-45, T-P6-402, D-22, D-35, TSL-S3)"
export const lane = "beside-builds"

/** T-RUN-07, T-TRK-45, T-P6-402 (D-06, D-22, D-35, ADR-EL-014). The committed DRT harness mutation report is the output of
 * `node scripts/drt-mutation.mjs --jobs 3` (hours when every mutant runs), so the run is never part of `pnpm check`. This
 * step makes the cheap comparison: it runs no mutant, builds no Lean and writes no tracked file.
 *
 * Each result of the report has a key over all it depends on (`scripts/lib/drt-mutation-key.mjs`). The step FAILS when
 * the mutant list, the edit or the reach of a mutant, or an input of the modules it runs is not that of the key (their
 * Lean, their oracles, their TSIR, their TypeScript), and when the report is partial, non-default, failed or
 * inconsistent. It SAYS, and does not fail, when results are older than a change of an input that all of them share: the
 * library, `Shapes.lean`, the harness, a version. Such a change comes several times a day, and each would cost a run of
 * every mutant (D-35). `node scripts/drt-mutation.mjs --check-fresh` without `--scope program` fails on both.
 *
 * In-process (no child process): `checkFresh` is imported from the script. The
 * `root` option is for the tests (default: this repository). */
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

export async function run({ root = REPO_ROOT } = {}) {
  const { DEFAULT_OUT, checkFresh, readReport, summaryOf } = await import("../drt-mutation.mjs")
  const r = checkFresh(root, undefined, undefined, { scope: "program" })
  if (r.code !== 0) {
    console.error(r.message)
    return r.code
  }
  console.log(r.message)
  // T-P6-411: what the report leaves unsaid is said beside it, and held to the committed ceiling.
  const { report } = readReport(path.join(root, DEFAULT_OUT))
  console.log(`drt-mutation: ${summaryOf(report.totals)}`)
  const { countsOfMutation, reportCeilings } = await import("../lib/drt-ceilings.mjs")
  return reportCeilings(root, countsOfMutation(report))
}
