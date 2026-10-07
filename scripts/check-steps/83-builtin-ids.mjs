// Check step 83 is DoD merge-gate 47: `node scripts/check-builtin-ids.mjs`, run here in process (scripts/check-builtin-ids.mjs
// exports `main`, whose return value is the process exit code of that command).
import { main } from "../check-builtin-ids.mjs"

export const title = "built-in ids parsed only by the catalogue"

/**
 * Runs the gate in this process (no child process, no cwd-relative path) and returns its exit status.
 * @param {string[]} [argv] the gate's arguments (`--root <dir>`, `--self-test`); the runner passes none
 */
export function run(argv = []) {
  return main(argv)
}
