import { LeanToolchainError, LeanToolchainMismatch, LeanToolchainMissing, checkToolchainVersion, processToolchain, resolveLake, toolchainHint } from "../../packages/cli/src/lean/index.ts"
import { reportLeanRun } from "../lib/lean-run.mjs"
import { COUNT_PROGRAM, importProblems } from "../lib/tslean-imports.mjs"

export const title = "build the TsLean library, and count the modules it loads"

export function run() {
  // C07.10: the lean that builds is the one lean-toolchain pins; fail early on a mismatch.
  let lean
  try {
    lean = processToolchain(resolveLake())
    checkToolchainVersion(lean, process.cwd())
  } catch (error) {
    if (error instanceof LeanToolchainMissing || error instanceof LeanToolchainMismatch) console.error(toolchainHint(error))
    else if (error instanceof LeanToolchainError) console.error(error.message)
    else throw error
    return 2
  }
  const built = reportLeanRun(lean.build(process.cwd(), ["TsLean"]), "lake build TsLean failed")
  if (built !== 0) return built
  const problems = importProblems(process.cwd(), lean.elaborate(process.cwd(), COUNT_PROGRAM))
  for (const problem of problems) console.error(problem)
  return problems.length === 0 ? 0 : 1
}
