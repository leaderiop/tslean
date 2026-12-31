import { spawnSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { TSLEAN_FILES, TSLEAN_OPTIONAL, TS_LEAN_FILES, TS_LEAN_OPTIONAL } from "../lib/step-record.mjs"

export const title = "generality census .reports/tsl/census/generality/ equals a fresh run of tsl-census.mjs --corpus generality (D-14, TSL-C3)"
export const lane = "beside-tests"

/** What the result depends on (scripts/lib/step-record.mjs). */
export const inputs = {
  files: [
    ...TS_LEAN_FILES,
    ...TSLEAN_FILES,
    "fixtures/generality",
    ".reports/tsl/census/generality",
    "scripts/tsl-census.mjs",
    "scripts/tsl-census-generality.mjs",
    "scripts/tsl-census-against-node.mjs",
    "scripts/lib/census-generality.mjs",
    "scripts/lib/census-against-node.mjs",
    "scripts/lib/census-score.mjs",
    "scripts/lib/open-false-statements.mjs",
    "node_modules/js-yaml",
    "node_modules/.pnpm/js-yaml@*",
    "node_modules/.pnpm/argparse@*",
    "packages/translate/test/fixtures/unsound-programs/expected-failures.json",
    "scripts/lib/handed-over.mjs",
    "scripts/lib/left-files.mjs",
    "scripts/lib/qadi-snapshot.mjs",
    "scripts/lib/worker-result.mjs",
  ],
  optional: [...TS_LEAN_OPTIONAL, ...TSLEAN_OPTIONAL],
  tools: ["lean"],
}

/** T-TRK-40 (D-14, D-11). The committed generality census
 * (`.reports/tsl/census/generality/census.json` and `report.md`) is a
 * regenerated artifact: a deterministic function of the vendored corpus
 * `fixtures/generality/**` and this repository's code. The step re-runs its
 * generator with `--check`, which compares the fresh files with the committed
 * ones byte for byte and exits 1 when either is stale; it writes no tracked
 * file. The refresh is `node scripts/tsl-census.mjs --corpus generality`,
 * committed in the change that moves the census (never a hand edit, R5).
 *
 * With no `fixtures/generality/<lib>/tsconfig.ts-lean.json`, the generator
 * prints "skipping gracefully" and exits 0; the step keeps that behaviour
 * (it passes the child's exit code through unchanged). */
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

/** The generator's argv (after `node`), run from the repository root. */
export const CENSUS_ARGV = Object.freeze(["scripts/tsl-census.mjs", "--corpus", "generality", "--check"])

/** `spawn` is injectable for tests/census-generality-fresh.test.ts (the default is the real `spawnSync`).
 * @param {{ spawn?: (command: string, args: string[], options: { cwd: string, stdio?: import("node:child_process").StdioOptions }) => { status: number | null, error?: Error | undefined } }} [options] */
export function run({ spawn = spawnSync } = {}) {
  const result = spawn(process.execPath, [...CENSUS_ARGV], { cwd: REPO_ROOT, stdio: ["ignore", "inherit", "inherit"] })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
