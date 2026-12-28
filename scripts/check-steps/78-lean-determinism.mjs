import { spawnSync } from "node:child_process"

export const title = "Lean output determinism: two-process byte comparison of the corpus and its source maps"
export const lane = "beside-builds"

export function run() {
  // The gate, then its self-test: the comparator must go red on an injected
  // byte difference (a comparator that cannot fail proves nothing).
  for (const args of [["--lean"], ["--lean", "--self-test"]]) {
    const result = spawnSync(process.execPath, ["scripts/check-determinism.mjs", ...args], { stdio: "inherit" })
    if (result.error !== undefined) throw result.error
    if ((result.status ?? 1) !== 0) return result.status ?? 1
  }
  return 0
}
