import { spawnSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const title = "unsound programs: each program whose TypeScript type says something false is refused, leaves the model or gives Node's value (T-P6-309, TSL-S2)"

/** T-P6-309. The programs are `packages/translate/test/fixtures/unsound-programs/`, and the judge is the vitest file below: it
 * runs each program in Node and evaluates its emitted Lean term, together with the others and alone. The full check
 * does not run it here too: its tests run or reuse the file, and the step is red when they did not find it green (`judgedBy`). The step gives the soundness gate (T-P6-316) and a reviewer (PROTOCOL §9.2) one command to name. `lean-probe.ts` keeps Lean's
 * answers while neither the emitted text nor the library changes (T-P6-531); `TSL_LEAN_PROBE_CACHE=off` asks Lean again. */
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

export const judgedBy = "packages/translate/test/unsound-programs.test.ts"
export const VITEST_ARGV = Object.freeze(["node_modules/vitest/vitest.mjs", "run", judgedBy])

/** `spawn` is injectable for a test (the default is the real `spawnSync`). */
export function run({ spawn = spawnSync } = {}) {
  const result = spawn(process.execPath, [...VITEST_ARGV], { cwd: REPO_ROOT, stdio: ["ignore", "inherit", "inherit"] })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
