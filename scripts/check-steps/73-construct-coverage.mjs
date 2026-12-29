import { spawnSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const title = "construct coverage: each sample of EL-COMP-016 is modelled, opaque or refused as its comment and the table say, and docs/unsupported-features.md is made from them (T-P6-329, TSL-C4)"

/** T-P6-329. The samples are `packages/front/test/fixtures/construct-coverage/`, and the judge is the vitest file below. The full check does not run
 * it here too: its tests run or reuse the file, and the step is red when they did not find it green (`judgedBy`). */
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

export const judgedBy = "packages/front/test/construct-coverage.test.ts"
export const VITEST_ARGV = Object.freeze(["node_modules/vitest/vitest.mjs", "run", judgedBy])

/** `spawn` is injectable for a test (the default is the real `spawnSync`). */
export function run({ spawn = spawnSync } = {}) {
  const result = spawn(process.execPath, [...VITEST_ARGV], { cwd: REPO_ROOT, stdio: ["ignore", "inherit", "inherit"] })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
