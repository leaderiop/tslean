/**
 * A limit on the memory of one run, so that a run that grows without end dies alone (T-P6-444). On 2026-12-27 one process took 57 GiB, the kernel
 * ended it, and until then every run beside it stood still.
 *
 * The limit is that of a scope of systemd, a group of processes the kernel counts together: no child can leave it, and what the kernel ends is in it.
 * Where the user has no systemd, `watchTree` adds up the processes and the caller ends them. That is weaker: it looks twice a second, and a child whose
 * parent ended is not seen.
 */
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

const GIB = 2 ** 30

/** GiB of memory a run of each kind may take, without swap. The measured peaks and the room above them: scripts/check-steps/README.md. */
export const MEMORY_LIMITS = { suite: 16, full: 40 }

/** The folder where the runs of a queue note the test files they have started and not ended: `noteLive`. */
export const LIVE_DIR = "TSL_HEAVY_LIVE_DIR"

const text = (file) => {
  try {
    return readFileSync(file, "utf8")
  } catch {
    return null // ended meanwhile, or no Linux
  }
}

/** The processes below `pid`, and `pid`. */
function treeOf(pid) {
  const found = [pid]
  for (const one of found) {
    let threads = []
    try {
      threads = readdirSync(`/proc/${one}/task`)
    } catch {
      // ended meanwhile
    }
    for (const thread of threads) found.push(...(text(`/proc/${one}/task/${thread}/children`) ?? "").split(" ").filter(Boolean).map(Number))
  }
  return found
}

/** What `/proc` says now of every process: `Map(pid -> { parent, group, session, start })`; null where there is no `/proc`. */
function processes() {
  let names
  try {
    names = readdirSync("/proc")
  } catch {
    return null
  }
  const all = new Map(names.filter((name) => /^\d+$/.test(name)).flatMap((name) => {
    const one = processOf(Number(name))
    return one === null ? [] : [[Number(name), one]]
  }))
  return all.has(process.pid) ? all : null
}

function processOf(pid) {
  const said = text(`/proc/${pid}/stat`)
  if (said === null) return null
  const fields = said.slice(said.lastIndexOf(")") + 2).split(" ") // the name before it may hold blanks
  return { parent: Number(fields[1]), group: Number(fields[2]), session: Number(fields[3]), start: fields[19] }
}

/** Whether no thread of `pid` can start anything. `waits`: a thread that the kernel holds counts too, as one whose child was stopped before it became its program. */
function isStill(pid, waits) {
  let threads
  try {
    threads = readdirSync(`/proc/${pid}/task`)
  } catch {
    return true // ended
  }
  return threads.every((thread) => {
    const said = text(`/proc/${pid}/task/${thread}/stat`)
    return said === null || (waits ? "TtZXD" : "TtZX").includes(said[said.lastIndexOf(")") + 2])
  })
}

function send(pid, signal) {
  try {
    process.kill(pid, signal)
  } catch {
    // ended meanwhile
  }
}

/** The folders of the scopes of this repository that hold one of `pids`, but none that holds this process too. */
function scopesOf(pids) {
  const scopeOf = (pid) => /^0::(.*\/tsl-(?:run|check)-[^/]+\.scope)(?:\/|$)/m.exec(text(`/proc/${pid}/cgroup`) ?? "")?.[1]
  const own = text("/proc/self/cgroup") ?? ""
  return [...new Set(pids.map(scopeOf))].filter((scope) => scope !== undefined && !own.includes(`${scope}/`) && !own.includes(`${scope}\n`)).map((scope) => path.join("/sys/fs/cgroup", scope))
}

const STOP_MS = 5000

/**
 * Ends `pid`, a child of this process whose end it has not been told yet, and all that it started: also what starts while this looks (T-P6-510). It returns when
 * every signal is sent.
 *
 * What it started is what is below it, and what is in a group or a session that one of these leads, though its parent has ended. All of it is stopped, and looked
 * for again until nothing new is there and nothing can start any more; only then it is killed. A scope of its own the kernel ends as a whole.
 *
 * A process is signalled only when it has the start that it had when it was found, so that no other one with its number is. Not found is a process that
 * left group and session, whose parent ended before this looked, and that is in no scope of its own.
 */
export function killTree(pid) {
  const known = new Map() // pid -> start
  const isKnown = (one) => processOf(one)?.start === known.get(one)
  const until = Date.now() + STOP_MS
  let newest = Date.now()
  for (;;) {
    const still = known.size > 0 && [...known.keys()].every((one) => isStill(one, Date.now() - newest > 100))
    const all = processes()
    if (all === null) {
      for (const one of [-pid, pid]) send(one, "SIGKILL")
      return
    }
    // The number of one that has ended still names its group, until another process has it.
    const ours = new Set([pid, ...known.keys()].filter((one) => !known.has(one) || !all.has(one) || all.get(one).start === known.get(one)))
    const found = new Map()
    for (let before = -1; before < found.size; ) {
      before = found.size
      for (const [one, { parent, group, session, start }] of all) {
        if (found.has(one) || one === process.pid || !(one === pid || ours.has(parent) || ours.has(group) || ours.has(session))) continue
        found.set(one, start)
        ours.add(one)
      }
    }
    const fresh = [...found].filter(([one, start]) => known.get(one) !== start)
    if ((still && fresh.length === 0) || Date.now() > until) break
    // A group is stopped at once: of a chain where each starts the next and ends, no single one is there long enough.
    for (const group of new Set([...found.keys()].map((one) => all.get(one).group))) if (ours.has(group)) send(-group, "SIGSTOP")
    for (const [one, start] of fresh) {
      known.set(one, start)
      if (isKnown(one)) send(one, "SIGSTOP")
    }
    if (fresh.length > 0) newest = Date.now()
    else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1)
  }
  const left = [...known.keys()].filter(isKnown)
  for (const scope of scopesOf(left)) {
    try {
      writeFileSync(path.join(scope, "cgroup.kill"), "1")
    } catch {
      // the scope is gone, or the kernel is older than 5.14
    }
  }
  for (const one of left) {
    const group = processOf(one)?.group
    if (group !== undefined && known.has(group)) send(-group, "SIGKILL")
    if (isKnown(one)) send(one, "SIGKILL")
  }
}

/** Ends what is left in the scope `unit` of `scoped`, when its command has ended and nothing of the run may go on. */
export const endScope = (unit) => void systemctl("kill", "--signal=SIGKILL", unit)

/** GiB of memory that the process `pid` and all below it hold for themselves, in swap too. Files the kernel keeps in memory do not count: it can drop them. */
export function memoryOfTree(pid) {
  let kib = 0
  for (const one of treeOf(pid)) for (const [, value] of (text(`/proc/${one}/status`) ?? "").matchAll(/^(?:RssAnon|RssShmem|VmSwap):\s+(\d+) kB$/gm)) kib += Number(value)
  return (kib * 1024) / GIB
}

/** Follows the memory of the tree of `pid`. `stop()` returns the peak in GiB; `over(peak)` is called once, when it is above `limit`. */
export function watchTree(pid, { limit = Infinity, over = () => {}, everyMs = 500 } = {}) {
  let peak = 0
  let told = false
  let wait = Math.min(50, everyMs) // a short run has ended before the first half second
  let timer
  const next = () => {
    timer = setTimeout(look, wait).unref()
    wait = Math.min(2 * wait, everyMs)
  }
  const look = () => {
    peak = Math.max(peak, memoryOfTree(pid))
    next()
    if (peak <= limit || told) return
    told = true
    over(peak)
  }
  next()
  return () => {
    clearTimeout(timer)
    return peak
  }
}

const systemctl = (...args) => spawnSync("systemctl", ["--user", ...args], { encoding: "utf8", timeout: 10_000 })
const limitsOf = (gib) => ({ max: Math.round(gib * GIB), swap: 0 })

// Without the last option systemd puts the values of variables into the words of the command.
const START_SCOPE = ["--user", "--scope", "--quiet", "--expand-environment=no"]
const canScope = () => spawnSync("systemd-run", [...START_SCOPE, "--", "true"], { stdio: "ignore", timeout: 10_000 }).status === 0

/** The folder of the control group in which `scoped` starts its scopes, or null when it cannot start one. */
export function sliceOfRuns() {
  const manager = /^0::(.*\/user@\d+\.service)(?:\/|$)/m.exec(text("/proc/self/cgroup") ?? "")?.[1]
  return manager !== undefined && canScope() ? path.join("/sys/fs/cgroup", manager, "app.slice") : null
}

/**
 * The words that start a command in a scope of its own with `limit` GiB, or null when the user has no systemd. The command keeps the process id, the
 * folder, the environment and the open files, but for `INVOCATION_ID`,
 * which is another one in each scope and would end every record. The kernel ends the whole scope when it needs more.
 */
export function scoped(limit) {
  if (!canScope()) return null
  const unit = `tsl-run-${process.pid}-${randomBytes(4).toString("hex")}.scope`
  const { max, swap } = limitsOf(limit)
  return { unit, words: ["systemd-run", ...START_SCOPE, `--unit=${unit}`, "-p", `MemoryMax=${max}`, "-p", `MemorySwapMax=${swap}`, "-p", "OOMPolicy=kill", "--", "sh", "-c", 'unset INVOCATION_ID; exec "$@"', "sh"] }
}

/** `{ peak }` in GiB of a scope that the kernel ended for its memory, `peak` null when systemd does not know it; else null. `killed`: its command died of SIGKILL, so systemd may still be writing it down. */
export async function diedOfMemory(unit, killed) {
  for (let left = killed ? 100 : 1; left > 0; left--) {
    const said = systemctl("show", unit, "-p", "Result", "-p", "MemoryPeak").stdout ?? ""
    if (/^Result=oom-kill$/m.test(said)) {
      systemctl("reset-failed", unit)
      const peak = /^MemoryPeak=(\d+)$/m.exec(said)?.[1]
      return { peak: peak === undefined ? null : Number(peak) / GIB }
    }
    if (left > 1) await new Promise((resolve) => setTimeout(resolve, 100))
  }
  return null
}

/** The folder of the group that `pid` is in when that is the scope `unit`, else null. */
function folderOf(pid, unit) {
  const group = /^0::(.*)$/m.exec(text(`/proc/${pid}/cgroup`) ?? "")?.[1]
  return group?.endsWith(`/${unit}`) ? path.join("/sys/fs/cgroup", group) : null
}

/**
 * Follows what the kernel counts for the scope `unit` of `pid`. `stop()` returns `{ peak, held }` in GiB, or null when it was never read: the peak of all, and the
 * most that could not be dropped, which is what the processes hold and the files of a `/tmp` in memory.
 */
export function watchScope(pid, unit, everyMs = 1000) {
  let seen = null
  const look = () => {
    const folder = folderOf(pid, unit)
    const peak = folder === null ? null : text(path.join(folder, "memory.peak"))
    if (peak === null) return
    const held = [...(text(path.join(folder, "memory.stat")) ?? "").matchAll(/^(?:anon|shmem) (\d+)$/gm)].reduce((sum, [, value]) => sum + Number(value), 0) / GIB
    seen = { peak: Number(peak) / GIB, held: Math.max(held, seen?.held ?? 0) }
  }
  const timer = setInterval(look, everyMs)
  timer.unref()
  return () => {
    clearInterval(timer)
    look()
    return seen
  }
}

/** One line about the memory of a run that has ended. */
export const describeUse = ({ peak, held }, limit) => `at most ${peak.toFixed(1)} GiB of memory counted, ${held.toFixed(1)} of it held, limit ${limit}`

/**
 * Puts this process, and with it every child it starts from now on, into a scope with `limit` GiB: for a run nobody started in one. Returns null without
 * systemd, else `{ inside, kills(), stop }`: whether it was moved in time, how many processes the kernel has ended in it, and that of `watchScope`. The
 * kernel ends the largest process, so this one lives on and can say so.
 */
export function enterScope(limit) {
  const { max, swap } = limitsOf(limit)
  const unit = `tsl-check-${process.pid}-${randomBytes(4).toString("hex")}.scope`
  const properties = ["PIDs", "au", "1", String(process.pid), "MemoryMax", "t", String(max), "MemorySwapMax", "t", String(swap), "OOMPolicy", "s", "continue"]
  const call = spawnSync("busctl", ["--user", "call", "org.freedesktop.systemd1", "/org/freedesktop/systemd1", "org.freedesktop.systemd1.Manager", "StartTransientUnit", "ssa(sv)a(sa(sv))", unit, "fail", "4", ...properties, "0"], { stdio: "ignore", timeout: 10_000 })
  if (call.status !== 0) return null
  // systemd answers before it has moved the process, and a child started before that stays outside.
  for (let left = 500; left > 0 && folderOf("self", unit) === null; left--) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20)
  return {
    inside: folderOf("self", unit) !== null,
    kills: () => Number(/^oom_kill (\d+)$/m.exec(text(path.join(folderOf("self", unit) ?? "/", "memory.events")) ?? "")?.[1] ?? 0),
    stop: watchScope("self", unit),
  }
}

/** `{ group, count }`: the group that this process is in, and how many processes the kernel has ended in it for memory; null when nobody can tell. */
export function memoryKills() {
  const group = /^0::(.*)$/m.exec(text("/proc/self/cgroup") ?? "")?.[1]
  const count = group === undefined ? undefined : /^oom_kill (\d+)$/m.exec(text(path.join("/sys/fs/cgroup", group, "memory.events")) ?? "")?.[1]
  return count === undefined ? null : { group, count: Number(count) }
}

/**
 * To ask before something runs below this process; the answer is a question for its end. It gives null, or why what ran leaves no record, however green it is: the
 * kernel ended a process of the group meanwhile, and it may have overlooked that this was its child. A death counts for all that ran beside it.
 */
export function harmSince(kills = memoryKills) {
  const before = kills()
  return () => {
    const now = kills()
    if (before === null || now?.group !== before.group) return "nobody can tell here whether the kernel ended a process for its memory while it ran"
    return now.count === before.count ? null : "the kernel ended a process for its memory while it ran"
  }
}

/** Notes that this process runs the test file `file`, for the message of a run that dies. Returns what takes the note away. */
export function noteLive(file, dir = process.env[LIVE_DIR]) {
  if (!dir) return () => {}
  const note = path.join(dir, `${process.pid}-${randomBytes(4).toString("hex")}`)
  try {
    mkdirSync(dir, { recursive: true })
    writeFileSync(note, file)
  } catch {
    return () => {} // the message says less then
  }
  return () => rmSync(note, { force: true })
}

/** The test files that were live, as `noteLive` left them. */
export function liveFiles(dir) {
  try {
    return [...new Set(readdirSync(dir).map((name) => text(path.join(dir, name))).filter((file) => file !== null && file !== ""))].sort()
  } catch {
    return []
  }
}

/** What a run says that died of its memory. Far below its limit it was ended for the machine: `systemd-oomd` ends a scope when all of them wait for memory. */
export const describeDeath = ({ limit, peak, live }) => {
  const early = peak !== null && peak < 0.9 * limit
  return `RED, ended for ${early ? "the memory of the machine, not for its own" : "its memory"}: the limit is ${limit} GiB${peak === null ? "" : `, its peak was ${peak.toFixed(1)} GiB`}. ${live.length === 0 ? "No test file is known to have been live" : `Live test files: ${live.join(", ")}`}. Nothing of this run counts as green.`
}

/** The arguments that let a command of vitest note its live files, or none for another command or one that chooses its reporters itself. */
export function reportsLive(command) {
  const at = command.findIndex((word) => path.basename(word) === "vitest")
  if (at < 0 || at > 1 || command[at + 1] !== "run" || command.some((word) => word.startsWith("--reporter"))) return []
  return ["--reporter=default", `--reporter=${path.join(import.meta.dirname, "live-reporter.mjs")}`]
}

/** GiB of the whole machine: no limit can be above it. */
export const machineMemory = () => os.totalmem() / GIB
