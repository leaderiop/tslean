// COMPATIBILITY SHIM. The `.tasks` validator (rules V1–V10 of D-01) and the `.tasks/TRACKER.md` renderer now live
// in `scripts/check-plan.mjs` (T-TRK-01), which `pnpm check` runs. This file only keeps the old command line working
// for in-flight claims, handoff checks and task files that still cite it, with the same exit codes and the same
// "tracker: ..." output:
//
//   node .tasks/tracker.mjs            # exit 1 on any `.tasks` error or a stale .tasks/TRACKER.md
//   node .tasks/tracker.mjs --write    # regenerate .tasks/TRACKER.md (only when there are no `.tasks` errors)
//
// Prefer `node scripts/check-plan.mjs [--write] [--check-trackers]` (it handles both roots). Delete this shim once
// no task file or agent prompt cites `.tasks/tracker.mjs` (filed as a follow-up by T-TRK-01).
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { loadPlan, renderTasksTracker, validatePlan } from "../scripts/check-plan.mjs"

export function run({ root = process.cwd(), write = false } = {}) {
  const plan = loadPlan(root)
  const result = validatePlan(plan)
  const trackerFile = path.join(root, ".tasks", "TRACKER.md")
  const rendered = result.tasksErrors.length === 0 ? renderTasksTracker(plan, result) : undefined
  let stale = false
  if (rendered !== undefined) {
    if (write) writeFileSync(trackerFile, rendered)
    else stale = !existsSync(trackerFile) || readFileSync(trackerFile, "utf8") !== rendered
  }
  return { plan, result, stale }
}

export function main(argv = process.argv.slice(2), root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")) {
  const unknown = argv.filter((argument) => argument !== "--write" && argument !== "--check")
  if (unknown.length > 0) {
    console.error(`tracker: unknown argument(s): ${unknown.join(" ")}`)
    return 1
  }
  const { plan, result, stale } = run({ root, write: argv.includes("--write") })
  for (const warning of result.tasksWarnings) console.warn(`tracker: warning: ${warning}`)
  for (const error of result.tasksErrors) console.error(`tracker: error: ${error}`)
  if (result.tasksErrors.length > 0) return 1
  if (stale) {
    console.error("tracker: error: .tasks/TRACKER.md is stale; run `node .tasks/tracker.mjs --write`")
    return 1
  }
  const own = plan.tasks.filter((task) => task.root === "tasks").length
  console.log(`tracker: ${own} tasks, ${plan.findings.size} findings, ${plan.decisions.size} decisions valid${result.tasksWarnings.length > 0 ? ` (${result.tasksWarnings.length} warning(s))` : ""}`)
  return 0
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main()
}
