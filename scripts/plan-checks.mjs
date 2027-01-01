/**
 * All the checks of the plan: the one command for whoever has a change of the plan alone, of task files or the protocol (T-P6-601, T-P6-724). GitHub runs it for such a push
 * (scripts/ci-scope.mjs), the gate before every merge, and the sentinel (PROTOCOL §9.2).
 *
 *   node scripts/plan-checks.mjs                    on `main`: the trackers have to be fresh
 *   node scripts/plan-checks.mjs --branch <task>…   on the branch of these tasks: the trackers are made at the landing, and the changed files stay inside `touches`
 *
 * The tests are those that read these files as they are: `PLAN_READERS` of scripts/lib/gate-rules.mjs, which scripts/check-gate-readers.mjs holds against
 * the records of what each test reads. All checks run, also after a red one. Exit code 1: one is red. GREEN SAYS NOTHING ABOUT THE CODE.
 */
import { spawnSync } from "node:child_process"
import path from "node:path"
import { PLAN_READERS } from "./lib/gate-rules.mjs"

/** The commands; `tasks` are those of a branch, null on `main`. With `--above <commit>` behind them the touches are held against the commits above that one (T-P6-841).
 * @param {readonly string[] | null} [tasks] */
export const planChecks = (tasks = null) => [
  ["node", "scripts/check-plan.mjs", ...(tasks === null ? ["--check-trackers"] : ["--touches-diff", ...tasks])],
  ["npx", "vitest", "run", ...PLAN_READERS],
]

/** Runs all `checks`, says which are red, and returns the exit code. */
export function runChecks(checks, root) {
  const red = checks.filter(([command, ...words]) => {
    console.log(`\nplan-checks: ${[command, ...words].join(" ")}`)
    return spawnSync(command, words, { cwd: root, stdio: "inherit" }).status !== 0
  })
  console.log(red.length === 0 ? "\nplan-checks: the checks of the plan are green. THE CODE WAS NOT CHECKED." : `\nplan-checks: RED: ${red.map((words) => words.join(" ")).join("; ")}`)
  return red.length === 0 ? 0 : 1
}

if (import.meta.main) {
  const [mode, ...tasks] = process.argv.slice(2)
  if (mode !== undefined && mode !== "--branch") {
    console.error("usage: node scripts/plan-checks.mjs [--branch <task>… [--above <commit>]]")
    process.exitCode = 2
  } else process.exitCode = runChecks(planChecks(mode === undefined ? null : tasks), path.resolve(import.meta.dirname, ".."))
}
