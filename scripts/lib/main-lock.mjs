/**
 * The lock over `main` (PROTOCOL §5): `.git/tsl-main.lock` of the primary checkout. Every commit on `main` is made under it.
 * `scripts/with-main-lock.mjs` holds it for a command, `scripts/gate.mjs --merge` for a merge; the sentinel waits until it is no folder.
 *
 * THE LOCK COMES WITH ITS OWNER AND GOES IN ONE STEP (T-P6-752), so that a holder may be killed at any moment. It is a link to a folder beside it that
 * has the file `owner` already: to make a link fails when anything has the name, where a rename onto an empty folder would succeed. To give it back, the
 * link gets another name. What a killed process leaves beside the lock is cleared by the next holder.
 *
 * `owner` says who holds it: one line of JSON with the process and its start time, so that a lock whose owner was killed can be told from
 * one that is held. Such a lock is taken over, and that is said, only when the primary checkout has no change of a tracked file and git holds
 * no lock of its own: then the killed command left nothing half done. An owner without a process, or of another machine, is never taken over.
 *
 * A TAKEOVER LEAVES THE LOCK WHERE IT IS, and changes the owner in it, one process at a time. It moves the file `owner` to `moved` before it writes its own:
 * the copies of this file in older worktrees take over without asking for the turn, and one file can be moved once, so only one gets the owner
 * that was judged dead. Who gets the file of a new owner puts it back. Killed in between, it leaves `moved`, or `dead-<pid>-…` in the older
 * copies, and no owner: the next one goes on from there.
 */
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { closeSync, existsSync, linkSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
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
 * The process group of a command that was started detached, `pid`. `send` gives false when nothing of it is left. Until its exit was seen
 * the number is the command's. After that (`ended`) its first process is gone, and the number is given again only when the whole group is:
 * so a process that has it as its own number is another program, and gets nothing (T-P6-715).
 */
export function groupOfCommand(pid, kill = (to, signal) => process.kill(to, signal)) {
  let over = false
  const givenAgain = () => {
    try {
      return kill(pid, 0)
    } catch (error) {
      return error.code === "EPERM" // of another user
    }
  }
  return {
    /** @param {NodeJS.Signals | 0} signal */
    send: (signal) => {
      if (over && givenAgain()) return false
      try {
        return kill(-pid, signal)
      } catch {
        return false // It has ended.
      }
    },
    ended: () => {
      over = true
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

const namesIn = (folder) => {
  try {
    return readdirSync(folder)
  } catch {
    return []
  }
}
const isThere = (pid) => {
  try {
    return process.kill(pid, 0)
  } catch (error) {
    return error.code === "EPERM" // of another user
  }
}
/** Of a link the link alone. What cannot be removed is in nobody's way, and the next holder tries again. */
const removed = (file) => {
  try {
    rmSync(file, { recursive: true, force: true, maxRetries: 3 })
  } catch {
    // it stays
  }
}

/** A name beside the lock that no other process has: `own` is the folder that a lock links to, `gone` a lock that was given back. */
const beside = (lock, kind) => `${lock}.${kind}-${process.pid}-${randomBytes(4).toString("hex")}`
/** The process that made such a name, or undefined. */
const processOf = (lock, name) => (name.startsWith(`${path.basename(lock)}.`) ? /^(?:own|gone)-(\d+)-[0-9a-f]{8}$/.exec(name.slice(path.basename(lock).length + 1))?.[1] : undefined)
/** The folder beside the lock that it links to; null when it is a folder itself, as the older copies make it. */
const folderOf = (lock) => {
  try {
    const name = readlinkSync(lock)
    return processOf(lock, name) === undefined ? null : path.join(path.dirname(lock), name)
  } catch {
    return null
  }
}

/** Takes the lock when it is free. */
function take(lock, own) {
  if (lstatSync(lock, { throwIfNoEntry: false }) !== undefined) return false
  const folder = beside(lock, "own")
  let taken = false
  try {
    mkdirSync(folder)
    writeFileSync(path.join(folder, "owner"), `${JSON.stringify(own)}\n`)
    symlinkSync(path.basename(folder), lock)
    taken = true
  } catch (error) {
    if (error.code !== "EEXIST") throw error
  } finally {
    if (!taken) removed(folder)
  }
  return taken
}

/** Gives the lock back. */
function free(lock) {
  const folder = folderOf(lock)
  const gone = beside(lock, "gone")
  try {
    renameSync(lock, gone)
  } catch (error) {
    if (error.code === "ENOENT") return
    throw error
  }
  removed(gone)
  if (folder !== null) removed(folder)
}

/** Removes what processes that are gone left beside the lock. For its holder: after a takeover the folder in use has the number of a dead process. */
function clear(lock) {
  const inUse = folderOf(lock)
  for (const name of namesIn(path.dirname(lock))) {
    const pid = processOf(lock, name)
    const file = path.join(path.dirname(lock), name)
    if (pid !== undefined && file !== inUse && !isThere(Number(pid))) removed(file)
  }
}

/** Whole or not at all: who waits may read it now. */
function writeOwner(lock, owner) {
  writeFileSync(path.join(lock, "next"), `${JSON.stringify(owner)}\n`)
  renameSync(path.join(lock, "next"), path.join(lock, "owner"))
}

/** Puts the first owner into a lock that has none. False when there is one by now: an older copy that was at it may have written its own, and started its command. */
function nameOwner(lock, owner) {
  // No process but the one with the turn writes this file. A killed one can have left it as another name of the owner's, so it is not written over.
  const claim = path.join(lock, "claim")
  rmSync(claim, { force: true })
  writeFileSync(claim, `${JSON.stringify(owner)}\n`)
  try {
    linkSync(claim, path.join(lock, "owner"))
    return true
  } catch (error) {
    if (error.code !== "EEXIST") throw error
    return false
  } finally {
    rmSync(claim, { force: true })
  }
}

/** The files that a takeover moved an owner to. A name of the older copies says which process moved it. */
const movedIn = (lock) =>
  namesIn(lock).flatMap((name) => {
    const by = /^dead-(\d+)-[0-9a-f]{8}$/.exec(name)?.[1]
    return name === "moved" || by !== undefined ? [{ file: path.join(lock, name), by: by === undefined ? null : Number(by) }] : []
  })

/** Puts the file of an owner back who lives. */
function putBack(file, lock) {
  try {
    linkSync(file, path.join(lock, "owner")) // not a rename: that owner may have written a newer one, with the group of its command
  } catch (error) {
    if (error.code !== "ENOENT" && error.code !== "EEXIST") throw error // ENOENT: that owner is done already
  }
  rmSync(file, { force: true })
}

const isDead = (text) => ownerOf(text) !== null && ownerProvablyDead(ownerOf(text))
/** Can the lock be left by a process that is gone? One without an owner is only when a takeover was begun in it: otherwise something else made it, and nobody can tell. */
const isLeft = (lock, text) => (text === null ? movedIn(lock).length > 0 : isDead(text))

/** Takes the lock of a dead owner over. False when another process is at it, or was first. */
function takeOver(primary, lock, own, say) {
  // The kernel ends this turn when the process that has it ends, however that comes.
  const turn = openSync(`${lock}.turn`, "a")
  try {
    const { status, error } = spawnSync("flock", ["--nonblock", "3"], { stdio: ["ignore", "ignore", "ignore", turn] })
    if (error !== undefined) throw new LockRefused(`${lock} was left by a process that is gone, and flock, which a takeover needs, did not start: ${error.message}`)
    return status === 0 && takeOverInTurn(primary, lock, own, say)
  } finally {
    closeSync(turn)
  }
}

function takeOverInTurn(primary, lock, own, say) {
  const text = textOf(path.join(lock, "owner"))
  let dead = text
  if (text === null) {
    const left = movedIn(lock)
    if (left.length === 0) return false // Put back meanwhile.
    if (left.some(({ by }) => by !== null && isThere(by))) return false // It goes on with it, or puts the owner back.
    const live = left.find(({ file }) => !isDead(textOf(file)))
    if (live !== undefined) {
      putBack(live.file, lock)
      return false
    }
    dead = textOf(left[0].file)
  }
  if (!isDead(dead)) return false
  const { who, what, pid } = ownerOf(dead)
  // Without `--no-optional-locks` the status takes `index.lock` for a moment, and another waiter would see an unfinished command in it (T-P6-460).
  const unclean = [...(existsSync(path.join(primary, ".git", "index.lock")) ? [".git/index.lock"] : []), ...git(primary, "--no-optional-locks", "status", "--porcelain", "--untracked-files=no").split("\n").filter((line) => line !== "")]
  if (unclean.length > 0) throw new LockRefused(`${lock} was left by ${who} (${what}), whose process ${pid} is gone, and the primary checkout is not clean: ${unclean.map((line) => line.trim()).join(", ")}. Put it right, then remove the lock`)
  if (text !== null) {
    const moved = path.join(lock, "moved")
    try {
      renameSync(path.join(lock, "owner"), moved)
    } catch (error) {
      if (error.code === "ENOENT") return false
      throw error
    }
    if (textOf(moved) !== dead) {
      putBack(moved, lock)
      return false
    }
  }
  if (!nameOwner(lock, own)) return false
  for (const { file } of movedIn(lock)) rmSync(file, { force: true })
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
  const own = { who, what, at: "", pid: process.pid, procStart: processStart(process.pid), host: os.hostname() }
  const file = path.join(lock, "owner")
  const since = performance.now()
  let said = -Infinity
  for (;;) {
    own.at = new Date().toISOString()
    if (take(lock, own)) break
    const text = textOf(file)
    const owner = ownerOf(text)
    if (isLeft(lock, text) && takeOver(primary, lock, own, say)) break
    const waited = performance.now() - since
    const holder = owner === null ? (text?.trim() || "an owner without a name") : `${owner.who} (${owner.what}, process ${owner.pid}, since ${owner.at})`
    if (waited >= waitMs) throw new LockRefused(`${lock} is still held by ${holder} after ${Math.round(waited / 1000)} s`)
    if (waited - said >= SAY_MS) {
      said = waited
      say(`waiting for the lock of ${holder}`)
    }
    await setTimeout(POLL_MS)
  }
  const release = () => free(lock)
  process.once("exit", release) // a handler of a signal ends the process this way
  try {
    clear(lock)
    const follow = (group) => {
      writeOwner(lock, { ...own, group }) // at once: the command runs already, and to ask for its start time takes a process
      writeOwner(lock, { ...own, group, groupStart: processStart(group) })
    }
    return await work({ lock, follow })
  } finally {
    process.removeListener("exit", release)
    release()
  }
}
