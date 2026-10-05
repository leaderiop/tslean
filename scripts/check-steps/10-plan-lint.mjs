import { execFileSync, spawnSync } from "node:child_process"

export const title = "plan schema, dependency graph, and tracker lint"

/**
 * T-TRK-11. The generated trackers are fresh-or-fail only on `main`; on a task branch they are stale by design
 * (PROTOCOL §2, §5), so there a stale tracker stays a warning.
 *
 * Returns ["--check-trackers"] or []. `TSL_CHECK_TRACKERS=1|0` overrides in both directions; otherwise the flag is on
 * iff `branch` is exactly `main`. A detached HEAD ("HEAD"), any other name, an empty or unknown branch all give [].
 */
export function trackerFlags({ branch, env = {} }) {
  const override = env.TSL_CHECK_TRACKERS
  if (override === "1") return ["--check-trackers"]
  if (override === "0") return []
  return branch === "main" ? ["--check-trackers"] : []
}

/** The branch name from `git rev-parse --abbrev-ref HEAD`; undefined when git fails or prints nothing. */
export function currentBranch(git) {
  try {
    const out = git(["rev-parse", "--abbrev-ref", "HEAD"])
    const name = typeof out === "string" ? out.trim() : ""
    return name === "" ? undefined : name
  } catch {
    return undefined
  }
}

const defaultGit = (args, root) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
const defaultRunNode = (args, root) => {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}

/** `git` and `runNode` are injectable for tests. `runNode(args)` runs `node <args>` and returns its exit status. */
export function run({ root = process.cwd(), env = process.env, git = (args) => defaultGit(args, root), runNode = (args) => defaultRunNode(args, root) } = {}) {
  const branch = currentBranch(git)
  const flags = trackerFlags({ branch, env })
  const label = branch === undefined ? "unknown branch" : `branch ${branch}`
  console.log(flags.length > 0 ? `plan-lint: trackers must be fresh (${label})` : `plan-lint: trackers advisory (${label})`)
  return runNode(["scripts/check-plan.mjs", ...flags])
}
