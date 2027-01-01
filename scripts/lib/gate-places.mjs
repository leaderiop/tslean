/** What the landing places know of each other (T-P6-832, PROTOCOL §9.2): a task belongs to one of them, and the dear test files of a round do not run for a task that another one judges. */
import { mkdirSync, renameSync, writeFileSync } from "node:fs"
import path from "node:path"
import { processStart } from "./check-slots.mjs"
import { git, readJson, recordsOf, runs } from "./gate-paths.mjs"

/** The branch of a landing place, where scripts/gate-together.mjs puts the branches of a round side by side. */
const isPlace = (branch) => /^refs\/heads\/tsl\/together-/.test(branch)
const fileOf = (root) => path.join(recordsOf(root), "round.json")

/** Writes down that this process judges `tasks` in the worktree `root`. It holds as long as the process lives. */
export function noteRound(root, tasks) {
  const file = fileOf(root)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(`${file}.${process.pid}`, JSON.stringify({ tasks, pid: process.pid, started: processStart(process.pid), since: Date.now() }))
  renameSync(`${file}.${process.pid}`, file)
}

/** The worktrees of this repository that stand on a branch: `[{ root, branch }]`. */
const worktrees = (root) =>
  git(root, "worktree", "list", "--porcelain").split("\n\n").flatMap((entry) => {
    const [at, branch] = ["worktree", "branch"].map((word) => new RegExp(`^${word} (.+)$`, "m").exec(entry)?.[1])
    return at === undefined || branch === undefined || /^prunable/m.test(entry) ? [] : [{ root: at, branch }]
  })

/**
 * Another place that judges one of the tasks of the round of `root`, `{ root, tasks }`, or null. Of two places with one task the one that began later is told, so that
 * one of them goes on. A worktree that is no place judges for its author, and nobody waits for that.
 */
export function judgedElsewhere(root) {
  const all = worktrees(root)
  const mine = readJson(fileOf(root))
  if (mine === null || !all.some((each) => each.root === root && isPlace(each.branch))) return null
  for (const other of all) {
    if (other.root === root || !isPlace(other.branch)) continue
    const round = readJson(fileOf(other.root))
    if (round === null || !runs(round) || round.since > mine.since || (round.since === mine.since && other.root > root)) continue
    const tasks = round.tasks.filter((task) => mine.tasks.includes(task))
    if (tasks.length > 0) return { root: other.root, tasks }
  }
  return null
}
