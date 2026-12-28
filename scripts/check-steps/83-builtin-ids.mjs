import { main } from "../check-builtin-ids.mjs"

export const title = "built-in ids parsed only by the catalogue"
export const lane = "beside-builds"

/**
 * Runs the gate in this process (no child process, no cwd-relative path) and returns its exit status.
 * @param {string[]} [argv] the gate's arguments (`--root <dir>`, `--self-test`); the runner passes none
 */
export function run(argv = []) {
  return main(argv)
}
