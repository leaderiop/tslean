import { spawnSync } from "node:child_process"
import { LeanToolchainError, LeanToolchainMismatch, LeanToolchainMissing, checkToolchainVersion, processToolchain, resolveLake, toolchainHint } from "../../packages/cli/src/lean/index.ts"

export const title = "build the TsLean library"

export function run() {
  // C07.10: the lean that builds is the one lean-toolchain pins; fail early on a mismatch.
  let lake
  try {
    lake = resolveLake()
    checkToolchainVersion(processToolchain(lake), process.cwd())
  } catch (error) {
    if (error instanceof LeanToolchainMissing || error instanceof LeanToolchainMismatch) console.error(toolchainHint(error))
    else if (error instanceof LeanToolchainError) console.error(error.message)
    else throw error
    return 2
  }
  const result = spawnSync(lake.path, ["build", "TsLean"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
