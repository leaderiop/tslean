/**
 * Runs one heavy command when the machine has room for it (T-P6-115, PROTOCOL §14).
 *
 *   node scripts/heavy.mjs --kind full [--train] -- <command> [args...]
 *   node scripts/heavy.mjs --kind suite [--train [--wide]] [--fresh] [--part first|stress] [--stage first|second] -- <command> [args...]
 *   node scripts/heavy.mjs --parts [<base>]
 *   node scripts/heavy.mjs --status
 *
 * `full` is a full check (`TSL_CHECK_PROFILE=ci pnpm check`), `suite` a whole package suite. All worktrees share one
 * queue, the slot directory of scripts/lib/check-slots.mjs: four suites at a time (T-P6-433), and beside them one full check, which has a place of its own (T-P6-799): it starts
 * as soon as its memory is there, no landing waits for it, and it has half the weight of one until `lowerUntil`. `--train` goes first: every run, full check or suite, that a merge about to happen waits for has it,
 * and no other: it is refused where neither a gate (scripts/gate.mjs, scripts/gate-together.mjs) nor the watcher of main has started this run (T-P6-447).
 * It starts as soon as the memory is there, however busy the processor is: the weights share that (T-P6-703). Any other run starts when a quarter of the processor was idle over the last 20 s (T-P6-136),
 * or used by programs of a low weight (`CPUWeight` of at most 20) in the same slice, which give way to it: their part without what their weights leave them,
 * and not in the 40 s after another start. Every run keeps its readings of the processor and of the memory in the slot directory; one with `--train` counts these 20 s from them and starts at once when they are recent (T-P6-656). Where /proc/stat cannot be read, the guard is a 1-minute load of at most 24 and
 * a pause of 60 s. A suite without `--train` stands back (T-P6-447): its scope has a low weight, the time it uses is free for the others,
 * it holds no place that a landing or a full check waits for, and after 30 minutes it starts beside them. Within these 30 minutes it also gives way while it runs
 * (T-P6-662): when a run of a landing has waited longer than 60 s, its command ends, and starts again when it is its turn; what was green stays. Of a part of the net nothing would stay (T-P6-749): it is asked to stop, ends after the test files that run then, and does not start again. Beside a landing one such suite is live at most. The first of these suites, and the first of all other runs, start also on a busy processor. Beside both, the memory a run of its kind needs must be available (T-P6-157, START_MEMORY; for a suite more with each live one), and the
 * machine must not be waiting for its swap (T-P6-282, MAX_START_PRESSURE); a run waits 15 min at most for memory alone. There is no other time limit on the wait. The command gets its share of the cores as
 * TSL_VITEST_WORKERS; a suite with `--wide` runs eight test files at a time in a landing, and four like the others where nobody waits for it (T-P6-703).
 *
 * A green `npx vitest run packages/<pkg>` leaves a record (T-P6-116, scripts/lib/suite-record.mjs). The same command on the
 * same code, tools and environment then prints `REUSED` with that record and exits 0 without a slot; `--fresh` runs it
 * anyway. A full check has no record and always runs.
 *
 * Without such a record, each test file of the suite that was green with exactly the inputs it has now is reused, and the others
 * run (T-P6-375, scripts/lib/test-reuse.mjs): the queue then starts `node scripts/test-record.mjs run` in place of vitest, and
 * the output says for each file whether it ran. `--fresh` and `TSL_CHECK_FRESH=1` run every file, no test
 * takes an answer that was made before (`FRESH_TESTS` there), and each result is compared with the record of the file (T-P6-589): a red
 * suite could else be followed by a green one that is put together from the records.
 *
 * `--parts` is asked first, and is about the suite of packages/front only (T-P6-376, scripts/lib/stress-lane.mjs, PROTOCOL §9.2 rule 3):
 * exit 3, the merge of the changes since <base> (main) waits for all of that suite, which then runs whole; exit 0, it waits
 * for the first part only. Every other suite runs whole.
 * `--part` runs one of the two parts of the front suite: `stress` its sweep, panic and scale files, `first` all the others. Each
 * part has its own result and record. A waiting stress part lets every other run pass for 15 min, because no merge waits for it.
 *
 * `--stage` runs the suite of a package in two stages (T-P6-832, scripts/lib/first-stage.mjs): `first` its cheap files, `second` all that the first one did not run green on
 * this tree. A green first stage leaves no record of the suite.
 *
 * The exit code is the command's. A signal that ends the command ends this process too. SIGINT, SIGTERM and SIGHUP are
 * passed to the command's whole process group. If this process is killed outright, a watchdog ends that group and the scope
 * of the command, and the slot stays taken until the group is gone. If that is killed too, the next run that waits ends the scope (T-P6-723). A late reader of the
 * output loses nothing: with its slot free, this process waits until all is taken. Own exit codes: 2 usage, 5 the
 * folder of temporary files has no room, or it cannot be told (T-P6-482), 6 started inside another heavy run, 127 no such command.
 */
import { spawn, spawnSync } from "node:child_process"
import { once } from "node:events"
import { existsSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { setTimeout } from "node:timers/promises"
import { acquireSlot, capTestWorkers, defaultSlotDir, describeQueue, FULL_WEIGHT, heldAdmission, IDLE_WINDOW_MS, idleShare, KEEP_READING_MS, keepReading, lastAnswer, lowerUntil, MAX_START_LOAD, MAX_START_PRESSURE, MEMORY_PER_LIVE_SUITE, WIDE_MEMORY, MEMORY_WAIT_MS, MIN_START_IDLE, mustGiveWay, noteAnswer, processStart, readAvailableMemory, readCpuTimes, readLowWeight, readMemoryPressure, reapStaleSlots, RUN_KINDS, RUN_WEIGHT, START_MEMORY, yieldedShare } from "./lib/check-slots.mjs"
import { endWith, outputTaken } from "./lib/end-of-output.mjs"
import { isGenerator } from "./lib/generators.mjs"
import { belowGate, belowPreparation, describeDeath, describeUse, diedOfMemory, endScope, killTree, LIVE_DIR, liveFiles, machineMemory, mayGoFirst, memoryOfTree, MEMORY_LIMITS, reportsLive, scoped, setWeight, sliceOfRuns, watchScope, watchTree } from "./lib/memory-scope.mjs"
import { mustRun } from "./lib/net.mjs"
import { freshReason } from "./lib/step-record.mjs"
import { newRun } from "./lib/marks.mjs"
import { isReviewed } from "./lib/reviewed-tree.mjs"
import { begunOf, STOP } from "./lib/run-marks.mjs"
import { FRESH_TESTS } from "./lib/test-reuse.mjs"
import { STAGES } from "./lib/first-stage.mjs"
import { changesOf, PARTS, partArgument, SPLIT_PACKAGE, waitsForStress } from "./lib/stress-lane.mjs"
import { describeRecord, greenCounts, isPackageSuite, markSuite, unmarkSuite, readRecord, recordDirectory, suiteKey, unchangedSince, writeRecord } from "./lib/suite-record.mjs"
import { recordDirectory as testRecords } from "./lib/test-record.mjs"
import { NO_ROOM, noRoom } from "./lib/temporary-room.mjs"

const USAGE = "usage: node scripts/heavy.mjs --kind full [--train] -- <command> [args...]\n       node scripts/heavy.mjs --kind suite [--train [--wide]] [--fresh] [--part first|stress] [--stage first|second] -- <command> [args...]\n       node scripts/heavy.mjs --parts [<base>]\n       node scripts/heavy.mjs --status"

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
  let wide = false
  let part
  let stage
  for (let index = 0; index < flags.length; index++) {
    if (flags[index] === "--kind") kind = flags[++index]
    else if (flags[index] === "--train") train = true
    else if (flags[index] === "--fresh") fresh = true
    else if (flags[index] === "--wide") wide = true
    else if (flags[index] === "--part") part = flags[++index] ?? ""
    else if (flags[index] === "--stage") stage = flags[++index] ?? ""
    else fail(2, `unknown argument "${flags[index]}"\n${USAGE}`)
  }
  if (!RUN_KINDS.includes(kind) || command.length === 0 || (fresh && kind !== "suite") || (wide && !(kind === "suite" && train))) fail(2, USAGE)
  if (stage !== undefined && !(kind === "suite" && STAGES.includes(stage) && isPackageSuite(command))) fail(2, `--stage first|second is for the suite of a package\n${USAGE}`)
  if (part === undefined) return { kind, train, fresh, wide, command, stage, stress: false }
  const partOfSuite = [...command, partArgument(part)]
  if (kind !== "suite" || !PARTS.includes(part) || !isPackageSuite(partOfSuite)) fail(2, `--part first|stress is for \`--kind suite -- npx vitest run ${SPLIT_PACKAGE}\` alone; every other suite runs whole, without --part\n${USAGE}`)
  return { kind, train, fresh, wide, command: partOfSuite, stage, stress: part === "stress" }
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
 * the command's group: TERM, and KILL after 10 s. Then it ends the scope of the command too, for what has a group of its own (T-P6-723).
 */
function watchdog(group, unit) {
  const script = 'read _; kill -s TERM -- "-$1"; n=0; while [ $n -lt 10 ] && kill -s 0 -- "-$1"; do sleep 1; n=$((n+1)); done; kill -s KILL -- "-$1"; [ -z "$2" ] || systemctl --user kill --signal=SIGKILL "$2"'
  const child = spawn("sh", ["-c", script, "sh", String(group), unit ?? ""], { detached: true, stdio: ["pipe", "ignore", "ignore"] })
  child.on("error", (error) => console.error(`heavy: no watchdog: ${error.message}`))
  child.stdin.on("error", () => {}) // the shell was stopped first
  return () => child.kill("SIGKILL")
}

/** What memory is available, and how long the machine waits for it. Like the knobs, other files than those of /proc are read only with a private slot directory. */
const readMemory = () => readAvailableMemory((process.env.TSL_SLOT_DIR && process.env.TSL_HEAVY_MEMINFO) || undefined)
const readPressure = () => readMemoryPressure((process.env.TSL_SLOT_DIR && process.env.TSL_HEAVY_PRESSURE) || undefined)

/** Somebody waits for a landing and for the check of main; the others stand back, and do not start on top of each other. */
const waits = (kind, train) => train || kind === "full"

/**
 * Reads the processor, with what the groups of low weight beside the scope of this run use. For a run that stands back nothing gives way, nor for one without
 * a scope, which has no weight of its own. With a private slot directory only made-up groups are read.
 */
function processorReader(low) {
  const slice = low ? null : process.env.TSL_SLOT_DIR ? process.env.TSL_HEAVY_SLICE || null : knob("TSL_HEAVY_NO_SCOPE", 0) > 0 ? null : sliceOfRuns()
  return () => {
    const cpu = readCpuTimes((process.env.TSL_SLOT_DIR && process.env.TSL_HEAVY_STAT) || undefined)
    return cpu === null || slice === null ? cpu : { ...cpu, low: readLowWeight(slice) }
  }
}

/** The guard of this queue for a run of `kind`: the memory, and for one that nobody waits for the processor too (T-P6-703). A full check has a lower weight instead (T-P6-799). A load limit that somebody sets replaces all of it. */
function startGuard(kind, train) {
  const maxLoad = knob("TSL_HEAVY_MAX_LOAD", undefined)
  if (maxLoad !== undefined) return { maxLoad }
  return {
    ...(waits(kind, train) ? {} : { minIdle: knob("TSL_HEAVY_MIN_IDLE", MIN_START_IDLE), readCpu: processorReader(kind !== undefined), maxLoad: MAX_START_LOAD }),
    idleWindowMs: knob("TSL_HEAVY_IDLE_WINDOW_MS", IDLE_WINDOW_MS),
    minMemory: START_MEMORY[kind],
    memoryPerLiveSuite: MEMORY_PER_LIVE_SUITE,
    memoryOf: memoryOfTree,
    readMemory,
    maxPressure: MAX_START_PRESSURE,
    readPressure,
    memoryWaitMs: knob("TSL_HEAVY_MEMORY_WAIT_MS", MEMORY_WAIT_MS),
  }
}

const STATUS_WINDOW_S = 2

/** The two memory readings and their bounds, or that there is none. */
function describeMemory() {
  const free = readMemory()
  const pressure = readPressure()
  return [
    free === null ? "memory cannot be read" : `${free.toFixed(1)} GiB of memory available (a full check starts at ${START_MEMORY.full} or more, a suite at ${START_MEMORY.suite}, and ${MEMORY_PER_LIVE_SUITE} more for each live suite)`,
    pressure === null ? "memory pressure cannot be read" : `${(pressure * 100).toFixed(1)} % of the last minute lost to waits for memory (a run starts at ${MAX_START_PRESSURE * 100} % or less)`,
  ].join(", ")
}

/** What the guard reads now, and its bound. The idle share is taken over a shorter time than the guard's. */
async function describeGuard({ minIdle, idleWindowMs, maxLoad, readCpu }) {
  const load = `1-minute load ${os.loadavg()[0].toFixed(1)}`
  const from = minIdle === undefined ? null : readCpu()
  if (from !== null) await setTimeout(STATUS_WINDOW_S * 1000)
  const to = from === null ? null : readCpu()
  const share = to === null ? null : idleShare(from, to)
  if (share === null) return `${load} (a run starts at ${maxLoad} or less)`
  return `${(share * 100).toFixed(1)} % of the processor idle and ${(yieldedShare(from, to) * 100).toFixed(1)} % used by runs of low weight that give way over the last ${STATUS_WINDOW_S} s (a run starts at ${minIdle * 100} % or more over ${idleWindowMs / 1000} s), ${load}`
}

const argv = process.argv.slice(2)
const dir = defaultSlotDir()
if (argv.length === 1 && argv[0] === "--status") {
  const bounds = startGuard()
  const guard = [await describeGuard(bounds), ...("memoryWaitMs" in bounds ? [describeMemory()] : [])].join(", ")
  reapStaleSlots(dir)
  console.log([`queue ${dir}, ${guard}`, ...describeQueue(dir)].join("\n"))
  await endWith(0)
}

/** Prints how much of the front suite the merge of the working tree waits for, and gives the exit code: 0 its first part, 3 all of it. */
function whichParts(base) {
  const git = (...args) => {
    const result = spawnSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 })
    if (result.status !== 0) fail(2, `git ${args[0]} failed: ${(result.stderr ?? "").trim()}`)
    return result.stdout
  }
  process.chdir(git("rev-parse", "--show-toplevel").trimEnd())
  const from = git("merge-base", base, "HEAD").trimEnd()
  const untracked = git("ls-files", "--others", "--exclude-standard", "-z").split("\0").filter((file) => file !== "")
  const changes = [
    ...changesOf(git("-c", "core.quotePath=false", "diff", "--unified=0", "--no-renames", "--no-ext-diff", "--no-color", "--src-prefix=a/", "--dst-prefix=b/", from)),
    ...untracked.map((file) => ({ file, lines: readFileSync(file, "utf8").split("\n") })),
  ]
  const reasons = waitsForStress(changes)
  if (reasons.length === 0) console.log(`heavy: FRONT SUITE, FIRST PART: ${changes.length} changed files since ${from.slice(0, 9)}, none of them something the stress tests of the front end aim at. Of the suite of ${SPLIT_PACKAGE} the merge waits for \`--part first\` only; \`--part stress\` still has to run. This says nothing about another package: its suite runs whole.`)
  else console.log(`heavy: FRONT SUITE, WHOLE: the merge waits for the stress tests too, so run the suite of ${SPLIT_PACKAGE} whole, without --part.\n${reasons.map((reason) => `  ${reason}`).join("\n")}`)
  return reasons.length === 0 ? 0 : 3
}
if (argv[0] === "--parts" && argv.length <= 2) await endWith(whichParts(argv[1] ?? "main"))

const { kind, train: asksFirst, fresh, wide, command, stage, stress } = parse(argv)

/** Does `who` (memory-scope.mjs) say so of this run? A private queue holds nobody up, so there it is asked only with a made-up /proc, and is null without. */
function startedBy(who) {
  const proc = process.env.TSL_SLOT_DIR ? process.env.TSL_HEAVY_PROC : "/proc"
  if (!proc) return null
  const read = (file) => {
    try {
      return readFileSync(path.join(proc, path.relative("/proc", file)), "utf8")
    } catch {
      return null
    }
  }
  return who(process.pid, read)
}
/** The commands of a gate have `--train`. Under a `gate.mjs --only` that somebody started by hand no landing waits for them, and they stand back (T-P6-703). */
const train = asksFirst && !(startedBy(mayGoFirst) === false && startedBy(belowGate))
if (asksFirst && !train) console.error("heavy: no landing waits for this gate, it runs one check with --only: this run stands back")
function requireLanding() {
  if (startedBy(mayGoFirst) === false) fail(2, "--train is refused: it puts this run before every other one, and only what a landing waits for may do that. scripts/gate.mjs and scripts/gate-together.mjs give it by themselves. Give the same command without --train.")
}
if (train) requireLanding()
const outer = heldAdmission()
const checkPid = Number(process.env.TSL_CHECK_SLOT_HELD)
if (outer !== null || (Number.isInteger(checkPid) && checkPid >= 1 && alive(checkPid))) {
  fail(6, `refusing a nested heavy run: this process already runs under ${outer === null ? `the check of pid ${checkPid}` : outer.name}; waiting for a second slot could never end. Run the command directly.`)
}

const records = kind === "suite" && isPackageSuite(command) ? recordDirectory() : null
let everyFile = fresh
try {
  everyFile ||= freshReason() !== null
} catch (error) {
  fail(2, error.message)
}

/**
 * Asks the records of the test files while this run waits for a place (T-P6-850): when each counts, the suite ends here, with the result that it would have had in its place, and takes none.
 * Once the run has a place, `stop()` ends the question, and the suite asks again as it always did: then the files may be others, and another run may have left new records.
 * What goes wrong here says nothing: the run waits on. Returns `{ stop, ends }`; `ends()` says that this process is about to end with that result.
 */
function lookWhileWaiting() {
  const plain = commandOfSuite()
  if (plain === command || everyFile) return { stop: () => {}, ends: () => false }
  const startedAt = Date.now()
  const suite = suiteKey(command)
  const env = { ...process.env }
  capTestWorkers(env, kind, undefined, wide && train)
  const [program, script, ...rest] = plain
  const looking = spawn(program, [script, ...rest, "--look"], { stdio: ["ignore", "pipe", "pipe"], env, detached: true })
  let output = ""
  let stopped = false
  let isEnding = false
  for (const stream of [looking.stdout, looking.stderr]) stream.on("data", (chunk) => (output += chunk))
  looking.on("error", () => {})
  looking.on("close", async (status) => {
    if (stopped) return
    if (status !== 0) return console.error(`heavy: looked at the records: ${status === 3 ? "some test files have to run" : `no answer, it ended with ${status}`}`)
    isEnding = true
    process.stdout.write(output)
    keep(suite, startedAt, 0, output)
    console.error("heavy: every test file of this suite has a record that counts, so it took no place")
    await endWith(0)
  })
  const stop = () => {
    stopped = true
    if (looking.pid === undefined || looking.exitCode !== null) return
    try {
      process.kill(-looking.pid, "SIGTERM")
    } catch {
      // it has just ended
    }
  }
  process.on("exit", stop)
  return { stop, ends: () => isEnding }
}

/**
 * What runs for the suite: vitest, or the files of it without a record. Those come from the script of the worktree itself, or not at all. A forced
 * run takes no record, so it needs no such script of its own: the worktree's compares with the records and ends a wrong one.
 */
function commandOfSuite() {
  const script = path.resolve("scripts/test-record.mjs")
  const own = path.join(import.meta.dirname, "test-record.mjs")
  return records === null || !existsSync(script) || (!everyFile && realpathSync(script) !== realpathSync(own)) ? command : [process.execPath, script, "run", ...(everyFile ? ["--fresh"] : []), ...(stage === undefined ? [] : ["--stage", stage]), ...command.slice(3)]
}

/** Has this suite a file that every check runs, since the net had no record of it to compare (T-P6-791)? The record of the suite would leave it out, those of the other files do not. */
const hasToRun = () => {
  const folders = command.filter((part) => /^(?:packages\/|features)/.test(part)).map((part) => `${part.replace(/\/$/, "")}/`)
  return [...mustRun(testRecords())].some((file) => folders.some((folder) => file.startsWith(folder)))
}

/** The key of this suite now. When a green record answers for it, frees `slot` and ends this process: its reader may be late, and holds nobody up. */
async function lookUp(slot) {
  if (records === null) return null
  const suite = suiteKey(command)
  const record = everyFile || suite.key === undefined || hasToRun() ? null : readRecord(records, suite.key)
  if (record === null) return suite
  slot?.release()
  console.log(`heavy: REUSED ${describeRecord(record)}. Nothing was run; --fresh runs it.`)
  await endWith(0)
}

/** This run, in its marks on the records. */
const run = newRun()

/** Keeps the result of the suite that has just ended. `suite` is its key at `startedAt`. */
function keep(suite, startedAt, exitCode, output) {
  if (stage === "first" && exitCode === 0) return // green of its cheap files alone
  const counts = greenCounts(output)
  let reason = suite.unknown
  if (reason === undefined && exitCode === 0 && counts === null) reason = "its output has no summary of a green run"
  // A red result is kept even then: it only takes a green record away.
  if (reason === undefined && exitCode === 0 && !unchangedSince(suite, startedAt, command)) reason = "the worktree changed during the run"
  if (reason !== undefined) return console.error(`heavy: no record of this run: ${reason}`)
  const { key, root, tree, tools } = suite
  const record = { key, command, root, tree, tools, exitCode, files: counts?.files ?? null, tests: counts?.tests ?? null, startedAt, endedAt: Date.now() }
  try {
    // Of another run too, which may have ended since this one began.
    if (exitCode !== 0) markSuite(records, key, run)
    writeRecord(records, record)
    if (exitCode === 0) unmarkSuite(records, key, run)
    if (exitCode === 0) console.error(`heavy: RECORDED ${describeRecord(record)}`)
  } catch (error) {
    console.error(`heavy: no record of this run: ${error.message}`)
  }
}

/** When a run could not write its temporary files, frees `slot` and ends this process. */
async function requireRoom(slot) {
  const short = noRoom()
  if (short === null) return
  slot?.release()
  console.error(`heavy: ${short}`)
  await endWith(NO_ROOM)
}

const before = await lookUp()
if (stage === "first" && (records === null || everyFile)) {
  console.log("heavy: nothing ran: without the records of this machine, and with --fresh, the second stage runs every file")
  await endWith(0)
}
if (before !== null && !everyFile) {
  console.error(`heavy: nothing to reuse: ${before.unknown ?? `no green record for key ${before.key.slice(0, 16)} (command, code, packages, tools, machine and environment)`}`)
}

await requireRoom()

let child
let interrupted = null // the signal from outside, once there was one
let ended = false // the command has ended and the slot is free: only the reader of the output is waited for
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    if (child === undefined || ended) process.exit(128 + os.constants.signals[signal]) // still waiting, or nothing runs any more: the exit handler removes the ticket
    interrupted = signal
    try {
      process.kill(-child.pid, signal)
    } catch {
      // the group is gone: its exit is on the way
    }
  })
}

/** How a run ends that died of its memory: as after the SIGKILL it was, never 0. */
const OUT_OF_MEMORY = 137

/** The commit of this worktree, null outside a repository. */
const headNow = () => spawnSync("git", ["rev-parse", "--short=9", "HEAD"], { encoding: "utf8" }).stdout?.trim() || null
const headAtFirst = headNow()

const queued = Date.now()
// By this name the next run takes it away when this one was killed (`reapStaleSlots`).
const live = path.join(dir, `.tmp-${process.pid}-live`)
process.on("exit", () => rmSync(live, { recursive: true, force: true }))

/** The generators, which a landing place runs before its gate, beside the gate of the other place (PROTOCOL §9.2): a suite of a task gives way to them too. */
const generates = isGenerator(command)
/** A suite of a task gives way (T-P6-662). One that a landing or the watcher of main has started does not, whatever its flags are. */
const givesWay = !waits(kind, train) && !generates && startedBy(mayGoFirst) !== true
/** What is run ahead for a round whose tasks are all done goes before the runs of authors (T-P6-794). */
const prepares = !waits(kind, train) && startedBy(belowPreparation) === true && isReviewed(process.cwd())
/** How often a suite of a task looks whether it must give way. `TSL_HEAVY_YIELD_LOOK_MS` sets it in a test, and `WEIGHT_LOOK_MS` of a full check, which never gives way. */
const YIELD_LOOK_MS = 5000
const YIELD_END_MS = 10_000

/**
 * Ends the group of the command when it must give way. The function it returns stops this, and says whether the command was told to end. A part of the net (scripts/net.mjs) is asked instead,
 * once its first test file or check-step has begun: what it has compared counts, and it ends by itself.
 */
function yieldToLandings(group) {
  const stop = process.env[STOP]
  let told = false
  let hard
  const tell = (signal) => {
    try {
      process.kill(-group, signal)
    } catch {
      // the group is gone: its exit is on the way
    }
  }
  const looking = setInterval(() => {
    if (told || interrupted || (stop !== undefined && (existsSync(stop) || !existsSync(begunOf(stop)))) || !mustGiveWay(queued, dir)) return
    if (stop !== undefined) {
      writeFileSync(stop, "")
      console.error("heavy: GIVES WAY: a run of a landing, or its generator, has waited longer than 60 s. This part of the net ends after what runs now")
      return
    }
    told = true
    console.error("heavy: GIVES WAY: a run of a landing, or its generator, has waited longer than 60 s. This run ends, and starts again when it is its turn")
    tell("SIGTERM")
    hard = globalThis.setTimeout(() => tell("SIGKILL"), YIELD_END_MS)
  }, knob("TSL_HEAVY_YIELD_LOOK_MS", YIELD_LOOK_MS))
  return () => {
    clearInterval(looking)
    clearTimeout(hard)
    return told
  }
}

/** Every run reads the processor and the memory while it waits and while its command runs, so that the next run need not measure them again (T-P6-656). */
const { readCpu, idleWindowMs } = startGuard()
if (readCpu !== undefined) {
  const keepOne = () => {
    try {
      keepReading(dir, idleWindowMs, { readCpu, readMemory, readPressure })
    } catch (error) {
      if (error.code === undefined) throw error // of the program and not of the disk: without a kept reading the next run measures, as before
    }
  }
  keepOne()
  setInterval(keepOne, KEEP_READING_MS).unref()
}

/** How often a full check looks whether its weight must rise. */
const WEIGHT_LOOK_MS = 30_000
const clock = (at) => new Date(at).toTimeString().slice(0, 5)
/** Gives the scope of a full check the weight of a landing once `lowerUntil` has passed (T-P6-799). Returns what stops this. */
function raiseWeight(unit, startedAt) {
  const looking = setInterval(() => {
    if (Date.now() < lowerUntil(startedAt, lastAnswer(dir)) || !setWeight(unit, RUN_WEIGHT)) return
    clearInterval(looking)
    console.error(`heavy: this full check has the weight of a landing now, ${RUN_WEIGHT}`)
  }, knob("TSL_HEAVY_YIELD_LOOK_MS", WEIGHT_LOOK_MS))
  return () => clearInterval(looking)
}

/** Did the full check of a commit of main end with an answer, green or red? Not one without room, one that cannot start, or one whose memory ran out. */
const isAnswer = (status) => status !== null && ![NO_ROOM, 6, 126, 127, OUT_OF_MEMORY].includes(status) && headNow() === headAtStart && spawnSync("git", ["merge-base", "--is-ancestor", "HEAD", "main"], { stdio: "ignore" }).status === 0
let headAtStart = null

/** Waits for a place and runs the command. Ends this process with its result; a run that gave way has none, and resolves to true. */
const runOnce = () => new Promise((resolve, reject) => void queueAndRun(() => resolve(true)).catch(reject))
async function queueAndRun(again) {
  let look = null
  const slot = await acquireSlot({
    dir,
    kind,
    train,
    stress,
    low: !waits(kind, train),
    generator: !waits(kind, train) && generates,
    prepares,
    since: queued,
    signals: false,
    ...startGuard(kind, train),
    settleMs: knob("TSL_HEAVY_SETTLE_MS", undefined),
    leftMs: knob("TSL_HEAVY_LEFT_MS", undefined),
    nameHoldersMs: knob("TSL_HEAVY_NAME_HOLDERS_MS", undefined),
    pollMs: knob("TSL_HEAVY_POLL_MS", 2000),
    owner: { label: `${command.join(" ")} in ${process.cwd()}`, ...(wide && train ? { mayTake: WIDE_MEMORY } : {}) },
    log: (message) => console.error(`heavy: ${message}`),
    onWait: () => (look = kind === "suite" ? lookWhileWaiting() : null),
  })
  if (look?.ends()) return slot.release() // every record counts: the process ends with that
  look?.stop()
  // The wait may have been long: the worktree may be another one now, and another run may have recorded this suite.
  const startedAt = Date.now()
  const head = (headAtStart = headNow())
  if (head !== headAtFirst) console.error(`heavy: THE WORKTREE HAS MOVED while this run waited, from ${headAtFirst} to ${head}: it judges ${head}`)
  const suite = await lookUp(slot)
  await requireRoom(slot)
  const plain = commandOfSuite()
  // The script sets the variables itself, after it has made the keys of the records.
  const env = { ...process.env, TSL_HEAVY_TOKEN: slot.token, ...(records !== null && everyFile && plain === command ? FRESH_TESTS : {}) }
  const workers = capTestWorkers(env, kind, undefined, wide && train)
  console.error(`heavy: ${slot.name} after ${Math.round((Date.now() - queued) / 1000)} s (${slot.measure}), load ${os.loadavg()[0].toFixed(1)}, ${workers} vitest workers: ${command.join(" ")}`)

  if (kind === "full" && slot.short !== null) console.error(`heavy: MEMORY SHORT: this full check starts all the same after its longest wait, with ${slot.short}`)

  const limit = Math.min(knob("TSL_HEAVY_MEMORY_LIMIT", MEMORY_LIMITS[kind]), machineMemory())
  env[LIVE_DIR] = live
  delete env.INVOCATION_ID // of the unit this runs in: no part of a run
  // Whatever ends this run: until it is green, no record of the suite counts.
  if (suite?.key !== undefined) markSuite(records, suite.key, run)
  // A command that is missing starts in no scope: the error of `spawn` below names it.
  const missing = spawnSync("sh", ["-c", 'command -v -- "$1"', "sh", plain[0]], { stdio: "ignore" }).status !== 0
  const until = kind === "full" && !train ? lowerUntil(startedAt, lastAnswer(dir)) : 0
  const isLower = until > startedAt
  const scope = missing || knob("TSL_HEAVY_NO_SCOPE", 0) > 0 ? null : scoped(limit, { low: !waits(kind, train), ...(isLower ? { weight: FULL_WEIGHT } : {}), command: plain })
  if (scope !== null && isLower) console.error(`heavy: beside a landing this full check has the weight ${FULL_WEIGHT} of ${RUN_WEIGHT}, until ${clock(until)} at the latest`)
  console.error(`heavy: this run may take ${limit} GiB of memory (${scope === null ? "no scope of systemd here: its processes are added up twice a second" : scope.unit})`)
  if (scope !== null) slot.update({ unit: scope.unit }) // before the command starts: whoever finds this run killed has the name
  const [program, ...programArguments] = [...(scope?.words ?? []), ...plain, ...reportsLive(plain)]
  const running = spawn(program, programArguments, { stdio: ["inherit", suite === null ? "inherit" : "pipe", "inherit"], env, detached: true })
  let output = ""
  running.stdout?.on("data", (chunk) => {
    process.stdout.write(chunk)
    output = (output + chunk).slice(-20_000) // the summary comes last
  })
  running.on("error", (error) => {
    slot.release()
    ended = true
    console.error(`heavy: cannot start "${command[0]}": ${error.message}`)
    void endWith(127)
  })
  if (running.pid !== undefined) {
    child = running
    const stopWatchdog = watchdog(running.pid, scope?.unit)
    let death = null // `{ peak }` of a run that died of its memory
    const stopWatch = scope !== null ? () => {} : watchTree(running.pid, { limit, over: (seen) => {
      death = { peak: seen }
      killTree(running.pid)
    } })
    const stopUse = scope === null ? () => null : watchScope(running.pid, scope.unit)
    slot.update({ group: running.pid, groupStart: processStart(running.pid) })
    const stopWeight = scope !== null && isLower ? raiseWeight(scope.unit, startedAt) : () => {}
    const stopYielding = givesWay ? yieldToLandings(running.pid) : () => false
    running.on("exit", async (status, signal) => {
      const told = stopYielding()
      stopWeight()
      const gaveWay = told && !interrupted // whatever its exit code says: some programs end with 0 after a signal
      stopWatchdog()
      const seen = stopWatch()
      const use = stopUse()
      if (use !== null) console.error(`heavy: ${describeUse(use, limit)}`)
      else if (seen !== undefined) console.error(`heavy: its processes held at most ${seen.toFixed(1)} GiB of memory, limit ${limit}`)
      if (scope !== null && (interrupted || gaveWay)) endScope(scope.unit) // a child with a group of its own has not had the signal
      if (gaveWay) {
        // No result, so nothing of it is kept here; the records of the test files that were green are there already.
        if (scope === null) {
          try {
            process.kill(-running.pid, "SIGKILL")
          } catch {
            // nothing of it is left
          }
        }
        child = undefined
        rmSync(live, { recursive: true, force: true })
        slot.release()
        return again()
      }
      if (scope !== null) death = await diedOfMemory(scope.unit, signal === "SIGKILL" || status === 128 + os.constants.signals.SIGKILL)
      if (death !== null) {
        // Whatever the command said before: a part of it was ended.
        console.error(`heavy: ${describeDeath({ limit, peak: death.peak, live: liveFiles(live) })}`)
        if (suite !== null) keep(suite, startedAt, OUT_OF_MEMORY, output)
        slot.release()
        ended = true
        await endWith(OUT_OF_MEMORY)
      }
      if (kind === "full" && !interrupted && isAnswer(status)) noteAnswer(dir, headAtStart)
      if (suite !== null) {
        // What the suite left running may hold the pipe open: its last lines are already on the way.
        if (!running.stdout.readableEnded) await Promise.race([once(running.stdout, "end"), setTimeout(2000)])
        if (signal === null && !interrupted) keep(suite, startedAt, status, output)
      }
      slot.release()
      ended = true
      await outputTaken()
      // Told to end for a landing, and then from outside too: 0 would say that the suite is green.
      if (signal === null) process.exit(told && status === 0 ? 128 + os.constants.signals[interrupted] : status)
      process.removeAllListeners(signal)
      process.kill(process.pid, signal)
      await setTimeout(1000) // a signal this process cannot die of
      process.exit(128 + os.constants.signals[signal])
    })
  }
}

for (let gaveWay = 1; await runOnce(); gaveWay++) console.error(`heavy: gave way ${gaveWay} time(s) so far; waiting for a place again`)
