#!/usr/bin/env node
/**
 * Runs a command under the lock over `main` (PROTOCOL §5), IN THE PRIMARY CHECKOUT, from whichever worktree it is called:
 *
 *   node scripts/with-main-lock.mjs --who <agent> --what <operation> -- <command> [argument ...]
 *   node scripts/with-main-lock.mjs --who <agent> --what claim -- bash -eu -s <<'SH'
 *   ...
 *   SH
 *
 * When the command moved `main`, the plan and its trackers are checked before the lock is released (T-P6-453). With an error that main did not have before,
 * `main` goes back to where it was (T-P6-715): the exit code is 1, and the commits stay under a name that is said. A stale tracker is such an error:
 * `node scripts/check-plan.mjs --write` makes them, and they belong into the commit that changed a task file. Where the way back could lose something, main stays,
 * and that is said (`takeBack`). It cannot be asked before the commits are on main: a command is promised the primary checkout, on main.
 *
 * It waits for the lock, says for whom, and gives up after 10 minutes (`--wait <seconds>`). The lock is released however the command
 * ends. A lock whose owner was killed is taken over when the primary checkout is clean, see `scripts/lib/main-lock.mjs`.
 *
 * Exit code: that of the command; 128 and the number of the signal when one ended it; 3 when the command did not run.
 */
import { spawn, spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { setTimeout as pause } from "node:timers/promises"
import { parseArgs } from "node:util"
import { groupOfCommand, HELD, LockRefused, primaryCheckout, WAIT_MS, withMainLock } from "./lib/main-lock.mjs"

const say = (line) => console.error(`with-main-lock: ${line}`)
/** How long a command may take to end after a signal. */
const END_MS = 10_000

function options() {
  const at = process.argv.indexOf("--")
  const usage = "node scripts/with-main-lock.mjs --who <agent> --what <operation> [--wait <seconds>] -- <command>"
  if (at === -1 || at === process.argv.length - 1) throw new LockRefused(`no command. Usage: ${usage}`)
  let values
  try {
    ;({ values } = parseArgs({ args: process.argv.slice(2, at), options: { who: { type: "string" }, what: { type: "string" }, wait: { type: "string" } } }))
  } catch (error) {
    throw new LockRefused(`${error.message}. Usage: ${usage}`)
  }
  if (!values.who || !values.what) throw new LockRefused(`--who and --what are needed: who waits reads them. Usage: ${usage}`)
  const waitMs = values.wait === undefined ? WAIT_MS : Number(values.wait) * 1000
  if (!(waitMs >= 0)) throw new LockRefused("--wait takes seconds")
  return { who: values.who, what: values.what, waitMs, command: process.argv.slice(at + 1) }
}

/** The command in a process group of its own, so that a signal reaches all it started. Resolves to the exit code. */
function run([program, ...args], { cwd, lock, follow }) {
  return new Promise((resolve, reject) => {
    let group = null
    let over = false
    let ended = null
    let timer
    // First: a signal that came between the start and this would end this process alone, and the command would go on without the lock (T-P6-507).
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
      process.on(signal, () => {
        if (group === null) return
        // What it left in its group is being ended already, and a timer from here would fire when the group is long gone (T-P6-715).
        if (over) return say(`${signal} came after the command had ended: this ends by itself, after a look at the plan`)
        ended ??= signal
        group.send(signal)
        timer ??= setTimeout(() => group.send("SIGKILL"), END_MS)
      })
    }
    const child = spawn(program, args, { cwd, stdio: "inherit", detached: true, env: { ...process.env, PWD: cwd, [HELD]: lock } })
    child.on("error", (error) => reject(new LockRefused(`${program} did not start: ${error.message}`)))
    child.on("exit", async (code, signal) => {
      over = true
      group.ended()
      clearTimeout(timer)
      // What the command left running in its group would go on without the lock: end it, and wait until it has ended.
      const since = performance.now()
      for (let next = "SIGTERM"; group.send(next) && performance.now() - since < 2 * END_MS; await pause(20)) next = performance.now() - since < END_MS ? 0 : "SIGKILL"
      resolve(ended !== null || code === null ? 128 + os.constants.signals[ended ?? signal] : code)
    })
    if (child.pid === undefined) return
    group = groupOfCommand(child.pid)
    follow(child.pid)
  })
}

const git = (cwd, ...args) => spawnSync("git", args, { cwd, encoding: "utf8" })
const mainOf = (cwd) => git(cwd, "rev-parse", "refs/heads/main").stdout.trim()
const short = (commit) => commit.slice(0, 9)

/** What is wrong with the plan in a checkout, a line each, without the warnings. */
function errorsOfPlan(cwd) {
  const { status, stderr } = spawnSync("node", ["scripts/check-plan.mjs", "--check-trackers"], { cwd, encoding: "utf8", maxBuffer: 1 << 28 })
  if (status === 0) return []
  const lines = (stderr ?? "").split("\n").filter((line) => line.trim() !== "" && !line.includes(" warning: "))
  return lines.length > 0 ? lines : ["the check of the plan failed, and does not say why"]
}
/** The same for commits, in a work copy of their own with the installed packages of the primary checkout; null when there is none. */
function errorsAt(primary, commits) {
  let copy
  try {
    copy = mkdtempSync(path.join(os.tmpdir(), "tsl-plan-of-main-"))
  } catch {
    return null // no room
  }
  try {
    if (git(primary, "worktree", "add", "-q", "--detach", copy, commits[0]).status !== 0) return null
    symlinkSync(path.join(primary, "node_modules"), path.join(copy, "node_modules"))
    return commits.map((commit) => (git(copy, "checkout", "-q", "--detach", commit).status === 0 ? errorsOfPlan(copy) : null))
  } finally {
    git(primary, "worktree", "remove", "--force", copy)
    rmSync(copy, { recursive: true, force: true })
  }
}
const holds = (lock) => {
  try {
    return JSON.parse(readFileSync(path.join(lock, "owner"), "utf8")).pid === process.pid
  } catch {
    return false
  }
}
/**
 * Moves `main` and the primary checkout from `after` back to `before`, and gives null, or why it did not: then nothing has moved. Files that are not committed there are
 * somebody's work: `--keep` never writes over one, and refuses.
 */
function takeBack(cwd, lock, before, after) {
  if (git(cwd, "merge-base", "--is-ancestor", before, after).status !== 0) return "it does not come after the main from before"
  const count = (...more) => git(cwd, "rev-list", "--count", `${before}..${after}`, ...more).stdout
  if (git(cwd, "rev-parse", "-q", "--verify", "refs/remotes/origin/main").status === 0 && count("--not", "refs/remotes/origin/main") !== count()) return "some of it is on origin/main already"
  if (git(cwd, "symbolic-ref", "-q", "HEAD").stdout.trim() !== "refs/heads/main") return "the primary checkout is not on main"
  if (!holds(lock)) return "the lock is not held any more"
  if (mainOf(cwd) !== after) return "main has moved since the command ended"
  const { status, stderr } = git(cwd, "reset", "-q", "--keep", before)
  if (status !== 0) return stderr.trim()
  // Git notes the tip that it left. Somebody who does not ask for the lock can have made a commit in the last moment, and it went back too.
  const left = git(cwd, "rev-parse", "ORIG_HEAD").stdout.trim()
  if (left !== after) {
    git(cwd, "update-ref", `refs/tsl/taken-back/${left.slice(0, 12)}`, left)
    say(`A COMMIT MADE WITHOUT THE LOCK WENT BACK WITH THE OTHERS: ${left}. It is kept as refs/tsl/taken-back/${left.slice(0, 12)}`)
  }
  return null
}

/** Runs the command, and then, when it moved `main`, asks whether the plan on it is right. */
async function runAndCheck(command, { cwd, lock, follow }) {
  const before = mainOf(cwd)
  const code = await run(command, { cwd, lock, follow })
  const after = mainOf(cwd)
  if (after === before) return code
  const errors = errorsOfPlan(cwd)
  if (errors.length === 0) return code
  const red = (text) => {
    say(`${text}\n${errors.join("\n")}\nIs a tracker stale: node scripts/check-plan.mjs --write, and commit .plan/TRACKER.md and .tasks/TRACKER.md, under the lock`)
    return code === 0 ? 1 : code
  }
  const stays = (why) => red(`main HAS MOVED, and THE PLAN ON IT IS RED. Repair it now. It was not taken back: ${why}:`)
  // The checkout has files that are not committed too, so the commits are asked alone.
  const [now, old] = errorsAt(cwd, [after, before]) ?? [null, null]
  if (now === null || old === null) return stays("the commits could not be looked at in a work copy")
  if (now.length === 0) return stays("the commits are right, and a file that is not committed is not")
  // A red plan can be repaired in steps.
  if (now.every((line) => old.includes(line))) return red("main HAS MOVED, and THE PLAN ON IT IS RED. It was so before, with these errors, and the commits stay:")
  // First a name for the commits, then the way back: ended in between, nothing is lost.
  const name = `refs/tsl/taken-back/${after.slice(0, 12)}`
  const why = git(cwd, "update-ref", name, after).status === 0 ? takeBack(cwd, lock, before, after) : "git gave the commits no name"
  if (why === null) return red(`main WAS TAKEN BACK to ${short(before)}: the commits made the plan red. They are kept as ${name} (git cherry-pick ${short(before)}..${name}):`)
  git(cwd, "update-ref", "-d", name)
  return stays(why)
}

try {
  const { who, what, waitMs, command } = options()
  const primary = primaryCheckout(import.meta.dirname)
  process.exitCode = await withMainLock({ primary, who, what, waitMs, say }, (held) => runAndCheck(command, { cwd: primary, ...held }))
} catch (error) {
  if (!(error instanceof LockRefused)) throw error
  say(`REFUSED: ${error.message}`)
  process.exitCode = 3
}
