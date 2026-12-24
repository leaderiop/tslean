/**
 * Runs one heavy command when the machine has room for it (T-P6-115, PROTOCOL §14).
 *
 *   node scripts/heavy.mjs --kind full [--train] -- <command> [args...]
 *   node scripts/heavy.mjs --kind suite [--fresh] -- <command> [args...]
 *   node scripts/heavy.mjs --status
 *
 * `full` is a full check (`TSL_CHECK_PROFILE=ci pnpm check`), `suite` a whole package suite. All worktrees share one
 * queue, the slot directory of scripts/lib/check-slots.mjs: one full check at a time, three suites, one suite beside a
 * live full check, `--train` first. Nothing starts while the 1-minute load is above 24, nor in the minute after another
 * start. There is no time limit on the wait. The command gets its share of the cores as TSL_VITEST_WORKERS.
 *
 * A green `npx vitest run packages/<pkg>` leaves a record (T-P6-116, scripts/lib/suite-record.mjs). The same command on the
 * same code, tools and environment then prints `REUSED` with that record and exits 0 without a slot; `--fresh` runs it
 * anyway. A full check has no record and always runs.
 *
 * The exit code is the command's. A signal that ends the command ends this process too. SIGINT, SIGTERM and SIGHUP are
 * passed to the command's whole process group. If this process is killed outright, a watchdog ends that group, and the
 * slot stays taken until the group is gone. Own exit codes: 2 usage, 6 started inside another heavy run, 127 no such command.
 */
import { spawn } from "node:child_process"
import { once } from "node:events"
import os from "node:os"
import { setTimeout } from "node:timers/promises"
import { acquireSlot, capTestWorkers, defaultSlotDir, describeQueue, heldAdmission, MAX_START_LOAD, processStart, reapStaleSlots, RUN_KINDS, START_SETTLE_MS } from "./lib/check-slots.mjs"
import { describeRecord, greenCounts, isPackageSuite, readRecord, recordDirectory, suiteKey, unchangedSince, writeRecord } from "./lib/suite-record.mjs"

const USAGE = "usage: node scripts/heavy.mjs --kind full [--train] -- <command> [args...]\n       node scripts/heavy.mjs --kind suite [--fresh] -- <command> [args...]\n       node scripts/heavy.mjs --status"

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
  let fresh = false
  for (let index = 0; index < flags.length; index++) {
    if (flags[index] === "--kind") kind = flags[++index]
    else if (flags[index] === "--train") train = true
    else if (flags[index] === "--fresh") fresh = true
    else fail(2, `unknown argument "${flags[index]}"\n${USAGE}`)
  }
  if (!RUN_KINDS.includes(kind) || command.length === 0 || (fresh && kind !== "suite")) fail(2, USAGE)
  return { kind, train, fresh, command }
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

const { kind, train, fresh, command } = parse(argv)
const outer = heldAdmission()
const checkPid = Number(process.env.TSL_CHECK_SLOT_HELD)
if (outer !== null || (Number.isInteger(checkPid) && checkPid >= 1 && alive(checkPid))) {
  fail(6, `refusing a nested heavy run: this process already runs under ${outer === null ? `the check of pid ${checkPid}` : outer.name}; waiting for a second slot could never end. Run the command directly.`)
}

const records = kind === "suite" && isPackageSuite(command) ? recordDirectory() : null

/** The key of this suite now. Ends this process, which frees its slot, when a green record answers for it. */
function lookUp() {
  if (records === null) return null
  const suite = suiteKey(command)
  const record = fresh || suite.key === undefined ? null : readRecord(records, suite.key)
  if (record === null) return suite
  console.log(`heavy: REUSED ${describeRecord(record)}. Nothing was run; --fresh runs it.`)
  process.exit(0)
}

/** Keeps the result of the suite that has just ended. `suite` is its key at `startedAt`. */
function keep(suite, startedAt, exitCode, output) {
  const counts = greenCounts(output)
  let reason = suite.unknown
  if (reason === undefined && exitCode === 0 && counts === null) reason = "its output has no summary of a green run"
  // A red result is kept even then: it only takes a green record away.
  if (reason === undefined && exitCode === 0 && !unchangedSince(suite, startedAt, command)) reason = "the worktree changed during the run"
  if (reason !== undefined) return console.error(`heavy: no record of this run: ${reason}`)
  const { key, root, tree, tools } = suite
  const record = { key, command, root, tree, tools, exitCode, files: counts?.files ?? null, tests: counts?.tests ?? null, startedAt, endedAt: Date.now() }
  try {
    writeRecord(records, record)
    if (exitCode === 0) console.error(`heavy: RECORDED ${describeRecord(record)}`)
  } catch (error) {
    console.error(`heavy: no record of this run: ${error.message}`)
  }
}

const before = lookUp()
if (before !== null && !fresh) {
  console.error(`heavy: nothing to reuse: ${before.unknown ?? `no green record for key ${before.key.slice(0, 16)} (command, code, packages, tools, machine and environment)`}`)
}

let child
let interrupted = false
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    if (child === undefined) process.exit(128 + os.constants.signals[signal]) // still waiting: the exit handler removes the ticket
    interrupted = true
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
// The wait may have been long: the worktree may be another one now, and another run may have recorded this suite.
const startedAt = Date.now()
const suite = lookUp()
const env = { ...process.env, TSL_HEAVY_TOKEN: slot.token }
const workers = capTestWorkers(env, kind)
console.error(`heavy: ${slot.name} after ${Math.round((Date.now() - queued) / 1000)} s, load ${os.loadavg()[0].toFixed(1)}, ${workers} vitest workers: ${command.join(" ")}`)

const running = spawn(command[0], command.slice(1), { stdio: ["inherit", suite === null ? "inherit" : "pipe", "inherit"], env, detached: true })
let output = ""
running.stdout?.on("data", (chunk) => {
  process.stdout.write(chunk)
  output = (output + chunk).slice(-20_000) // the summary comes last
})
running.on("error", (error) => {
  slot.release()
  fail(127, `cannot start "${command[0]}": ${error.message}`)
})
if (running.pid !== undefined) {
  child = running
  const stopWatchdog = watchdog(running.pid)
  slot.update({ group: running.pid, groupStart: processStart(running.pid) })
  running.on("exit", async (status, signal) => {
    stopWatchdog()
    if (suite !== null) {
      // What the suite left running may hold the pipe open: its last lines are already on the way.
      if (!running.stdout.readableEnded) await Promise.race([once(running.stdout, "end"), setTimeout(2000)])
      if (signal === null && !interrupted) keep(suite, startedAt, status, output)
    }
    slot.release()
    if (signal === null) process.exit(status)
    process.removeAllListeners(signal)
    process.kill(process.pid, signal)
    await setTimeout(1000) // a signal this process cannot die of
    process.exit(128 + os.constants.signals[signal])
  })
}
