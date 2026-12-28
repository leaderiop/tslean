import { spawnSync } from "node:child_process"

export const title = "emitted loop examples match the translator, and Node agrees with the proved statements"
export const lane = "beside-builds"

export function run() {
  // T-P2-35: `lean/TsLean/Examples/EmittedLoops.lean` must be the current
  // emission of the loop fixture (so `EmittedLoopProofs.lean`, built by step
  // 52, is about the real output), and every proved statement is re-checked
  // against fresh Node runs of the fixture. --experimental-strip-types: the
  // generator imports the front end's and the translator's .ts API.
  const result = spawnSync(
    process.execPath,
    ["--experimental-strip-types", "scripts/gen-loop-examples.mjs", "--check"],
    { stdio: "inherit" },
  )
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
