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
 * `procStart` is the start time of the owner (`processStart`); it makes a reused
 * pid (after a SIGKILL) distinguishable from the recorded owner.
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
 *
 * The heavy-run queue (T-P6-115) is the same mechanism with a `kind`. A run that
 * asks for a kind first enters the directory as a ticket `wait-<pid>-<rand>` (the
 * same owner record), and is admitted by renaming that ticket to
 * `slot-<kind>-<i>`, or to `slot-low-<kind>-<i>` when it stands back (`mayStart`). `nextInQueue` decides who is next from the names of the live
 * slots and the owner records of the tickets; the decision and the rename happen
 * under a one-slot semaphore of this module in `<dir>/gate`, so two waiters never
 * admit themselves on the same picture. The ticket of a full check is `own-<pid>-<rand>`, and its slot is
 * `slot-full-0` as before, so it is the same place for every copy of this file (T-P6-799). Dead tickets, slots and gate holders are
 * reaped by the rules above. Plain slots (no kind) keep their own capacity.
 *
 * An owner that recorded the process group of its command (`group`) is dead only
 * when that group is gone too: the machine is still busy while the command runs.
 * One that recorded the scope of its command (`unit`) leaves nothing behind when it is killed (T-P6-723, `scopeLeftBy`).
 *
 * What takes memory without a place here says so in a note `beside-<pid>-<rand>` (`noteBeside`, T-P6-733). It holds no place and waits for nothing.
 */
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

const SLOT_NAME = /^slot-(low-)?(?:(full|suite)-)?\d+/
const TICKET_NAME = /^(?:wait|own)-/
/** The ticket of a full check. A copy of this file from before T-P6-799 does not know the name, so its suites hold nothing back for it. */
const OWN_TICKET = /^own-/
const BESIDE_NAME = /^beside-/
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Default slot directory: one per user, outside every worktree. Not under the temp directory: each agent
 * points TMPDIR at its own worktree (PROTOCOL §14), which gave every worktree its own private semaphore.
 */
export function defaultSlotDir(env = process.env) {
  if (env.TSL_SLOT_DIR !== undefined && env.TSL_SLOT_DIR !== "") return env.TSL_SLOT_DIR
  const state = env.XDG_STATE_HOME !== undefined && path.isAbsolute(env.XDG_STATE_HOME) ? env.XDG_STATE_HOME : path.join(os.homedir(), ".local", "state")
  return path.join(state, "tsl-check-slots")
}

export const RUN_KINDS = ["full", "suite"]
/**
 * How many runs may be live at one time. Of the suites `suite` is the upper bound (T-P6-433): what holds one back is the guard below, and each start needs `MIN_START_IDLE` of the
 * processor, so a machine that does nothing else carries this many. The full check has a place of its own beside them (T-P6-799): neither of the two sorts waits for the other.
 */
export const RUN_LIMITS = { full: 1, suite: 4 }
/**
 * PROTOCOL §14, the guard of the heavy-run queue (T-P6-136): a run starts when at least this share of the processor was
 * idle over the last IDLE_WINDOW_MS. The load average is no measure of that: many short threads hold it far above the
 * cores in use. Measurements: scripts/check-steps/README.md.
 */
export const MIN_START_IDLE = 0.25
export const IDLE_WINDOW_MS = 20_000
/** The next start waits this long after the previous one: the new run comes up to speed, then fills a whole window. */
export const IDLE_SETTLE_MS = 40_000
/** The load guard of PROTOCOL §14, and the guard of the queue where the processor times cannot be read. */
export const MAX_START_LOAD = 24
/** The pause between two starts under the load guard: the 1-minute load shows a new run late. */
export const START_SETTLE_MS = 60_000

/**
 * Processor time since boot, in ticks over all cores: `{ idle, total }`, or null where `file` cannot be read. `idle` is the time that
 * nobody used. The time of niced processes is not free (T-P6-447): a run of the queue has a scope of its own, and `nice` counts only inside one.
 */
export function readCpuTimes(file = "/proc/stat") {
  let text
  try {
    text = readFileSync(file, "utf8")
  } catch {
    return null
  }
  // user nice system idle iowait irq softirq steal; the guest times after them are already part of user and nice.
  const ticks = (/^cpu +(.*)$/m.exec(text)?.[1] ?? "").trim().split(/\s+/).slice(0, 8).map(Number)
  if (ticks.length < 8 || !ticks.every(Number.isFinite)) return null
  return { idle: ticks[3] + ticks[4], total: ticks.reduce((sum, value) => sum + value, 0) }
}

/** The idle share of the processor between two readings, or null when no time passed between them. */
export const idleShare = (from, to) => (to.total > from.total ? (to.idle - from.idle) / (to.total - from.total) : null)

/** The weight of a run of the queue: its scope is started without one, and this is what systemd gives it then. */
export const RUN_WEIGHT = 100
/**
 * What a full check has beside them (T-P6-799): half as much as each run of a landing, until `lowerUntil`. Not less: with a part of a core for each worker its tests would
 * meet their time limits. Measurements: scripts/check-steps/README.md.
 */
export const FULL_WEIGHT = 50
/** A full check has the lower weight for this long at most: main gets its answer, however much runs beside it. */
export const FULL_BOUND_MS = 30 * 60_000
/** So old may the last answer about main be. We promise to repair a red main within an hour, so after that its check has the weight of a landing. */
export const ANSWER_MAX_MS = 60 * 60_000
const ANSWER = "main-answer.json"

/** When a full check of `main` last ended with an answer, in ms, or null when nobody has noted one. */
export function lastAnswer(dir, now = Date.now()) {
  try {
    const { at } = JSON.parse(readFileSync(path.join(dir, ANSWER), "utf8"))
    return Number.isFinite(at) && at <= now ? at : null
  } catch {
    return null
  }
}

/** Notes that a full check of `main` has just ended with an answer, green or red. */
export function noteAnswer(dir, head, now = Date.now()) {
  const next = path.join(dir, `.tmp-${unique()}`)
  writeFileSync(next, JSON.stringify({ at: now, head }))
  renameSync(next, path.join(dir, ANSWER))
}

/** Until when a full check that started at `startedAt` has the lower weight; not after `startedAt` when it has the normal one from the start. `answeredAt` is that of `lastAnswer`. */
export const lowerUntil = (startedAt, answeredAt) => (answeredAt === null ? 0 : Math.min(startedAt + FULL_BOUND_MS, answeredAt + ANSWER_MAX_MS))

/** A group gives way to a run of the queue when its weight is at most this. */
export const LOW_WEIGHT = RUN_WEIGHT / 5
/** `cpu.stat` counts microseconds; a tick of `/proc/stat` is a hundredth of a second for every program (USER_HZ). */
const USEC_PER_TICK = 10_000

/** Whether this process runs in a control group of low weight, as `systemd-run --user --scope -p CPUWeight=5` makes one. */
export function atLowWeight(self = "/proc/self/cgroup", groups = "/sys/fs/cgroup") {
  try {
    const group = /^0::(.+)$/m.exec(readFileSync(self, "utf8"))?.[1]
    const weight = Number(readFileSync(path.join(groups, group ?? "", "cpu.weight"), "utf8").trim() || Number.NaN)
    return weight >= 1 && weight <= LOW_WEIGHT
  } catch {
    return false // no such groups here, or no processor controller
  }
}

/**
 * What the groups of low weight in the control group `slice` have used: `Map<name, { weight, ticks }>`. Only the children of `slice`, because
 * the kernel compares the weights of siblings; `slice` must be where the scope of the run will be.
 */
export function readLowWeight(slice) {
  const groups = new Map()
  let names
  try {
    names = readdirSync(slice, { withFileTypes: true }).filter((entry) => entry.isDirectory())
  } catch {
    return groups
  }
  for (const { name } of names) {
    try {
      const weight = Number(readFileSync(path.join(slice, name, "cpu.weight"), "utf8").trim() || Number.NaN)
      if (!(weight >= 1 && weight <= LOW_WEIGHT)) continue // 0 is SCHED_IDLE, which `cpu.idle` sets: nobody uses it here
      const stat = readFileSync(path.join(slice, name, "cpu.stat"), "utf8")
      const used = /^usage_usec (\d+)$/m.exec(stat)?.[1]
      if (used !== undefined) groups.set(name, { weight, ticks: Number(used) / USEC_PER_TICK })
    } catch {
      // the group has ended, or has no processor controller
    }
  }
  return groups
}

/**
 * The part of the processor that groups of low weight used between two readings and a run of the queue would get. Not all of it: under full
 * load they keep the share of their weights beside {@link RUN_WEIGHT}, and eight groups of 5 have the weight of 40. A group that is not in both
 * readings counts as busy.
 */
export function yieldedShare(from, to) {
  if (from.low === undefined || to.low === undefined || !(to.total > from.total)) return 0
  const total = to.total - from.total
  const used = [...to.low].flatMap(([name, { weight, ticks }]) => {
    const before = from.low.get(name)
    return before === undefined || ticks <= before.ticks ? [] : [{ weight, share: (ticks - before.ticks) / total }]
  })
  // What a group does not need goes to the others as well as to the run, so the quietest for its weight is served first.
  used.sort((a, b) => a.share / a.weight - b.share / b.weight)
  const idle = idleShare(from, to)
  let left = idle + used.reduce((sum, { share }) => sum + share, 0)
  let weights = RUN_WEIGHT + used.reduce((sum, { weight }) => sum + weight, 0)
  for (const { weight, share } of used) {
    left -= Math.min(share, (left * weight) / weights)
    weights -= weight
  }
  return Math.max(0, left - idle)
}

/**
 * A function that takes a reading and returns `{ share, yielded, ms }`, the idle share and `yieldedShare` over at least the last `windowMs`; `share`
 * is null until the readings cover the window. Returns null when the processor times cannot be read. `kept` are readings of other runs, from
 * {@link keptReadings}: `{ age, cpu }`, the oldest first.
 */
export function idleMeter(windowMs, read = readCpuTimes, now = () => performance.now(), kept = []) {
  const begun = now()
  let readings = kept.map(({ age, cpu }) => ({ at: begun - age, cpu }))
  return () => {
    const cpu = read()
    if (cpu === null) {
      readings = []
      return null
    }
    const last = { at: now(), cpu }
    readings.push(last)
    while (readings.length > 2 && last.at - readings[1].at >= windowMs) readings.shift()
    const ms = last.at - readings[0].at
    const full = ms >= windowMs
    return { share: full ? idleShare(readings[0].cpu, cpu) : null, yielded: full ? yieldedShare(readings[0].cpu, cpu) : 0, ms }
  }
}

/** The last readings of the processor, the free memory and the memory pressure by any run of the queue, in its directory (T-P6-656). */
const READINGS = "cpu-readings.json"
/** A run of the queue takes one this often, while it waits and while its command runs. */
export const KEEP_READING_MS = 4000

/** Every kept reading that can be read, `{ at, cpu, free, pressure }`, the oldest first; the last two are null when they could not be read. One that is no reading, or is from the future, is left out. */
function readKept(dir, now) {
  try {
    return JSON.parse(readFileSync(path.join(dir, READINGS), "utf8"))
      .filter(({ at, cpu }) => at <= now && Number.isFinite(cpu.idle) && Number.isFinite(cpu.total))
      .map(({ at, cpu, free, pressure }) => ({ at, cpu: { ...cpu, low: new Map(cpu.low) }, free: Number.isFinite(free) ? free : null, pressure: Number.isFinite(pressure) ? pressure : null }))
      .sort((a, b) => a.at - b.at)
  } catch {
    return [] // there is none yet, or it is not one of ours
  }
}

/** Adds a reading to the kept ones, unless there is one of just now, and drops those that nobody uses any more. Two at one time: the last one stays. */
export function keepReading(dir, windowMs, { readCpu, readMemory, readPressure }, now = Date.now()) {
  const kept = readKept(dir, now).filter(({ at }) => now - at <= 2 * windowMs)
  if (kept.length > 0 && now - kept.at(-1).at < KEEP_READING_MS / 2) return
  const cpu = readCpu()
  if (cpu === null) return
  const next = path.join(dir, `.tmp-${unique()}`)
  mkdirSync(dir, { recursive: true })
  try {
    writeFileSync(next, JSON.stringify([...kept, { at: now, cpu, free: readMemory(), pressure: readPressure() }].map(({ cpu: { low = [], ...times }, ...reading }) => ({ ...reading, cpu: { ...times, low: [...low] } }))))
    renameSync(next, path.join(dir, READINGS))
  } catch (error) {
    rmSync(next, { force: true }) // on a full disk each try would leave one
    throw error
  }
}

/**
 * The kept readings from which a run may tell at once what was idle and how the memory was (`idleMeter`, `memoryMeter`, `pressureMeter`): `{ age, cpu, free, pressure }`. None is older than one and a half windows.
 * @returns {{ age: number, cpu: { idle: number, total: number, low: Map<string, { weight: number, ticks: number }> }, free: number | null, pressure: number | null }[]}
 */
export const keptReadings = (dir, windowMs, now = Date.now()) =>
  readKept(dir, now).filter(({ at }) => now - at <= 1.5 * windowMs).map(({ at, ...reading }) => ({ age: now - at, ...reading }))

/**
 * GiB of memory a run needs to start (T-P6-157): the peak of a run of its kind and room for the run beside it to grow.
 * Measurements: scripts/check-steps/README.md.
 */
export const START_MEMORY = { full: 26, suite: 16 }
/** GiB that each live suite adds to that for the next suite: the peak of a package suite, which it may still have before it. */
export const MEMORY_PER_LIVE_SUITE = 4.2
/** GiB that a suite with eight test files at a time may take: cli took 12.6 at most in a landing of 2026-12-30, front 8.0, translate 6.5, drt 5.5 (T-P6-703). */
export const WIDE_MEMORY = 13
/** What a live suite may still take: a wide one says how much in all, and holds a part of it already. */
const stillToCome = ({ owner }, perSuite, heldBy) => (owner?.mayTake === undefined ? perSuite : Math.max(0, owner.mayTake - (owner.group === undefined ? 0 : heldBy(owner.group))))
/** GiB that all quick checks of a gate take together: 4.5 at most in a run of 2026-12-30 (T-P6-733). They stand in no slot, and begin with the first suites. */
export const QUICK_MEMORY = 4.5
/** What the notes beside the slots may still take, as `stillToCome`. A note names each process group that runs now. */
const stillToComeBeside = (dir, heldBy) =>
  besides(dir).reduce((sum, owner) => sum + Math.max(0, (owner?.mayTake ?? 0) - (owner?.groups ?? []).reduce((held, group) => held + heldBy(group), 0)), 0)
/**
 * A run starts when at most this share of the working time of the machine was lost to waits for memory over the last minute (T-P6-282):
 * memory that is only available while the swap is being read is no memory for a test with a time limit. Measurements: scripts/check-steps/README.md.
 */
export const MAX_START_PRESSURE = 0.1
/** A run starts anyway once memory alone, its amount or its pressure, has held it back for this long in all: the memory may belong to somebody outside the queue. */
export const MEMORY_WAIT_MS = 15 * 60_000

/** GiB of memory the kernel can give out without swapping, or null where `file` cannot be read. */
export function readAvailableMemory(file = "/proc/meminfo") {
  try {
    const kib = /^MemAvailable: +(\d+) kB$/m.exec(readFileSync(file, "utf8"))?.[1]
    return kib === undefined ? null : Number(kib) / 1024 ** 2
  } catch {
    return null
  }
}

/**
 * The share of the last minute in which no task of a processor could go on because all that had work waited for memory (`full avg60`), or null
 * where `file` cannot be read. The kernel averages it, so the first reading of a run already covers the minute.
 */
export function readMemoryPressure(file = "/proc/pressure/memory") {
  try {
    const percentage = /^full .*\bavg60=(\d+(?:\.\d+)?) /m.exec(readFileSync(file, "utf8"))?.[1]
    return percentage === undefined ? null : Number(percentage) / 100
  } catch {
    return null
  }
}

/** A function that takes a reading and returns the lowest one of the last `windowMs`; null when memory cannot be read. `kept` as for {@link idleMeter}. */
export function memoryMeter(windowMs, read = readAvailableMemory, now = () => performance.now(), kept = []) {
  const begun = now()
  let readings = kept.filter(({ free }) => free !== null).map(({ age, free }) => ({ at: begun - age, free }))
  return () => {
    const free = read()
    if (free === null) {
      readings = []
      return null
    }
    const at = now()
    readings = [...readings.filter((reading) => at - reading.at <= windowMs), { at, free }]
    return Math.min(...readings.map((reading) => reading.free))
  }
}

/**
 * A function that reads the memory pressure and returns it, or a higher one of `kept` that is of the last `windowMs`; null when it cannot be read. Of its own
 * readings a run takes the last alone, which covers a minute.
 */
export function pressureMeter(windowMs, read = readMemoryPressure, now = () => performance.now(), kept = []) {
  const begun = now()
  const before = kept.filter(({ pressure }) => pressure !== null).map(({ age, pressure }) => ({ at: begun - age, pressure }))
  return () => {
    const pressure = read()
    const at = now()
    return pressure === null ? null : Math.max(pressure, ...before.filter((reading) => at - reading.at <= windowMs).map((reading) => reading.pressure))
  }
}

const gib = (value) => `${value.toFixed(1)} GiB`

const percent = (share) => `${(share * 100).toFixed(1)} %`

const FULL_WORKERS = 8
const SUITE_WORKERS = 4
/** Of a suite that a landing waits for (`--wide` of heavy.mjs, T-P6-703). */
const WIDE_WORKERS = 8

/**
 * vitest workers of an admitted run (measured in T-P6-115, see the README): its share of the cores, never above
 * the count that measured best and never below 4 (the least vitest.config.ts accepts). A smaller TSL_VITEST_WORKERS of the caller is kept.
 *
 * @param {string} kind @param {number} [cores] @param {string | undefined} [requested] @param {boolean} [wide]
 */
export function testWorkers(kind, cores = os.availableParallelism(), requested = undefined, wide = false) {
  const share = Math.max(4, kind === "full" ? Math.min(FULL_WORKERS, Math.floor(cores / 2)) : wide ? Math.min(WIDE_WORKERS, Math.floor(cores / 4)) : Math.min(SUITE_WORKERS, Math.floor(cores / 5)))
  const wanted = Number(requested)
  return Number.isInteger(wanted) && wanted >= 1 ? Math.min(wanted, share) : share
}

/**
 * How many test files `run-check.mjs --tests-only` runs at a time: as many as a wide suite when a `landing` waits for it, else 4 (T-P6-719). The number the caller
 * asked for in TSL_VITEST_WORKERS counts first. It is not written into the environment: no test and no key of a record sees it.
 *
 * @param {boolean} landing @param {string | undefined} [requested] @param {number} [cores]
 */
export const testFilesAtATime = (landing, requested = undefined, cores = os.availableParallelism()) => Number(requested) || (landing ? testWorkers("suite", cores, undefined, true) : 4)

/** Sets the worker knobs of vitest.config.ts in `env` to the share of `kind`. Returns the worker count. */
export function capTestWorkers(env, kind, cores = os.availableParallelism(), wide = false) {
  const workers = testWorkers(kind, cores, env.TSL_VITEST_WORKERS, wide)
  env.TSL_VITEST_WORKERS = String(workers)
  // vitest.config.ts reads an unset or empty spawn count as "the same as TSL_VITEST_WORKERS".
  if (env.TSL_VITEST_SPAWN_WORKERS) env.TSL_VITEST_SPAWN_WORKERS = String(testWorkers(kind, cores, env.TSL_VITEST_SPAWN_WORKERS, wide))
  return workers
}

/** `TSL_SLOTS` (default floor(cores/4), at least 1). Capacity below 1 is rejected, never waited on. */
export function slotCapacity(env = process.env, cores = os.availableParallelism()) {
  const raw = env.TSL_SLOTS
  if (raw === undefined || raw === "") return Math.max(1, Math.floor(cores / 4))
  const value = Number(raw)
  if (!Number.isInteger(value) || value < 1) throw new RangeError(`TSL_SLOTS must be an integer >= 1, got "${raw}"`)
  return value
}

/**
 * Start time of a process as text, or null. Owner records hold this text and other processes compare it, so it must not
 * depend on the caller: `ps` prints it in the time zone and locale of its environment, which are fixed here.
 */
export function processStart(pid) {
  const result = spawnSync("ps", ["-o", "lstart=", "-p", String(pid)], { encoding: "utf8", env: { ...process.env, LC_ALL: "C", TZ: "UTC" } })
  if (result.error !== undefined || result.status !== 0) return null
  const text = result.stdout.trim()
  return text === "" ? null : text
}

/** A killed process whose parent has not collected it yet still answers signal 0; it runs nothing. */
function isZombie(pid) {
  const result = spawnSync("ps", ["-o", "stat=", "-p", String(pid)], { encoding: "utf8" })
  return result.error === undefined && result.status === 0 && result.stdout.trim().startsWith("Z")
}

function pidAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === "EPERM"
  }
}

/** True while the process group of a queued command has a member. `start` is the start time of its leader. */
function groupAlive(group, start) {
  if (!Number.isInteger(group) || group < 2) return false
  if (!pidAlive(-group)) return false
  // The kernel does not reuse a pid while a group of that number exists, so only a live leader can be another process.
  const current = processStart(group)
  return current === null || typeof start !== "string" || current === start
}

/** True only when the owner is provably dead on this host. Unknown means alive. */
export function ownerProvablyDead(owner) {
  if (owner === null || typeof owner !== "object") return false
  return processProvablyDead(owner) && !groupAlive(owner.group, owner.groupStart)
}

function processProvablyDead(owner) {
  if (owner.host !== os.hostname() || !Number.isInteger(owner.pid) || owner.pid < 1) return false
  if (!pidAlive(owner.pid)) return true
  if (typeof owner.procStart === "string") {
    const current = processStart(owner.pid)
    if (current !== null && current !== owner.procStart) return true // pid reused by another process
  }
  return isZombie(owner.pid)
}

/** The scope that `scoped` made for the command of a queued run, with the number of that `heavy.mjs` in its name. */
const UNIT_NAME = /^tsl-(?:low|run)-(\d+)-[0-9a-f]{8}\.scope$/

/**
 * The scope that a run which was killed has left, or null (T-P6-723). It is ended, so nothing here may be a guess: the record names it, with the number of its own `heavy.mjs`, and no
 * process has that number now but perhaps the killed one, which nobody has collected. A number that another process has now is a doubt.
 */
export function scopeLeftBy(owner) {
  if (owner === null || typeof owner !== "object" || owner.host !== os.hostname() || typeof owner.procStart !== "string" || typeof owner.unit !== "string") return null
  if (!Number.isInteger(owner.pid) || Number(UNIT_NAME.exec(owner.unit)?.[1]) !== owner.pid) return null
  return !pidAlive(owner.pid) || (isZombie(owner.pid) && processStart(owner.pid) === owner.procStart) ? owner.unit : null
}

/** Ends that scope. Whatever is stopped in it ends too. */
function endScopeLeftBy(owner) {
  const unit = scopeLeftBy(owner)
  if (unit !== null) spawnSync("systemctl", ["--user", "kill", "--signal=SIGKILL", unit], { stdio: "ignore", timeout: 10_000 })
  return unit
}

/** How long the watchdog of a killed `heavy.mjs` has to end the run (it sends SIGKILL after 10 s) before a run that waits does it. */
const LEFT_MS = 20_000
/** After this time a run that waits says what holds the slots. */
const NAME_HOLDERS_MS = 60_000

/** The processes of a queued run: those of the group of its command, and those in its scope. Null when `ps` does not say. */
function processesOf(owner) {
  const { status, stdout } = spawnSync("ps", ["-eo", "pid=,pgid=,stat="], { encoding: "utf8", maxBuffer: 1 << 26 })
  if (status !== 0) return null
  const inScope = (pid) => {
    if (typeof owner.unit !== "string") return false
    try {
      return readFileSync(`/proc/${pid}/cgroup`, "utf8").includes(`/${owner.unit}`)
    } catch {
      return false // it has ended
    }
  }
  return stdout.trim().split("\n").map((line) => line.trim().split(/\s+/)).filter(([pid, group]) => Number(group) === owner.group || inScope(pid)).map(([pid, , state]) => ({ pid: Number(pid), state: state[0] }))
}

const STATES = { R: "running", S: "sleeping", D: "waiting for the disk", T: "stopped", t: "stopped by a tracer", Z: "ended, not collected", I: "idle" }

/** Which run holds the slot `name` and what its processes do, for one that waits; of a run that was killed, also how the slot gets free. */
export function describeHolder(name, owner) {
  if (owner === null) return `${name}: its record cannot be read, so it counts as live. When no run of it is left: rm -r of that folder`
  const processes = processesOf(owner)
  const states = new Map()
  for (const { state } of processes ?? []) states.set(state, (states.get(state) ?? 0) + 1)
  const counted = processes === null ? "its processes could not be read" : processes.length === 0 ? "no process of its command" : [...states].map(([state, count]) => `${count} ${STATES[state] ?? `in state ${state}`}`).join(", ")
  const said = `${name}: ${describeOwner(owner)}: ${counted}`
  if (!processProvablyDead(owner)) return said
  if (scopeLeftBy(owner) !== null) return `${said}. Its heavy.mjs was killed; what is left is ended after ${LEFT_MS / 1000} s`
  const left = (processes ?? []).map(({ pid }) => pid)
  return `${said}. Its heavy.mjs is gone and its record names no scope that surely is its own, so nothing is ended here. To free the slot, look at these processes and end them: ${left.join(" ") || "none found"}`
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
 * Gives the place `name` back in one step: its folder moves away, and is removed there. Removed at its place it is empty for a moment, another run
 * moves its own folder onto it, and the removal ends with ENOTEMPTY: that run of `heavy.mjs` died in the queue, before its command (T-P6-750).
 */
function free(dir, name) {
  const gone = path.join(dir, `.tmp-${unique()}`)
  try {
    renameSync(path.join(dir, name), gone)
  } catch (error) {
    if (error.code !== "ENOENT") throw error
  }
  rmSync(gone, { recursive: true, force: true })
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
    endScopeLeftBy(recheck) // a process with a group of its own is in no group that was looked at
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
    if (SLOT_NAME.test(name) || TICKET_NAME.test(name) || BESIDE_NAME.test(name)) {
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

/** The owner records of the notes beside the slots. */
function besides(dir) {
  try {
    return readdirSync(dir).filter((name) => BESIDE_NAME.test(name)).map((name) => readOwner(path.join(dir, name)))
  } catch {
    return []
  }
}

/**
 * Says to every run that wants to start that this process and its children may take `mayTake` GiB in all, without a slot (T-P6-733). `holds(groups)` names the process groups
 * that run now, whose memory is no longer to come. The note ends with `end()`, with this process, and by the next run in the queue when this process was killed.
 *
 * Nothing here throws. Where the note cannot be written, `failed` gets the reason, once, and the queue goes by what it knows. One that stays as it was asks for too much, never too little.
 */
export function noteBeside(mayTake, label, dir = defaultSlotDir(), failed = () => {}) {
  const owner = { mayTake, groups: [], label, token: randomBytes(8).toString("hex"), pid: process.pid, host: os.hostname(), startedAt: Date.now(), procStart: processStart(process.pid), cwd: process.cwd() }
  const draft = path.join(dir, `.tmp-${unique()}`)
  const note = path.join(dir, `beside-${unique()}`)
  let isTold = false
  const attempt = (write) => {
    try {
      write()
      return true
    } catch (error) {
      if (!isTold) failed(error.message)
      isTold = true
      return false
    }
  }
  const end = () => {
    process.off("exit", end)
    attempt(() => free(dir, path.basename(note)))
  }
  const isThere = attempt(() => {
    mkdirSync(draft, { recursive: true })
    writeFileSync(path.join(draft, "owner.json"), JSON.stringify(owner))
    renameSync(draft, note)
  })
  if (!isThere) {
    attempt(() => rmSync(draft, { recursive: true, force: true }))
    return { holds: () => {}, end: () => {} }
  }
  process.on("exit", end)
  const holds = (groups) =>
    void attempt(() => {
      const next = path.join(note, `.owner-${unique()}`)
      writeFileSync(next, JSON.stringify({ ...owner, groups }))
      renameSync(next, path.join(note, "owner.json"))
    })
  return { holds, end }
}

/** How long the stress part of a suite lets every other run pass (T-P6-376). Then it keeps its place by arrival, so a stream of suites cannot starve it. */
export const STRESS_YIELD_MS = 15 * 60_000

/**
 * How long a run that stands back lets the others go first (T-P6-447). After that it starts without looking at them, so landings that follow one another
 * for hours cannot keep it out. The first of them needs no idle processor: a scope with a low weight takes little from a landing. Nor does the first of
 * the others, for other users can fill the processor for as long as they like. The memory counts for all.
 */
export const LOW_YIELD_MS = 30 * 60_000

/**
 * The tickets in the order of the queue: trains, then by arrival, and behind them the stress parts that have waited for
 * less than `STRESS_YIELD_MS`. Every waiter must see the same order, or two of them could each wait for the other: while the
 * ticket of a `heavy.mjs` from before that rule is there, which goes by arrival alone, all go by arrival.
 */
export function arrange(tickets, now = Date.now()) {
  const known = tickets.every((run) => typeof run.stress === "boolean")
  const rank = (run) => (run.train === true ? 0 : known && run.stress && now - run.startedAt < STRESS_YIELD_MS ? 2 : 1)
  return tickets.toSorted((a, b) => rank(a) - rank(b) || a.startedAt - b.startedAt || (a.token < b.token ? -1 : 1))
}

/**
 * The queue: every readable ticket, in the order of `arrange`. An unreadable ticket cannot be ordered and never blocks. `old` marks the full check of a copy from before T-P6-799,
 * which waits by the rule of its time: for all suites but one.
 */
function queue(dir) {
  let names
  try {
    names = readdirSync(dir).filter((name) => TICKET_NAME.test(name))
  } catch {
    return []
  }
  const ticket = (name) => {
    const owner = readOwner(path.join(dir, name))
    return owner?.kind === "full" && !OWN_TICKET.test(name) ? { ...owner, old: true } : owner
  }
  return arrange(names.map(ticket).filter((owner) => owner !== null && RUN_KINDS.includes(owner.kind) && typeof owner.token === "string"))
}

/** Every run waits some 20 s, also on a free machine, while it measures the processor. A run of a landing that waits longer than this is held back. */
const HELD_BACK_MS = 60_000

/** Is a run of a landing held back in the queue? For work that can stop by itself and go on later (scripts/hand-mutants.mjs, a suite of a task in scripts/heavy.mjs). */
export const landingWaits = (dir = defaultSlotDir(), counts = (run) => run.train === true) => queue(dir).some((run) => counts(run) && Date.now() - run.startedAt > HELD_BACK_MS && !ownerProvablyDead(run))

/** A landing waits for this run: one of its gate, or a generator that its place runs before the gate (T-P6-662, PROTOCOL §9.2). */
const forLanding = (run) => run.train === true || run.generator === true

/** Does a landing, one of its generators or a full check run or wait now? Between two runs of a gate the answer can be no. For work that need not start today (scripts/net.mjs, T-P6-749). */
export const landingIsHere = (dir = defaultSlotDir()) => [...queue(dir).filter((run) => !ownerProvablyDead(run)), ...liveRuns(dir)].some((run) => forLanding(run) || (run.kind === "full" && run.low !== true))

/**
 * Must a live suite of a task, in the queue since `since`, end for a landing (T-P6-662)? Not when it has been there for `LOW_YIELD_MS`: such a run starts beside
 * landings that follow one another for hours, and would be ended again and again.
 */
export const mustGiveWay = (since, dir = defaultSlotDir(), now = Date.now()) => now - since < LOW_YIELD_MS && landingWaits(dir, forLanding)

/** The suite that may start next, or null. `live` holds the kind of every live run, `waiting` is the ordered queue. No full check counts here, live or waiting (T-P6-799). */
export const nextInQueue = (live, waiting, limits = RUN_LIMITS) => (live.filter((kind) => kind === "suite").length < limits.suite ? (waiting.find((run) => run.kind !== "full") ?? null) : null)

/** A run that stands back has room beside less than `limit` live runs, and always when it is the only one of its sort. */
const lowFits = (live, limit) => live.length < limit || !live.some((run) => run.low)

/** Beside a landing or its generator, live or waiting, one run that stands back is enough (T-P6-662): another would take processor and memory from it. */
const oneIsEnough = (live, waiting) => live.some((run) => run.low) && [...live, ...waiting].some(forLanding)

/**
 * Whether `run` is next (T-P6-447). `live` holds `{ kind, low, train, generator }` of every live run, `waiting` is the ordered queue with `run` in it.
 *
 * A run that stands back holds no place that another run waits for: the others count neither the live runs that stand back nor the waiting ones. It
 * takes a place that they leave free, lets every run before it in the queue go first until it has waited for `LOW_YIELD_MS`, and one of them may always be live, but
 * no second one beside a landing. A generator stands back too, but waits for no suite of a task and no landing: only for the generators before it.
 *
 * The preparation of a round, `prepares`, goes before every other run that stands back, however long that one waits, and after the run of a landing that could start now (T-P6-794). It ends none that
 * is live, and has no more places than they have.
 *
 * A full check waits for a live one and for those that came before it, and for no suite (T-P6-799). It does not wait for one that is `old`: that one may wait for suites.
 */
export function mayStart(run, live, waiting, now = Date.now(), limits = RUN_LIMITS) {
  const others = waiting.filter((other) => other.low !== true)
  const kinds = live.filter(({ low }) => !low).map(({ kind }) => kind)
  if (run.kind === "full") return !kinds.includes("full") && others.find((other) => other.kind === "full" && other.old !== true)?.token === run.token
  const next = nextInQueue(kinds, others, limits)
  if (run.low !== true) return next?.token === run.token
  const preparing = waiting.find((other) => other.prepares === true)
  if (preparing !== undefined) return preparing.token === run.token && next?.train !== true && (run.generator === true ? !live.some((other) => other.generator) : lowFits(live, limits.suite) && !oneIsEnough(live, waiting))
  if (run.generator === true) return !live.some((other) => other.generator) && waiting.find((other) => other.generator === true)?.token === run.token
  if (!lowFits(live, limits.suite) || oneIsEnough(live, waiting) || waiting.find((other) => other.low === true)?.token !== run.token) return false
  if (now - run.startedAt >= LOW_YIELD_MS) return true
  // What gave way to a generator would else take the memory back that the generator waits for.
  if (waiting.some((other) => other.generator === true)) return false
  // As for the other suites: a full check that waits for a live full check holds nothing back.
  const before = waiting.slice(0, waiting.findIndex((other) => other.token === run.token))
  return before.every((other) => other.kind === "full" && other.train !== true && kinds.includes("full"))
}

/** The live queued runs of `dir`: `{ name, kind, low, train, generator, owner }`. Kind and sort come from the name, so an unreadable owner still counts. */
function liveRuns(dir) {
  return occupants(dir).flatMap((name) => {
    const [, low, kind] = SLOT_NAME.exec(name) ?? []
    const owner = kind === undefined ? null : readOwner(path.join(dir, name))
    return kind === undefined ? [] : [{ name, kind, low: low !== undefined, train: owner?.train === true, generator: owner?.generator === true, owner }]
  })
}

/** Why the head of the queue has no place, or null when the limits leave it one. */
function noPlace(live, head, waiting) {
  if (head.generator === true) return live.some((run) => run.generator) ? "another generator runs" : null
  if (head.low === true && oneIsEnough(live, waiting)) return "a landing or its generator runs or waits, and beside it one run that stands back is enough: that one is live"
  if (head.kind === "full" ? !live.some((run) => run.kind === "full") : head.low === true ? lowFits(live, RUN_LIMITS.suite) : nextInQueue(live.filter(({ low }) => !low).map(({ kind }) => kind), [head]) !== null) return null
  const count = (kind) => live.filter((run) => run.kind === kind && (head.low === true || !run.low)).length
  return `no place beside the live runs (full: ${count("full")}, suite: ${count("suite")})`
}

/** How the reason of a run begins that only the guard holds back. */
const NEXT = "next in the queue; "

const describeOwner = (owner) => (owner === null ? "unreadable owner" : `pid ${owner.pid} ${owner.label ?? owner.cwd ?? ""}`.trim())

/** What runs and what waits, one line each (`heavy.mjs --status`). A run that is next has written into its ticket why it waits. */
export function describeQueue(dir) {
  const waiting = queue(dir)
  const live = liveRuns(dir)
  // The first run of each sort: a run that stands back is no head for the others, and a full check is none for a suite.
  const heads = [waiting.find((run) => run.kind === "full" && run.old !== true), waiting.find((run) => run.kind !== "full" && run.low !== true), waiting.find((run) => run.generator === true), waiting[0]]
  const why = (owner) => (heads.includes(owner) ? noPlace(live, owner, waiting) : null) ?? owner.waitsFor
  return [
    ...occupants(dir).map((name) => `${name}: ${describeOwner(readOwner(path.join(dir, name)))}`),
    ...besides(dir).map((owner) => `beside: ${describeOwner(owner)}`),
    ...waiting.map((owner, index) => `waiting ${index + 1}: ${owner.kind}${owner.train === true ? " (train)" : owner.generator === true ? " (generator)" : owner.low === true ? " (stands back)" : ""}${owner.prepares === true ? " (prepares a round)" : ""} ${describeOwner(owner)}${why(owner) ? `; ${why(owner)}` : ""}`),
  ]
}

/**
 * The admission this process runs under (`heavy.mjs` gives its command TSL_HEAVY_TOKEN), or null. Only a live slot
 * of the slot directory in force counts: a process with its own TSL_SLOT_DIR is not under the outer run.
 */
export function heldAdmission(env = process.env) {
  const token = env.TSL_HEAVY_TOKEN
  if (token === undefined || token === "") return null
  const run = liveRuns(defaultSlotDir(env)).find(({ owner }) => owner?.token === token)
  return run === undefined || ownerProvablyDead(run.owner) ? null : { name: run.name, kind: run.kind, pid: run.owner.pid }
}

export class SlotTimeoutError extends Error {}

/**
 * Wait for a free slot and take it (at most `opts.timeoutMs`, then throws SlotTimeoutError). Resolves to `{ name, release() }`; `release` is idempotent
 * and only ever removes the directory that carries this call's own token. The slot is also
 * released on process exit, SIGINT and SIGTERM (`signals: false` leaves the two signals to the caller).
 *
 * With `kind` ("full" or "suite") the call goes through the heavy-run queue: `train: true` goes to its head, `stress: true`
 * lets the other runs pass for a time (`arrange`). A guard is
 * optional: with `minIdle` the run also waits (but not when `low` is given and no live run has the same value: T-P6-447) until at least that share of the
 * processor was idle, or used by groups that give way to it (`low` of a reading of `readCpu`), over the last `idleWindowMs`, which it takes from the kept readings if it can, as it does with the memory (T-P6-656); with `maxLoad` alone, or where the processor times cannot be read, until the 1-minute load is at most
 * `maxLoad`. Both also wait until `settleMs` have passed since the last start. With `minMemory` the run waits as well until
 * that many GiB of memory (a suite: `memoryPerLiveSuite` more for each live one, or for one whose owner record has `mayTake` what that is above the GiB that `memoryOf` its process group holds, and for each note beside the slots the same) were available over the last `idleWindowMs`, and with `maxPressure` until at most that share of the last
 * minute was lost to waits for memory. It does so for at most `memoryWaitMs` for both together, counting only the time in which
 * nothing else held it back; a reading that cannot be taken holds nothing back. `slot.measure` is what the guard read; the owner
 * record keeps it as `measure`. `slot.short` is what was lacking when the run started without its memory, else null.
 * Without `minIdle` and `maxLoad` the memory alone decides, and no start is waited for: so a landing starts (T-P6-703).
 * With `low: true` the run stands back (T-P6-447, `mayStart`): it holds none of the places that the others wait for, with a kind or without.
 * With `prepares: true` too it goes before the others that stand back (T-P6-794).
 * With `generator: true` too it waits for no suite of a task and no landing, only for another generator, and a suite of a task gives way to it (T-P6-662).
 * `since` is when the run came to the queue first, if it was there before (a suite that gave way): its place and its waiting time count from then.
 * `slot.update(fields)` adds fields to the owner record (the process group of the command, and its scope).
 * `onWait()` is called once, when the run has found no place at its first try (T-P6-850).
 * While it waits it ends the scope of a run whose `heavy.mjs` was killed `leftMs` ago or longer, and after `nameHoldersMs` it says what holds the slots (T-P6-723).
 */
export async function acquireSlot(opts = {}) {
  const dir = opts.dir ?? defaultSlotDir()
  const kind = opts.kind ?? null
  if (kind !== null && !RUN_KINDS.includes(kind)) throw new RangeError(`run kind must be one of ${RUN_KINDS.join(", ")}, got "${kind}"`)
  const slots = kind === null ? (opts.slots ?? slotCapacity()) : kind === "full" ? RUN_LIMITS.full : RUN_LIMITS.suite
  if (!Number.isInteger(slots) || slots < 1) throw new RangeError(`slot capacity must be an integer >= 1, got ${slots}`)
  const sort = opts.low === true ? "low-" : ""
  const log = opts.log ?? (() => {})
  const timeoutMs = opts.timeoutMs ?? null // null = wait forever; run-check passes a bound
  if (timeoutMs !== null && (!Number.isFinite(timeoutMs) || timeoutMs < 0)) throw new RangeError(`slot wait timeout must be a number >= 0, got ${timeoutMs}`)
  const waitStart = Date.now()
  mkdirSync(dir, { recursive: true })

  const token = randomBytes(8).toString("hex")
  let owner = {
    ...(opts.owner ?? {}),
    ...(kind === null ? {} : { kind, train: opts.train === true, stress: opts.stress === true, ...(opts.low === undefined ? {} : { low: opts.low }), ...(opts.generator === true ? { generator: true } : {}), ...(opts.prepares === true ? { prepares: true } : {}) }),
    token,
    pid: process.pid,
    host: os.hostname(),
    startedAt: opts.since ?? Date.now(),
    procStart: processStart(process.pid),
    cwd: process.cwd(),
  }
  let mine = path.join(dir, `.tmp-${unique()}`)
  mkdirSync(mine)
  writeFileSync(path.join(mine, "owner.json"), JSON.stringify(owner))

  let held = null
  const findHeld = () => occupants(dir).find((name) => readOwner(path.join(dir, name))?.token === token) ?? null
  const release = () => {
    if (held === null) return
    held = null
    cleanup()
    const name = findHeld()
    if (name !== null) free(dir, name)
    rmSync(mine, { recursive: true, force: true })
  }
  /** Rewrite the owner record in `where` atomically: a reader sees the old record or the new one, never half of one. */
  const writeOwner = (where, fields) => {
    owner = { ...owner, ...fields }
    const next = path.join(where, `.owner-${unique()}`)
    writeFileSync(next, JSON.stringify(owner))
    renameSync(next, path.join(where, "owner.json"))
  }
  const update = (fields) => {
    const name = held === null ? null : findHeld()
    if (name !== null) writeOwner(path.join(dir, name), fields)
  }
  /** Take the first free `<prefix><i>`; null when all `count` names are taken. */
  const take = (prefix, count) => {
    for (let index = 0; index < count; index++) {
      const name = `${prefix}${index}`
      try {
        renameSync(mine, path.join(dir, name))
        held = { name }
        return { name, token, release, update }
      } catch (error) {
        if (!["EEXIST", "ENOTEMPTY", "EISDIR", "ENOTDIR"].includes(error.code)) throw error
      }
    }
    return null
  }
  /** When the last of the live runs started whose start this run counts. What a run that stands back uses is free for the others at once, so its start gives them nothing to wait for. */
  const lastStart = (live) => Math.max(0, ...live.filter((run) => opts.low !== false || !run.low).map((run) => run.owner?.admittedAt ?? 0))
  const idleWindowMs = opts.idleWindowMs ?? IDLE_WINDOW_MS
  // No run measures again what the runs before it have just measured (T-P6-656). A start changes what is idle, so for the processor only readings after the last one count.
  const kept = keptReadings(dir, idleWindowMs)
  const since = Date.now() - lastStart(liveRuns(dir))
  const meter = opts.minIdle === undefined ? null : idleMeter(idleWindowMs, opts.readCpu, undefined, kept.filter(({ age }) => age <= since))
  const memory = opts.minMemory === undefined ? null : memoryMeter(idleWindowMs, opts.readMemory, undefined, kept)
  const pressed = opts.maxPressure === undefined ? null : pressureMeter(idleWindowMs, opts.readPressure, undefined, kept)
  const memoryWaitMs = opts.memoryWaitMs ?? MEMORY_WAIT_MS
  let shortMs = 0 // how long memory alone has held this run back, added up over interruptions
  let shortAt = null // the time of the last poll, if memory alone held the run back then
  let measure = null
  let short = null // what was lacking when the run starts without its memory
  /** Why this queued run may not start now, or null when it is next and the guard allows it. */
  const heldBack = () => {
    const cpu = meter === null ? null : meter() // also while others are ahead: the window is full when the turn comes
    const free = memory === null ? null : memory()
    const pressure = pressed === null ? null : pressed()
    const shortBefore = shortAt
    shortAt = null
    const live = liveRuns(dir)
    const waiting = queue(dir)
    const seen = kind === "full" ? waiting.filter((run) => run.kind === "full" && run.old !== true) : opts.low === true ? waiting : waiting.filter((run) => run.kind !== "full" && run.low !== true)
    if (!mayStart(owner, live, waiting)) return `place ${seen.findIndex((run) => run.token === token) + 1} of ${seen.length} in the queue${opts.low === true && opts.generator !== true && oneIsEnough(live, waiting) ? `, ${noPlace(live, owner, waiting)}` : ""}`
    const looksAtProcessor = meter !== null || opts.maxLoad !== undefined
    if (!looksAtProcessor && memory === null && opts.maxPressure === undefined) return null
    const suites = live.filter((run) => run.kind === "suite")
    const minMemory = suites.reduce((sum, run) => sum + stillToCome(run, opts.memoryPerLiveSuite ?? 0, opts.memoryOf ?? (() => 0)), opts.minMemory + stillToComeBeside(dir, opts.memoryOf ?? (() => 0)))
    const memoryReadings = [
      ...(free === null ? [] : [{ reading: `${gib(free)} of memory available`, lack: free >= minMemory ? "" : `, below ${gib(minMemory)}` }]),
      ...(pressure === null ? [] : [{ reading: `${percent(pressure)} of the last minute lost to waits for memory`, lack: pressure <= opts.maxPressure ? "" : `, above ${percent(opts.maxPressure)}` }]),
    ]
    let processor
    if (!looksAtProcessor) processor = null
    else if (cpu === null) {
      const load = (opts.readLoad ?? (() => os.loadavg()[0]))()
      const maxLoad = opts.maxLoad ?? MAX_START_LOAD
      processor = `the 1-minute load is ${load.toFixed(1)}`
      if (!(load <= maxLoad)) return `${NEXT}${processor}, above ${maxLoad}`
    } else {
      if (cpu.share === null) return `${NEXT}measuring how much of the processor is idle`
      const yielded = cpu.yielded > 0 ? ` and ${percent(cpu.yielded)} was used by runs of low weight that give way,` : ""
      processor = `${percent(cpu.share)} of the processor was idle${yielded} over the last ${Math.round(cpu.ms / 1000)} s`
      // A generator does not count the suites of tasks here either.
      const alone = opts.low !== undefined && !live.some((run) => run.low === opts.low && (opts.generator !== true || run.generator))
      if (cpu.share + cpu.yielded < opts.minIdle && !alone) return `${NEXT}${processor}, below ${percent(opts.minIdle)}`
    }
    const settleMs = opts.settleMs ?? (processor === null ? 0 : cpu === null ? START_SETTLE_MS : IDLE_SETTLE_MS)
    if (Math.abs(Date.now() - lastStart(live)) < settleMs) return `${NEXT}the previous run started less than ${settleMs / 1000} s ago`
    const ofProcessor = processor === null ? [] : [processor]
    measure = [...ofProcessor, ...memoryReadings.map(({ reading }) => reading)].join(", ") || "nothing could be read"
    const lacking = memoryReadings.filter(({ lack }) => lack !== "")
    short = null
    if (lacking.length === 0) return null
    shortAt = performance.now()
    if (shortBefore !== null) shortMs += shortAt - shortBefore
    const minutes = `${memoryWaitMs / 60_000} min`
    if (shortMs < memoryWaitMs) return `${NEXT}${lacking.map(({ reading, lack }) => reading + lack).join(" and ")} (it waits ${minutes} for that at most)`
    measure = `${[...ofProcessor, ...memoryReadings.map(({ reading, lack }) => reading + lack)].join(", ")} after a wait of ${minutes}`
    short = lacking.map(({ reading, lack }) => reading + lack).join(" and ")
    return null
  }
  /** Writes why this run waits into its ticket, for `--status`; only a run that is next has a reason of its own. */
  const explain = (reason) => {
    const waitsFor = reason.startsWith(NEXT) ? reason.slice(NEXT.length) : null
    if (waitsFor !== (owner.waitsFor ?? null)) writeOwner(mine, { waitsFor })
    return { reason }
  }
  /** One admission attempt: `{ slot }` or `{ reason }`. The gate is only taken when this run looks admissible. */
  const admit = async () => {
    let reason = heldBack()
    if (reason !== null) return explain(reason)
    const gate = await acquireSlot({ dir: path.join(dir, "gate"), slots: 1, signals: opts.signals })
    try {
      reason = heldBack()
      if (reason !== null) return explain(reason)
      writeOwner(mine, { admittedAt: Date.now(), measure, waitsFor: null })
      const slot = take(`slot-${sort}${kind}-`, slots + (opts.generator === true ? 1 : 0))
      return slot === null ? { reason: "its slot names are taken" } : { slot: { ...slot, measure, short } }
    } finally {
      gate.release()
    }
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
  if (opts.signals !== false) {
    process.on("SIGINT", sigint)
    process.on("SIGTERM", sigterm)
  }
  held = { pending: true }

  let lastLog = 0
  let named = false
  let waits = false
  const killedSince = new Map() // the token of a run that was killed: since when this one knows it
  /** Ends what killed runs have left once their watchdogs have had their time. */
  const endLeftScopes = () => {
    for (const name of occupants(dir)) {
      const left = readOwner(path.join(dir, name))
      if (scopeLeftBy(left) === null) continue
      const since = killedSince.get(left.token) ?? performance.now()
      killedSince.set(left.token, since)
      if (performance.now() - since < (opts.leftMs ?? LEFT_MS)) continue
      const unit = endScopeLeftBy(left)
      if (unit === null) continue
      killedSince.set(left.token, performance.now())
      log(`${name}: its heavy.mjs (pid ${left.pid}) was killed and its command went on: ended ${unit}`)
    }
  }
  try {
    if (kind !== null) {
      const ticket = path.join(dir, `${kind === "full" ? "own" : "wait"}-${unique()}`)
      renameSync(mine, ticket) // the queue sees the ticket with its owner record, or not at all
      mine = ticket
    }
    for (;;) {
      reapStaleSlots(dir)
      endLeftScopes()
      let reason = null
      if (kind === null) {
        // One that stands back leaves the others all their places, as in the queue.
        const live = opts.low === true ? occupants(dir).flatMap((name) => ((found) => (found === null ? [] : [{ low: found[1] !== undefined }]))(/^slot-(low-)?\d+/.exec(name))) : []
        const slot = opts.low === true && !lowFits(live, slots) ? null : take(`slot-${sort}`, slots)
        if (slot !== null) return slot
      } else {
        const outcome = await admit()
        if (outcome.slot !== undefined) return outcome.slot
        reason = outcome.reason
      }
      if (!waits) opts.onWait?.()
      waits = true
      const describeHolders = () =>
        occupants(dir)
          .map((name) => `${name}: ${describeOwner(readOwner(path.join(dir, name)))}`)
          .join("; ") || "nobody"
      const total = kind === null ? `${slots} total` : `${kind}: ${reason}`
      if (timeoutMs !== null && Date.now() - waitStart >= timeoutMs) {
        throw new SlotTimeoutError(`no check slot became free within ${Math.round(timeoutMs / 1000)} s (${total}; held by ${describeHolders()})`)
      }
      if (Date.now() - lastLog > 30_000) {
        lastLog = Date.now()
        log(`waiting for a check slot (${total}; held by ${describeHolders()})`)
      }
      if (!named && Date.now() - waitStart >= (opts.nameHoldersMs ?? NAME_HOLDERS_MS)) {
        named = true
        for (const name of occupants(dir)) log(describeHolder(name, readOwner(path.join(dir, name))))
      }
      const poll = opts.pollMs ?? 200
      await sleep(poll + Math.floor(Math.random() * (poll / 2)))
    }
  } catch (error) {
    release()
    throw error
  }
}
