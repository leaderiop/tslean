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
export const LIVE_DIR = "TSL_LIVE_DIR"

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
  const look = () => {
    peak = Math.max(peak, memoryOfTree(pid))
    if (peak <= limit || told) return
    told = true
    over(peak)
  }
  const timer = setInterval(look, everyMs)
  timer.unref()
  return () => {
    clearInterval(timer)
    return peak
  }
}

const systemctl = (...args) => spawnSync("systemctl", ["--user", ...args], { encoding: "utf8", timeout: 10_000 })
const limitsOf = (gib) => ({ max: Math.round(gib * GIB), swap: 0 })

/**
 * The words that start a command in a scope of its own with `limit` GiB, or null when the user has no systemd. The command keeps the process id, the
 * folder, the environment and the open files, and one that is missing ends with 127 as in a shell. The kernel ends the whole scope when it needs more.
 */
export function scoped(limit) {
  // Without the last option systemd puts the values of variables into the words of the command.
  const start = ["--user", "--scope", "--quiet", "--expand-environment=no"]
  if (spawnSync("systemd-run", [...start, "--", "true"], { stdio: "ignore", timeout: 10_000 }).status !== 0) return null
  const unit = `tsl-run-${process.pid}-${randomBytes(4).toString("hex")}.scope`
  const { max, swap } = limitsOf(limit)
  return { unit, words: ["systemd-run", ...start, `--unit=${unit}`, "-p", `MemoryMax=${max}`, "-p", `MemorySwapMax=${swap}`, "-p", "OOMPolicy=kill", "--", "sh", "-c", 'exec "$@"', "sh"] }
}

/** The peak in GiB of a scope that the kernel ended for its memory, else null. `killed`: its command died of SIGKILL, so systemd may still be writing it down. */
export async function diedOfMemory(unit, killed) {
  for (let left = killed ? 20 : 1; left > 0; left--) {
    const said = systemctl("show", unit, "-p", "Result", "-p", "MemoryPeak").stdout ?? ""
    if (/^Result=oom-kill$/m.test(said)) {
      systemctl("reset-failed", unit)
      return Number(/^MemoryPeak=(\d+)$/m.exec(said)?.[1] ?? 0) / GIB
    }
    if (left > 1) await new Promise((resolve) => setTimeout(resolve, 100))
  }
  return null
}

/**
 * Puts this process, and with it every child it starts from now on, into a scope with `limit` GiB: for a run nobody started in one. Returns null without
 * systemd, else `kills()`: how many processes the kernel has ended in it. It ends the largest one, so this process lives on and can say so.
 */
export function enterScope(limit) {
  const { max, swap } = limitsOf(limit)
  const unit = `tsl-check-${process.pid}-${randomBytes(4).toString("hex")}.scope`
  const properties = ["PIDs", "au", "1", String(process.pid), "MemoryMax", "t", String(max), "MemorySwapMax", "t", String(swap), "OOMPolicy", "s", "continue"]
  const call = spawnSync("busctl", ["--user", "call", "org.freedesktop.systemd1", "/org/freedesktop/systemd1", "org.freedesktop.systemd1.Manager", "StartTransientUnit", "ssa(sv)a(sa(sv))", unit, "fail", "4", ...properties, "0"], { stdio: "ignore", timeout: 10_000 })
  if (call.status !== 0) return null
  // systemd answers before it has moved the process.
  for (let left = 100; left > 0; left--) {
    const group = /^0::(.*)$/m.exec(text("/proc/self/cgroup") ?? "")?.[1]
    if (group?.endsWith(`/${unit}`)) {
      const folder = path.join("/sys/fs/cgroup", group)
      return { kills: () => Number(/^oom_kill (\d+)$/m.exec(text(path.join(folder, "memory.events")) ?? "")?.[1] ?? 0) }
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20)
  }
  return null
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

/** What a run says that died of its memory. */
export const describeDeath = ({ limit, peak, live }) =>
  `RED, ended for its memory: the limit is ${limit} GiB${peak === null ? "" : `, its peak was ${peak.toFixed(1)} GiB`}. ${live.length === 0 ? "No test file is known to have been live" : `Live test files: ${live.join(", ")}`}. Nothing of this run counts as green.`

/** The arguments that let a command of vitest note its live files, or none for another command or one that chooses its reporters itself. */
export function reportsLive(command) {
  const at = command.findIndex((word) => path.basename(word) === "vitest")
  if (at < 0 || at > 1 || command[at + 1] !== "run" || command.some((word) => word.startsWith("--reporter"))) return []
  return ["--reporter=default", `--reporter=${path.join(import.meta.dirname, "live-reporter.mjs")}`]
}

/** GiB of the whole machine: no limit can be above it. */
export const machineMemory = () => os.totalmem() / GIB
