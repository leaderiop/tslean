import path from "node:path"
import { fileURLToPath } from "node:url"

export const title = "DRT mutation report .reports/tsl/drt/mutation.json is fresh: its corpus digest equals the current corpus (drt-mutation.mjs --check-fresh, T-RUN-07, TSL-S3)"

/** T-RUN-07 (D-06, D-11, ADR-EL-014). The committed DRT harness mutation report
 * (`.reports/tsl/drt/mutation.json`) is the output of a full
 * `node scripts/drt-mutation.mjs --jobs 3` run (about 4 to 6 hours), so it is
 * never part of `pnpm check`. What the check does make is the cheap comparison:
 * `--check-fresh` recomputes the report's `corpus` digest from the generated
 * corpus (`lean/TsLeanCorpus/Apps/*.lean`) and the synthetic backward program,
 * exactly as a run writes it, and fails when the committed report carries
 * another one. It runs no mutant, builds no Lean and writes no tracked file.
 * A change to the corpus text therefore regenerates the report in its own diff.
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
