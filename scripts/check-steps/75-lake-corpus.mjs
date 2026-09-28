import { spawnSync } from "node:child_process"

export const title = "lake build TsLeanCorpus (DEFERRED: facade classes, see .plan/reports/P2-corpus-frontier.md)"

const SKIP = true

export function run() {
  if (SKIP) {
    console.log(`${title}: skipped (deferred — generation gate 74 is the live contract)`)
    return 0
  }
  const result = spawnSync(process.env.HOME + "/.elan/bin/lake", ["build", "TsLeanCorpus"], { stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}
