import { processToolchain, resolveLake } from "../../packages/cli/src/lean/index.ts"
import { reportLeanRun } from "../lib/lean-run.mjs"
import { removeOldCompiled } from "../lib/old-compiled.mjs"

export const title = "no compiled file of another commit lies beside the builds"

/** After the Lake builds (50 to 80-lake-oracle), before the tests: what a test finds compiled is made from the sources (T-P6-713). The two small libraries that
 * those steps leave out are built here; every `verify` loads the second one. */
export function run() {
  const lean = processToolchain(resolveLake())
  const built = reportLeanRun(lean.build(process.cwd(), ["EffectLean", "TsLeanJudge"]), "lake build EffectLean TsLeanJudge failed")
  if (built !== 0) return built
  const removed = removeOldCompiled(process.cwd(), lean)
  if (removed.length > 0) console.log(`old-compiled-files: ${removed.length} modules were compiled from other sources and nobody builds them here; their compiled files are removed: ${removed.join(", ")}`)
  return 0
}
