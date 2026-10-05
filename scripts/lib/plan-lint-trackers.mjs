// Process-free logic of check-step 10 (T-TRK-11), importable by tests that must stay in the unit project.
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

/** The one log line that tells which form ran. */
export function trackerLogLine(flags, branch) {
  const label = branch === undefined ? "unknown branch" : `branch ${branch}`
  return flags.length > 0 ? `plan-lint: trackers must be fresh (${label})` : `plan-lint: trackers advisory (${label})`
}
