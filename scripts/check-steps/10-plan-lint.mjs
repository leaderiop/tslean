import { runPlanLint } from "../lib/plan-lint-run.mjs"
import { defaultGit, defaultRunNode } from "../lib/plan-lint-spawn.mjs"

export const title = "plan schema, dependency graph, and tracker lint"

/** Thin step (runs `node scripts/check-plan.mjs`, with --check-trackers on main): the logic is in scripts/lib/plan-lint-run.mjs, the real processes in the adapter it imports. */
export function run({ root = process.cwd(), env = process.env } = {}) {
  return runPlanLint({ root, env, git: (args) => defaultGit(args, root), runNode: (args) => defaultRunNode(args, root) })
}
