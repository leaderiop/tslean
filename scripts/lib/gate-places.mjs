/** What the landing places know of each other (T-P6-832, PROTOCOL §9.2): a task belongs to one of them, and the dear test files of a round do not run for a task that another one judges. */
import { mkdirSync, renameSync, writeFileSync } from "node:fs"
import path from "node:path"
import { processStart } from "./check-slots.mjs"
import { git, readJson, recordsOf, runs } from "./gate-paths.mjs"

/** The branch of a landing place, where scripts/gate-together.mjs puts the branches of a round side by side. */
const isPlace = (branch) => /^refs\/heads\/tsl\/together-/.test(branch)
const fileOf = (root) => path.join(recordsOf(root), "round.json")

/** Writes down that this process judges `tasks` in the worktree `root`, with the commit it stands at. It holds as long as the process lives; `ok` is what came out, for who stands on that commit.
 * `green` is the last commit before it that was green here: before the merge the round stands on `main` with new hashes, and the other place still on that one (T-P6-856). */
export function noteRound(root, tasks, ok = null) {
  const file = fileOf(root)
  const before = readJson(file)
  const commit = git(root, "rev-parse", "HEAD")
  const green = before?.ok === true ? before.commit : before?.green
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(`${file}.${process.pid}`, JSON.stringify({ tasks, commit, ok, green: ok === false && green === commit ? undefined : green, pid: process.pid, started: processStart(process.pid), since: ok === null ? Date.now() : (before?.since ?? Date.now()) }))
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

/**
 * May the round of `root` count its own changes from `base` on, and not from `main` (T-P6-841)? Null, or why not. A round that begins before the other place has merged stands on the head of that
 * one, and its files are not of these tasks. Any other commit is refused: below one of their own choice nobody would see what a branch changes outside its touches.
 */
export function notABase(root, base) {
  const holds = (commit, head) => git(root, "merge-base", commit, head) === commit
  if (!holds(base, git(root, "rev-parse", "HEAD"))) return "this round does not stand on it"
  if (holds(base, git(root, "rev-parse", "main"))) return null
  const isJudged = (other) => {
    const round = readJson(fileOf(other.root))
    return round?.green === base || (round?.commit === base && (round.ok === true || (round.ok === null && runs(round))))
  }
  return worktrees(root).some((other) => other.root !== root && isPlace(other.branch) && isJudged(other)) ? null : "no other landing place judges it now or has found it green, and it is not on main"
}
