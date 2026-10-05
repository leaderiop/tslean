// Process-free body of check-step 10 (T-TRK-13). `git` and `runNode` are required and have no defaults, so a caller
// (a unit test) can never fall into a real process by omission; scripts/lib/ holds the real ones, bound by the step.
import { currentBranch, trackerFlags, trackerLogLine } from "./plan-lint-trackers.mjs"

/** Trackers must be fresh only on `main` (see ./plan-lint-trackers.mjs). Returns the status of the one check-plan run. */
export function runPlanLint({ root, env, git, runNode }) {
  const branch = currentBranch(git)
  const flags = trackerFlags({ branch, env })
  console.log(trackerLogLine(flags, branch))
  return runNode(["scripts/check-plan.mjs", ...flags])
}
