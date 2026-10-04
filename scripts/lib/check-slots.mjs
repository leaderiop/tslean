/**
 * Machine-wide counting semaphore for `pnpm check`'s heavy phases (T-TRK-02).
 *
 * Why: several agent sessions share one machine; unbounded `lake`/`vitest`
 * fan-out turned load flakes and ENOSPC into routine review findings.
 *
 * Mechanism: slot directories `slot-0 … slot-(N-1)` under one directory. A slot
 * is taken by creating a fully populated temp directory (`.tmp-<pid>-<rand>`
 * holding `owner.json`) and `rename`-ing it to `slot-<i>`: rename onto an
 * existing non-empty directory fails, onto a free name it is atomic, so a slot
 * is never visible without its owner record (no mkdir-then-write window).
 *
 * Owner record: { token, pid, host, startedAt, procStart, cwd, label }.
 * `procStart` is `ps -o lstart= -p <pid>` of the owner; it makes a reused pid
 * (after a SIGKILL) distinguishable from the recorded owner.
 *
 * An owner is PROVABLY DEAD only if it ran on this host AND (its pid is gone OR
 * the pid's current start time differs from the recorded one). An owner on
 * another host, or one whose record is missing or unreadable, is treated as
 * alive: it is never reaped.
 *
 * Reaping is claim-by-rename: rename `slot-i` to a unique `.reap-…` name, then
 * re-read the owner from the renamed directory. Only if it is still provably
 * dead (and is the same token that was judged stale) is the directory removed;
 * otherwise (a live owner re-took the slot between our check and our rename)
 * the directory is put back, or, if its name was taken meanwhile, kept under
 * `slot-<i>.kept-…` where it still counts as an occupant. A live owner's
 * directory is therefore never deleted.
 */
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

const SLOT_NAME = /^slot-\d+/
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Default slot directory; call BEFORE run-check redirects TMPDIR so it stays machine-wide. */
export function defaultSlotDir(env = process.env) {
  return env.TSL_SLOT_DIR !== undefined && env.TSL_SLOT_DIR !== "" ? env.TSL_SLOT_DIR : path.join(os.tmpdir(), "tsl-check-slots")
}

/** `TSL_SLOTS` (default floor(cores/4), at least 1). Capacity below 1 is rejected, never waited on. */
export function slotCapacity(env = process.env, cores = os.availableParallelism()) {
  const raw = env.TSL_SLOTS
  if (raw === undefined || raw === "") return Math.max(1, Math.floor(cores / 4))
  const value = Number(raw)
  if (!Number.isInteger(value) || value < 1) throw new RangeError(`TSL_SLOTS must be an integer >= 1, got "${raw}"`)
  return value
}

function processStart(pid) {
  const result = spawnSync("ps", ["-o", "lstart=", "-p", String(pid)], { encoding: "utf8" })
  if (result.error !== undefined || result.status !== 0) return null
  const text = result.stdout.trim()
  return text === "" ? null : text
}

function pidAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === "EPERM"
  }
}

/** True only when the owner is provably dead on this host. Unknown means alive. */
export function ownerProvablyDead(owner) {
  if (owner === null || typeof owner !== "object") return false
  if (owner.host !== os.hostname() || !Number.isInteger(owner.pid) || owner.pid < 1) return false
  if (!pidAlive(owner.pid)) return true
  if (typeof owner.procStart === "string") {
    const current = processStart(owner.pid)
    if (current !== null && current !== owner.procStart) return true // pid reused by another process
  }
  return false
}

function readOwner(dir) {
  try {
    const owner = JSON.parse(readFileSync(path.join(dir, "owner.json"), "utf8"))
    return owner !== null && typeof owner === "object" ? owner : null
  } catch {
    return null
  }
}

function unique() {
  return `${process.pid}-${randomBytes(4).toString("hex")}`
}

/**
 * Remove the slot `name` if its owner is provably dead. Returns true when it was reaped.
 * `judged` is the owner record the caller saw earlier; the slot may have changed hands since
 * (exported so the tests can drive exactly that race).
 */
export function reapSlot(dir, name, judged = readOwner(path.join(dir, name))) {
  const slotPath = path.join(dir, name)
  if (!ownerProvablyDead(judged)) return false
  const claimed = path.join(dir, `.reap-${unique()}`)
  try {
    renameSync(slotPath, claimed) // atomic claim: exactly one reaper wins
  } catch {
    return false
  }
  const recheck = readOwner(claimed)
  if (recheck !== null && recheck.token === judged.token && ownerProvablyDead(recheck)) {
    rmSync(claimed, { recursive: true, force: true })
    return true
  }
  // We grabbed a different (possibly live) owner: give it back.
  try {
    renameSync(claimed, slotPath)
  } catch {
    renameSync(claimed, path.join(dir, `${name}.kept-${unique()}`))
  }
  return false
}

/** Reap every slot (and abandoned temp directory) whose owner is provably dead. Returns the reaped names. */
export function reapStaleSlots(dir) {
  let entries
  try {
    entries = readdirSync(dir)
  } catch {
    return []
  }
  const reaped = []
  for (const name of entries) {
    if (SLOT_NAME.test(name)) {
      if (reapSlot(dir, name)) reaped.push(name)
    } else if (name.startsWith(".tmp-") || name.startsWith(".reap-")) {
      const pid = Number(name.split("-")[1])
      if (Number.isInteger(pid) && pid !== process.pid && !pidAlive(pid)) {
        rmSync(path.join(dir, name), { recursive: true, force: true })
        reaped.push(name)
      }
    }
  }
  return reaped
}

function occupants(dir) {
  try {
    return readdirSync(dir).filter((name) => SLOT_NAME.test(name))
  } catch {
    return []
  }
}

export class SlotTimeoutError extends Error {}

/**
 * Wait for a free slot and take it (at most `opts.timeoutMs`, then throws SlotTimeoutError). Resolves to `{ name, release() }`; `release` is idempotent
 * and only ever removes the directory that carries this call's own token. The slot is also
 * released on process exit, SIGINT and SIGTERM.
 */
export async function acquireSlot(opts = {}) {
  const dir = opts.dir ?? defaultSlotDir()
  const slots = opts.slots ?? slotCapacity()
  if (!Number.isInteger(slots) || slots < 1) throw new RangeError(`slot capacity must be an integer >= 1, got ${slots}`)
  const log = opts.log ?? (() => {})
  const timeoutMs = opts.timeoutMs ?? null // null = wait forever; run-check passes a bound
  if (timeoutMs !== null && (!Number.isFinite(timeoutMs) || timeoutMs < 0)) throw new RangeError(`slot wait timeout must be a number >= 0, got ${timeoutMs}`)
  const waitStart = Date.now()
  mkdirSync(dir, { recursive: true })

  const token = randomBytes(8).toString("hex")
  const owner = {
    ...(opts.owner ?? {}),
    token,
    pid: process.pid,
    host: os.hostname(),
    startedAt: Date.now(),
    procStart: processStart(process.pid),
    cwd: process.cwd(),
  }
  const mine = path.join(dir, `.tmp-${unique()}`)
  mkdirSync(mine)
  writeFileSync(path.join(mine, "owner.json"), JSON.stringify(owner))

  let held = null
  const findHeld = () => occupants(dir).find((name) => readOwner(path.join(dir, name))?.token === token) ?? null
  const release = () => {
    if (held === null) return
    held = null
    cleanup()
    const name = findHeld()
    if (name !== null) rmSync(path.join(dir, name), { recursive: true, force: true })
    rmSync(mine, { recursive: true, force: true })
  }
  const onExit = () => release()
  const onSignal = (signal) => () => {
    release()
    process.exit(signal === "SIGINT" ? 130 : 143)
  }
  const sigint = onSignal("SIGINT")
  const sigterm = onSignal("SIGTERM")
  const cleanup = () => {
    process.off("exit", onExit)
    process.off("SIGINT", sigint)
    process.off("SIGTERM", sigterm)
  }
  process.on("exit", onExit)
  process.on("SIGINT", sigint)
  process.on("SIGTERM", sigterm)
  held = { pending: true }

  let lastLog = 0
  try {
    for (;;) {
      reapStaleSlots(dir)
      for (let index = 0; index < slots; index++) {
        const slotPath = path.join(dir, `slot-${index}`)
        try {
          renameSync(mine, slotPath)
          held = { name: `slot-${index}` }
          return { name: `slot-${index}`, release }
        } catch (error) {
          if (!["EEXIST", "ENOTEMPTY", "EISDIR", "ENOTDIR"].includes(error.code)) throw error
        }
      }
      const describeHolders = () =>
        occupants(dir)
          .map((name) => {
            const other = readOwner(path.join(dir, name))
            return other === null ? `${name}: unreadable owner` : `${name}: pid ${other.pid} ${other.label ?? other.cwd ?? ""}`.trim()
          })
          .join("; ")
      if (timeoutMs !== null && Date.now() - waitStart >= timeoutMs) {
        throw new SlotTimeoutError(`no check slot became free within ${Math.round(timeoutMs / 1000)} s (${slots} total; held by ${describeHolders()})`)
      }
      if (Date.now() - lastLog > 30_000) {
        lastLog = Date.now()
        log(`waiting for a check slot (${slots} total; held by ${describeHolders()})`)
      }
      await sleep(200 + Math.floor(Math.random() * 100))
    }
  } catch (error) {
    release()
    throw error
  }
}
