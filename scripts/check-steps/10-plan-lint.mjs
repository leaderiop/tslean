import { execFileSync, spawnSync } from "node:child_process"
import { currentBranch, trackerFlags, trackerLogLine } from "../lib/plan-lint-trackers.mjs"

export const title = "plan schema, dependency graph, and tracker lint"

const defaultGit = (args, root) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
const defaultRunNode = (args, root) => {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}

/** Trackers must be fresh only on `main` (see scripts/lib/plan-lint-trackers.mjs). */
export function run({ root = process.cwd(), env = process.env, git = (args) => defaultGit(args, root), runNode = (args) => defaultRunNode(args, root) } = {}) {
  const branch = currentBranch(git)
  const flags = trackerFlags({ branch, env })
  console.log(trackerLogLine(flags, branch))
  return runNode(["scripts/check-plan.mjs", ...flags])
}
