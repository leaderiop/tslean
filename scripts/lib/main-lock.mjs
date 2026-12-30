/**
 * The lock over `main` (PROTOCOL §5): the folder `.git/tsl-main.lock` of the primary checkout. Every commit on `main` is made under it.
 * `scripts/with-main-lock.mjs` holds it for a command, `scripts/gate.mjs --merge` for a merge.
 *
 * Making the folder takes the lock, as the shell snippets did that this replaces, and the sentinel waits for it too. The file `owner`
 * in it says who holds it: one line of JSON with the process and its start time, so that a lock whose owner was killed can be told from
 * one that is held. Such a lock is taken over, and that is said, only when the primary checkout has no change of a tracked file and git holds
 * no lock of its own: then the killed command left nothing half done. An owner without a process, or of another machine, is never taken over.
 *
 * A TAKEOVER LEAVES THE FOLDER WHERE IT IS, and moves the file `owner` away. One file can be moved once, so of all that wait only one gets the owner
 * they judged dead; one that comes later gets the file of the new owner, sees that, and puts it back.
 */
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { existsSync, linkSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { setTimeout } from "node:timers/promises"
import { ownerProvablyDead, processStart } from "./check-slots.mjs"

/** Tells a command that the lock is held for it. */
export const HELD = "TSL_MAIN_LOCK_HELD"

/** Held for seconds. Who waits this long should look, not wait on. */
export const WAIT_MS = 10 * 60_000
const POLL_MS = 500
const SAY_MS = 30_000

export class LockRefused extends Error {}

/**
 * The process group of a command that was started detached, `pid`, at the time `start`, as `follow` gives it. `send` gives false when
 * nothing of it is left, and after `close`. The number of a group that has ended can become that of another program, so no signal goes
 * to one whose first process has another start time (T-P6-714). A first process that is gone says nothing against the group: while one
 * of its processes runs, nobody else gets the number.
 */
export function groupOfCommand(pid, start, { startOf = processStart, kill = (group, signal) => process.kill(group, signal) } = {}) {
  let open = true
  const ours = () => {
    const now = startOf(pid)
    return now === null || now === start
  }
  return {
    /** @param {NodeJS.Signals | 0} signal */
    send: (signal) => {
      if (!open || (signal !== 0 && !ours())) return false
      try {
        return kill(-pid, signal)
      } catch {
        return false // It has ended.
      }
    },
    close: () => {
      open = false
    },
  }
}

const git = (cwd, ...args) => {
  const { status, stdout, stderr } = spawnSync("git", args, { cwd, encoding: "utf8" })
  if (status !== 0) throw new LockRefused(`git ${args.join(" ")} failed in ${cwd}: ${stderr.trim()}`)
  return stdout
}

/** The primary checkout of the repository that `from` is in, from any of its worktrees. */
export const primaryCheckout = (from) => path.resolve(git(from, "worktree", "list", "--porcelain").split("\n")[0].slice("worktree ".length))

const textOf = (file) => {
  try {
    return readFileSync(file, "utf8")
  } catch {
    return null
  }
}
const ownerOf = (text) => {
  try {
    const owner = JSON.parse(text)
    return typeof owner === "object" ? owner : null
  } catch {
    return null
  }
}

/** Takes the lock of a dead owner over. False when another process was first. */
function takeOver(primary, lock, dead, say) {
  const { who, what, pid } = ownerOf(dead)
  // Without `--no-optional-locks` the status takes `index.lock` for a moment, and another waiter would see an unfinished command in it (T-P6-460).
  const left = [...(existsSync(path.join(primary, ".git", "index.lock")) ? [".git/index.lock"] : []), ...git(primary, "--no-optional-locks", "status", "--porcelain", "--untracked-files=no").split("\n").filter((line) => line !== "")]
  if (left.length > 0) throw new LockRefused(`${lock} was left by ${who} (${what}), whose process ${pid} is gone, and the primary checkout is not clean: ${left.map((line) => line.trim()).join(", ")}. Put it right, then remove the lock`)
  const mine = path.join(lock, `dead-${process.pid}-${randomBytes(4).toString("hex")}`)
  try {
    renameSync(path.join(lock, "owner"), mine)
  } catch (error) {
    if (error.code === "ENOENT") return false
    throw error
  }
  if (textOf(mine) !== dead) {
    try {
      linkSync(mine, path.join(lock, "owner")) // not a rename: the new owner may have written a newer one, with the group of its command
    } catch (error) {
      if (error.code !== "ENOENT" && error.code !== "EEXIST") throw error // ENOENT: the new owner is done already
    }
    rmSync(mine, { force: true })
    return false
  }
  say(`took over the lock of ${who} (${what}): its process ${pid} is gone, and the primary checkout is clean`)
  return true
}

/**
 * Holds the lock of `primary` while `work` runs, and gives what it returns. Released when `work` ends or throws, and when this process exits.
 * `work` gets `follow(pid)`: the lock is not free before the process group of that number has ended too, also when this process is killed.
 */
export async function withMainLock({ primary, who, what, waitMs = WAIT_MS, say }, work) {
  const lock = path.join(primary, ".git", "tsl-main.lock")
  if (process.env[HELD] === lock) throw new LockRefused("the lock is held for this command already: it cannot take it again")
  const own = { who, what, at: new Date().toISOString(), pid: process.pid, procStart: processStart(process.pid), host: os.hostname() }
  const file = path.join(lock, "owner")
  const since = performance.now()
  let said = -Infinity
  for (;;) {
    try {
      mkdirSync(lock)
      break
    } catch (error) {
      if (error.code !== "EEXIST") throw error
    }
    const text = textOf(file)
    const owner = ownerOf(text)
    if (owner !== null && ownerProvablyDead(owner) && takeOver(primary, lock, text, say)) break
    const waited = performance.now() - since
    const holder = owner === null ? (text?.trim() || "an owner without a name") : `${owner.who} (${owner.what}, process ${owner.pid}, since ${owner.at})`
    if (waited >= waitMs) throw new LockRefused(`${lock} is still held by ${holder} after ${Math.round(waited / 1000)} s`)
    if (waited - said >= SAY_MS) {
      said = waited
      say(`waiting for the lock of ${holder}`)
    }
    await setTimeout(POLL_MS)
  }
  const release = () => rmSync(lock, { recursive: true, force: true, maxRetries: 3 })
  process.once("exit", release) // a handler of a signal ends the process this way
  try {
    writeFileSync(file, `${JSON.stringify(own)}\n`)
    // Whole or not at all: who waits may read it now.
    const rewrite = (owner) => {
      writeFileSync(path.join(lock, "next"), `${JSON.stringify(owner)}\n`)
      renameSync(path.join(lock, "next"), file)
    }
    const follow = (group) => {
      rewrite({ ...own, group }) // at once: the command runs already, and to ask for its start time takes a process
      const groupStart = processStart(group)
      rewrite({ ...own, group, groupStart })
      return groupStart
    }
    return await work({ lock, follow })
  } finally {
    process.removeListener("exit", release)
    release()
  }
}
