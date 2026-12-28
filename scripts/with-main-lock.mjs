#!/usr/bin/env node
/**
 * Runs a command under the lock over `main` (PROTOCOL §5), IN THE PRIMARY CHECKOUT, from whichever worktree it is called:
 *
 *   node scripts/with-main-lock.mjs --who <agent> --what <operation> -- <command> [argument ...]
 *   node scripts/with-main-lock.mjs --who <agent> --what claim -- bash -eu -s <<'SH'
 *   ...
 *   SH
 *
 * When the command moved `main`, the trackers of the plan are checked before the lock is released (T-P6-453): with a stale one the exit code is 1, and
 * the commit is there. `node scripts/check-plan.mjs --write` makes them, and they belong into the commit that changed a task file.
 *
 * It waits for the lock, says for whom, and gives up after 10 minutes (`--wait <seconds>`). The lock is released however the command
 * ends. A lock whose owner was killed is taken over when the primary checkout is clean, see `scripts/lib/main-lock.mjs`.
 *
 * Exit code: that of the command; 128 and the number of the signal when one ended it; 3 when the command did not run.
 */
import { spawn, spawnSync } from "node:child_process"
import os from "node:os"
import path from "node:path"
import { setTimeout as pause } from "node:timers/promises"
import { parseArgs } from "node:util"
import { HELD, LockRefused, primaryCheckout, WAIT_MS, withMainLock } from "./lib/main-lock.mjs"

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
    const send = (signal) => {
      try {
        return process.kill(-child.pid, signal)
      } catch {
        return false // It has ended.
      }
    }
    let ended = null
    let timer
    // First: a signal that came between the start and this would end this process alone, and the command would go on without the lock (T-P6-507).
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
      process.on(signal, () => {
        if (child.pid === undefined) return
        ended ??= signal
        send(signal)
        timer ??= setTimeout(() => send("SIGKILL"), END_MS)
      })
    }
    const child = spawn(program, args, { cwd, stdio: "inherit", detached: true, env: { ...process.env, PWD: cwd, [HELD]: lock } })
    child.on("error", (error) => reject(new LockRefused(`${program} did not start: ${error.message}`)))
    child.on("exit", async (code, signal) => {
      clearTimeout(timer)
      // What the command left running in its group would go on without the lock: end it, and wait until it has ended.
      const since = performance.now()
      for (let next = "SIGTERM"; send(next) && performance.now() - since < 2 * END_MS; await pause(20)) next = performance.now() - since < END_MS ? 0 : "SIGKILL"
      resolve(ended !== null || code === null ? 128 + os.constants.signals[ended ?? signal] : code)
    })
    if (child.pid !== undefined) follow(child.pid)
  })
}

const mainOf = (cwd) => spawnSync("git", ["rev-parse", "main"], { cwd, encoding: "utf8" }).stdout
/** Runs the command, and then, when it moved `main`, asks whether the trackers are those of the plan. */
async function runAndCheck(command, { cwd, ...held }) {
  const before = mainOf(cwd)
  const code = await run(command, { cwd, ...held })
  if (mainOf(cwd) === before) return code
  const { status, stderr } = spawnSync("node", ["scripts/check-plan.mjs", "--check-trackers"], { cwd, encoding: "utf8", maxBuffer: 1 << 28 })
  if (status === 0) return code
  say(`main HAS MOVED, and the plan on it is red. Is a tracker stale: node scripts/check-plan.mjs --write, and commit .plan/TRACKER.md and .tasks/TRACKER.md, under the lock\n${stderr.split("\n").filter((line) => !line.includes(" warning: ")).join("\n").trim()}`)
  return code === 0 ? 1 : code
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
