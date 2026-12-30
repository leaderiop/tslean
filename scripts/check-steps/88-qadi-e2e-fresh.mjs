import { spawnSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { qadiInputs } from "../lib/qadi-snapshot.mjs"
import { FIGURE_FILE, figuresIn } from "../lib/qadi-figure.mjs"
import { TSLEAN_FILES, TSLEAN_OPTIONAL, TS_LEAN_FILES, TS_LEAN_OPTIONAL } from "../lib/step-record.mjs"

export const title = "the published number of qadi (.reports/tsl/census/qadi-e2e.json and the documents that print it) equals a fresh run of tsl-census.mjs --translate (TSL-C1, T-P6-584)"
export const lane = "beside-tests"

/** T-P6-584. The generator with `--check` measures the whole core of the pinned qadi again and compares: exit 1 for a stale file, for
 * a document with another sentence and for a run that fails, and no tracked file is written. Extraction and translation always run
 * (15 to 20 s of processor time). Lean (over 100 s) is asked again only when what it would be asked changed, by a record of its own
 * (`sameForLean`, scripts/tsl-census-e2e.mjs). Without the pinned commit it is a skip with a notice, as step 71.
 *
 * The refresh is `node scripts/tsl-census.mjs --translate`, committed in the change that moves the number (never a hand edit). */
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

/** What of this repository the result depends on. */
export const FILES = Object.freeze([
  ...TS_LEAN_FILES,
  ...TSLEAN_FILES,
  FIGURE_FILE,
  "scripts/qadi-pin.json",
  "scripts/tsl-census.mjs",
  "scripts/tsl-census-e2e.mjs",
  ...["handed-over", "left-files", "marks", "qadi-figure", "qadi-publish", "qadi-snapshot", "step-record", "worker-result"].map((name) => `scripts/lib/${name}.mjs`),
])

/** What the result depends on (scripts/lib/step-record.mjs). Throws where the step would skip. */
export function inputs({ root, env }) {
  const qadi = qadiInputs({ root, env })
  return {
    files: [...FILES, ...qadi.files],
    optional: [...TS_LEAN_OPTIONAL, ...TSLEAN_OPTIONAL],
    tools: ["git", "lean"],
    // Of the documents only the sentence: whoever writes elsewhere in them, as a commit of the plan does, changes no result (T-P6-684).
    values: { ...qadi.values, written: figuresIn(root) },
  }
}

/** The generator's argv (after `node`), run from the repository root. */
export const CENSUS_ARGV = Object.freeze(["--experimental-strip-types", "scripts/tsl-census.mjs", "--translate", "--check"])

/** `spawn` is injectable for tests/qadi-e2e-fresh.test.ts. The step measures the commit of scripts/qadi-pin.json, whatever QADI_SRC
 * and QADI_PIN name.
 *
 * @param {{ spawn?: (command: string, args: string[], options: import("node:child_process").SpawnSyncOptions) => { status: number | null, error?: Error }, env?: NodeJS.ProcessEnv }} [options] */
export function run({ spawn = spawnSync, env = process.env } = {}) {
  const { QADI_SRC: _, QADI_PIN: __, ...rest } = env
  const result = spawn(process.execPath, [...CENSUS_ARGV], { cwd: REPO_ROOT, env: rest, stdio: ["ignore", "inherit", "inherit"] })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
