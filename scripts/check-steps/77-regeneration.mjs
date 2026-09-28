import { spawnSync } from "node:child_process"

export const title = "regeneration guard: corpus Lean equals a fresh translation"

export function run() {
  // T-P0-18/T-P2-07's unit guard, plus the corpus-level byte-compare
  // wired by T-P2-13 (the check-regeneration script runs both).
  const guard = spawnSync(process.execPath, ["scripts/check-regeneration.mjs"], { stdio: "inherit" })
  if (guard.error !== undefined) throw guard.error
  if ((guard.status ?? 1) !== 0) return guard.status ?? 1
  const corpus = spawnSync(
    process.execPath,
    ["--experimental-strip-types", "scripts/gen-corpus-lean.mjs", "--check"],
    { stdio: "inherit" },
  )
  if (corpus.error !== undefined) throw corpus.error
  return corpus.status ?? 1
}
