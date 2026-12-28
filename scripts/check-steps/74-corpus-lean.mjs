import { spawnSync } from "node:child_process"

export const title = "corpus Lean generation matches the committed TsLeanCorpus"
export const lane = "beside-builds"

export function run() {
  // --experimental-strip-types: the generator imports the front end's .ts API.
  const result = spawnSync(
    process.execPath,
    ["--experimental-strip-types", "scripts/gen-corpus-lean.mjs", "--check"],
    { stdio: "inherit" },
  )
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
