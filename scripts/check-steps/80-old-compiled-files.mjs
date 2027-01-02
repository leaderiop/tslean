import { processToolchain, resolveLake } from "../../packages/cli/src/lean/index.ts"
import { makeWhole } from "../lib/old-compiled.mjs"

export const title = "no compiled file of another commit lies beside the builds"

/** After the Lake builds (50 to 80-lake-oracle), before the tests: what a test finds compiled is made from the sources (T-P6-713). Those steps have built nearly all of it. The gate of a
 * change without a Lean file, and a new worktree, run this step alone, and then it builds all that is missing (T-P6-885). */
export function run() {
  const { status, removed } = makeWhole(process.cwd(), processToolchain(resolveLake()))
  if (removed.length > 0) console.log(`old-compiled-files: ${removed.length} modules were compiled from other sources and nobody builds them here; their compiled files are removed: ${removed.join(", ")}`)
  return status
}
