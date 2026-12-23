/**
 * Runs one heavy command when the machine has room for it (T-P6-115, PROTOCOL §14).
 *
 *   node scripts/heavy.mjs --kind full|suite [--train] -- <command> [args...]
 *   node scripts/heavy.mjs --status
 *
 * `full` is a full check (`TSL_CHECK_PROFILE=ci pnpm check`), `suite` a whole package suite. All worktrees share one
 * queue, the slot directory of scripts/lib/check-slots.mjs: one full check at a time, three suites, one suite beside a
 * live full check, `--train` first. Nothing starts while the 1-minute load is above 24, nor in the minute after another
 * start. There is no time limit on the wait. The command gets its share of the cores as TSL_VITEST_WORKERS.
 *
 * The exit code is the command's. A signal that ends the command ends this process too. SIGINT, SIGTERM and SIGHUP are
 * passed to the command's whole process group. If this process is killed outright, a watchdog ends that group, and the
 * slot stays taken until the group is gone. Own exit codes: 2 usage, 6 started inside another heavy run, 127 no such command.
 */
import { spawn, spawnSync } from "node:child_process"
import os from "node:os"
import { acquireSlot, capTestWorkers, defaultSlotDir, describeQueue, heldAdmission, MAX_START_LOAD, reapStaleSlots, RUN_KINDS, START_SETTLE_MS } from "./lib/check-slots.mjs"

const USAGE = "usage: node scripts/heavy.mjs --kind full|suite [--train] -- <command> [args...]\n       node scripts/heavy.mjs --status"

function fail(code, message) {
  console.error(`heavy: ${message}`)
  process.exit(code)
}

function parse(argv) {
  const at = argv.indexOf("--")
  const flags = at === -1 ? argv : argv.slice(0, at)
  const command = at === -1 ? [] : argv.slice(at + 1)
  let kind
  let train = false
  for (let index = 0; index < flags.length; index++) {
    if (flags[index] === "--kind") kind = flags[++index]
    else if (flags[index] === "--train") train = true
    else fail(2, `unknown argument "${flags[index]}"\n${USAGE}`)
  }
  if (!RUN_KINDS.includes(kind) || command.length === 0) fail(2, USAGE)
  return { kind, train, command }
}

/** A guard knob for the tests: read only with a private slot directory, so the shared queue always has the real guard. */
function knob(name, fallback) {
  const raw = process.env[name]
  if (!process.env.TSL_SLOT_DIR || raw === undefined || raw === "") return fallback
  const value = Number(raw)
  if (!Number.isFinite(value) || value < 0) fail(2, `${name} must be a number >= 0, got "${raw}"`)
  return value
}

function alive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === "EPERM"
  }
}

/**
 * A shell in its own session that waits for the end of our pipe, which closes only when this process is gone, then ends
 * the command's group: TERM, and KILL after 10 s.
 */
function watchdog(group) {
  const script = 'read _; kill -s TERM -- "-$1"; n=0; while [ $n -lt 10 ] && kill -s 0 -- "-$1"; do sleep 1; n=$((n+1)); done; kill -s KILL -- "-$1"'
  const child = spawn("sh", ["-c", script, "sh", String(group)], { detached: true, stdio: ["pipe", "ignore", "ignore"] })
  child.on("error", (error) => console.error(`heavy: no watchdog: ${error.message}`))
  child.stdin.on("error", () => {}) // the shell was stopped first
  return () => child.kill("SIGKILL")
}

const argv = process.argv.slice(2)
const dir = defaultSlotDir()
if (argv.length === 1 && argv[0] === "--status") {
  reapStaleSlots(dir)
  console.log([`queue ${dir}, 1-minute load ${os.loadavg()[0].toFixed(1)}`, ...describeQueue(dir)].join("\n"))
  process.exit(0)
}

const { kind, train, command } = parse(argv)
const outer = heldAdmission()
const checkPid = Number(process.env.TSL_CHECK_SLOT_HELD)
if (outer !== null || (Number.isInteger(checkPid) && checkPid >= 1 && alive(checkPid))) {
  fail(6, `refusing a nested heavy run: this process already runs under ${outer === null ? `the check of pid ${checkPid}` : outer.name}; waiting for a second slot could never end. Run the command directly.`)
}

let child
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    if (child === undefined) process.exit(128 + os.constants.signals[signal]) // still waiting: the exit handler removes the ticket
    try {
      process.kill(-child.pid, signal)
    } catch {
      // the group is gone: its exit is on the way
    }
  })
}

const queued = Date.now()
const slot = await acquireSlot({
  dir,
  kind,
  train,
  signals: false,
  maxLoad: knob("TSL_HEAVY_MAX_LOAD", MAX_START_LOAD),
  settleMs: knob("TSL_HEAVY_SETTLE_MS", START_SETTLE_MS),
  pollMs: knob("TSL_HEAVY_POLL_MS", 2000),
  owner: { label: `${command.join(" ")} in ${process.cwd()}` },
  log: (message) => console.error(`heavy: ${message}`),
})
const env = { ...process.env, TSL_HEAVY_TOKEN: slot.token }
const workers = capTestWorkers(env, kind)
console.error(`heavy: ${slot.name} after ${Math.round((Date.now() - queued) / 1000)} s, load ${os.loadavg()[0].toFixed(1)}, ${workers} vitest workers: ${command.join(" ")}`)

const running = spawn(command[0], command.slice(1), { stdio: "inherit", env, detached: true })
running.on("error", (error) => {
  slot.release()
  fail(127, `cannot start "${command[0]}": ${error.message}`)
})
if (running.pid !== undefined) {
  child = running
  const stopWatchdog = watchdog(running.pid)
  const started = spawnSync("ps", ["-o", "lstart=", "-p", String(running.pid)], { encoding: "utf8" }).stdout?.trim()
  slot.update({ group: running.pid, ...(started ? { groupStart: started } : {}) })
  running.on("exit", (status, signal) => {
    stopWatchdog()
    slot.release()
    if (signal === null) process.exit(status)
    process.removeAllListeners(signal)
    process.kill(process.pid, signal)
    setTimeout(() => process.exit(128 + os.constants.signals[signal]), 1000) // a signal this process cannot die of
  })
}
