/**
 * The open tasks about a false statement, read from the plan (T-P6-320, D-32): while there is one, the score is not valid. Such a task is
 * `critical-path` with TSL-S2 as its only KPI, or an edge of gate 0 (`T-P6-316`), where whoever files a false result adds it. The gate itself
 * looks for false statements and is none.
 */
import fs from "node:fs"
import path from "node:path"
import yaml from "js-yaml"

const GATE = "T-P6-316"
const CLOSED = new Set(["done", "dropped"])

/** The open ones among `tasks` (pure), sorted.
 * @param {readonly { id: string, status: string, priority?: string, kpis?: readonly string[] | null, depends_on?: readonly string[] | null }[]} tasks */
export function openAmong(tasks) {
  const edges = new Set(tasks.find((t) => t.id === GATE)?.depends_on ?? [])
  const isOne = (t) => edges.has(t.id) || (t.priority === "critical-path" && (t.kpis ?? []).join() === "TSL-S2")
  return tasks.filter((t) => t.id !== GATE && !CLOSED.has(t.status) && isOne(t)).map((t) => t.id).sort()
}

/** Those of the plan of `repoRoot`. A repository without gate 0 is refused: an empty answer would call the score valid. */
export function openFalseStatements(repoRoot) {
  const files = fs.globSync("{.plan/phases,.tasks/epics}/*/tasks/T-*.md", { cwd: repoRoot })
  const tasks = files.map((file) => /** @type {any} */ (yaml.load(fs.readFileSync(path.join(repoRoot, file), "utf8").split(/^---$/m)[1] ?? "")))
  if (!tasks.some((t) => t?.id === GATE)) throw new Error(`the plan of ${repoRoot} has no ${GATE}, so nothing says which false statements are open`)
  return openAmong(tasks)
}
