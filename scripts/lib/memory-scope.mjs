/**
 * A limit on the memory of one run, so that a run that grows without end dies alone (T-P6-444). On 2026-12-27 one process took 57 GiB, the kernel
 * ended it, and until then every run beside it stood still.
 *
 * The limit is that of a scope of systemd, a group of processes the kernel counts together: no child can leave it, and what the kernel ends is in it.
 * Where the user has no systemd, `watchTree` adds up the processes and the caller ends them. That is weaker: it looks twice a second, and a child whose
 * parent ended is not seen.
 */
import { spawn, spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

const GIB = 2 ** 30

/** GiB of memory a run of each kind may take, without swap. The measured peaks and the room above them: scripts/check-steps/README.md. */
export const MEMORY_LIMITS = { suite: 16, full: 40 }

/** The exit code of a run that died of its memory: that of SIGKILL. */
export const OUT_OF_MEMORY = 137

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

/** When `pid` began, in the kernel's own count: with it a number that was given again is known from the process that had it before. Null when it is gone. */
export const startOf = (pid) => processOf(pid)?.start ?? null

/** One that has ended and waits to be collected runs no more: whoever collects it can be a program we know nothing of. Its first thread can have ended before the others. */
function isRunning(pid, start) {
  if (startOf(pid) !== start) return false
  let threads = []
  try {
    threads = readdirSync(`/proc/${pid}/task`)
  } catch {
    // ended meanwhile
  }
  return threads.some((thread) => /\) [^ZX]/.test(text(`/proc/${pid}/task/${thread}/stat`) ?? ""))
}

/** Waits until each process of `tree` has ended, at most `limitMs`. A large one needs a while to die: 600 MiB took up to 167 ms on a busy machine (T-P6-600). */
export async function endOf(tree, limitMs) {
  const until = performance.now() + limitMs
  for (const [pid, start] of tree) while (isRunning(pid, start) && performance.now() < until) await new Promise((resolve) => setTimeout(resolve, 5))
}

/** The scope of this repository that `group`, the text of a `/proc/<pid>/cgroup`, names, and the process that made it, by its name; or undefined. */
const scopeIn = (group) => /^0::(.*\/tsl-(?:run|check|low)-(\d+)-[^/]+\.scope)(?:\/|$)/m.exec(group ?? "")

/**
 * The machine as `killTree` sees it; a test gives it another one.
 *
 * @typedef {{ parent: number, group: number, session: number, start: string | undefined }} Process
 * @typedef {{
 *   self: number, processes: () => Map<number, Process> | null, processOf: (pid: number) => Process | null, isStill: (pid: number, waits: boolean) => boolean,
 *   send: (pid: number, signal: string) => void, groupOf: (pid: number) => string | null, endScope: (scope: string) => void, say: (message: string) => void, now: () => number, pause: () => void,
 * }} Machine
 * @type {Machine}
 */
const MACHINE = {
  self: process.pid,
  processes,
  processOf,
  isStill,
  send,
  groupOf: (pid) => text(`/proc/${pid}/cgroup`),
  endScope: (scope) => {
    try {
      writeFileSync(path.join("/sys/fs/cgroup", scope, "cgroup.kill"), "1")
    } catch {
      // the scope is gone, or the kernel is older than 5.14
    }
  },
  say: (message) => console.error(message),
  now: Date.now,
  pause: () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1),
}

const STOP_MS = 5000

/**
 * The processes of `seen` (pid -> `{ parent, group, session }`, `pid` and below) in the order in which they are to be killed. When a group loses its last member
 * with a parent in another group of the session, the kernel wakes all that is stopped in it; whoever is woken has to be dead by then. So a process comes before
 * its parent, and one that does not tie its group to the session, because its parent has ended or is in another session, before those that do. When a group is
 * tied only by something that one of its own members started through another group, no order is right.
 */
export function killOrder(pid, seen) {
  const rank = new Map([...seen.keys()].map((one) => [one, 0]))
  const above = (one) => (one === pid ? undefined : seen.get(seen.get(one).parent))
  const loose = [...seen.keys()].filter((one) => one !== pid && above(one)?.session !== seen.get(one).session)
  const ties = [...seen].filter(([one, { group, session }]) => above(one)?.session === session && above(one).group !== group)
  for (let round = 0, changed = true; changed && round < 100; round++) {
    changed = false
    const raise = (one, least) => {
      if (rank.get(one) >= least) return
      rank.set(one, least)
      changed = true
    }
    for (const one of seen.keys()) if (above(one) !== undefined) raise(one, rank.get(seen.get(one).parent) + 1)
    const highest = new Map()
    for (const [one, { group }] of ties) highest.set(group, Math.max(highest.get(group) ?? 0, rank.get(one)))
    for (const one of loose) raise(one, (highest.get(seen.get(one).group) ?? -1) + 1)
  }
  return [...seen.keys()].sort((a, b) => rank.get(b) - rank.get(a))
}

/**
 * Ends `pid`, a child of this process whose end it has not been told yet, and all that it started: also what starts while this looks (T-P6-510). It returns when
 * every signal is sent, with the start of each process that it found (pid -> start): they have not ended yet (`endOf`). What only the kernel found, as it ended a
 * scope as a whole, is not among them.
 *
 * What it started is what is below it, and what is in a group or a session that one of these leads, though its parent has ended. All of it is stopped, and looked
 * for again until nothing new is there and nothing can start any more; only then it is killed. A scope of its own the kernel ends as a whole.
 *
 * A process is signalled only when it has the start that it had when it was found, so that no other one with its number is; a group only when nobody else has
 * its number. A scope is ended as a whole only when this process or one of those found made it, and never when this process is in it: a child started before
 * `enterScope` is still in the scope of the run around it. Not found is a process that left group and session, whose parent ended before this looked, and that
 * is in no such scope.
 *
 * @param {number} pid @param {Machine} [machine]
 */
export function killTree(pid, machine = MACHINE) {
  const { self, processes, processOf, isStill, send, now } = machine
  const known = new Map() // pid -> start
  const seen = new Map() // pid -> its parent, group and session when it was seen last
  const isKnown = (one) => known.has(one) && processOf(one)?.start === known.get(one)
  const isOurGroup = (group) => known.has(group) && (processOf(group) === null || isKnown(group)) // it may outlive its leader
  const until = now() + STOP_MS
  let newest = now()
  for (;;) {
    const still = known.size > 0 && [...known.keys()].every((one) => !isKnown(one) || isStill(one, now() - newest > 100))
    const all = processes()
    if (all === null) {
      for (const one of [-pid, pid]) send(one, "SIGKILL")
      return known
    }
    // The number of one that has ended still names its group, until another process has it.
    const ours = new Set([pid, ...known.keys()].filter((one) => !known.has(one) || !all.has(one) || all.get(one).start === known.get(one)))
    const found = new Map()
    for (let before = -1; before < found.size; ) {
      before = found.size
      for (const [one, { parent, group, session, start }] of all) {
        if (found.has(one) || one === self || !(ours.has(one) || ours.has(parent) || ours.has(group) || ours.has(session))) continue
        found.set(one, start)
        ours.add(one)
      }
    }
    const fresh = [...found].filter(([one, start]) => known.get(one) !== start)
    for (const [one, start] of fresh) known.set(one, start)
    for (const one of found.keys()) seen.set(one, all.get(one))
    if (still && fresh.length === 0) break
    if (now() > until) {
      machine.say(`killTree: after ${STOP_MS / 1000} s not every process below ${pid} was stopped; ${known.size} are ended, and one that was started meanwhile may go on`)
      break
    }
    // A group is stopped at once: of a chain where each starts the next and ends, no single one is there long enough.
    for (const group of new Set([...found.keys()].map((one) => all.get(one).group))) if (isOurGroup(group)) send(-group, "SIGSTOP")
    // Not only the fresh ones: the kernel wakes a stopped group when the parent of its leader ends.
    for (const one of known.keys()) if (isKnown(one) && !isStill(one, false)) send(one, "SIGSTOP")
    if (fresh.length > 0) newest = now()
    else machine.pause()
  }
  const left = [...known.keys()].filter(isKnown)
  const around = scopeIn(machine.groupOf(self))?.[1]
  const scopes = left.map((one) => scopeIn(machine.groupOf(one))).filter((found) => found && found[1] !== around && (Number(found[2]) === self || known.has(Number(found[2]))))
  for (const scope of new Set(scopes.map((found) => found[1]))) machine.endScope(scope)
  const groups = new Set(left.map((one) => processOf(one)?.group).filter((group) => group !== undefined && isOurGroup(group)))
  for (const one of killOrder(pid, new Map(left.map((one) => [one, seen.get(one)])))) if (isKnown(one)) send(one, "SIGKILL")
  // Last, since a group may hold the parent of another one.
  for (const group of groups) if (isOurGroup(group)) send(-group, "SIGKILL")
  return known
}

/** Ends what is left in the scope `unit` of `scoped`, when its command has ended and nothing of the run may go on. Without systemd there is nothing like it: a child with
 * a group of its own then outlives a run that is interrupted. */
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
 * What a run has of the processor beside others (T-P6-447). It is shared between scopes first, and `nice` counts only inside one: beside a busy scope nice 19
 * got as much as nice 0. A scope has a weight of 100. One that nobody waits for gets this, and has the whole processor when nobody else wants it.
 */
export const STAND_BACK_WEIGHT = 5
/**
 * All runs that stand back are in this one slice, which has that weight as a whole (T-P6-709). With a scope of its own beside the suite of a landing each of them counts by
 * itself, and a run with one busy thread has all its weight on one core, where the suite has only a part of its own. The dash puts the slice into `app.slice`, beside the
 * scopes of the other runs: the queue counts there what gives way (`readLowWeight`).
 *
 * NEVER A `CPUQuota` ON IT: Node counts one as fewer usable cores, and that count is in every key (`machine` of record-key.mjs), so such a run and a gate would share no result.
 */
export const LOW_SLICE = "app-tsllow.slice"
/** That of a run of a test, which has a queue of its own (`TSL_SLOT_DIR`): no test changes the slice in which real runs are. */
export const TEST_SLICE = "app-tsltest.slice"
const sliceName = () => (process.env.TSL_SLOT_DIR ? TEST_SLICE : LOW_SLICE)
const LOW = "tsl-low-"
const unitName = (prefix) => `${prefix}${process.pid}-${randomBytes(4).toString("hex")}.scope`

/**
 * What the journal says of a run: `Started <scope> - <this>`, and at its end the processor time of the scope. By the worktree it is known whose run that was (T-P6-791).
 *
 * @param {readonly string[]} command @param {string} [folder]
 */
export function describeRun(command, folder = process.cwd()) {
  let top = folder
  while (!existsSync(path.join(top, ".git")) && path.dirname(top) !== top) top = path.dirname(top)
  // systemd refuses a description of more than one line.
  return `in ${path.basename(path.dirname(top) === top ? folder : top)}: ${command.join(" ")}`.replace(/\p{Cc}+/gu, " ").slice(0, 1000)
}

/** The slice of the runs that stand back, with its weight, or null when systemd does not make it. The weight is systemd's until the next boot, so each run sets it. */
const lowSlice = (name = sliceName()) => (systemctl("set-property", "--runtime", name, `CPUWeight=${STAND_BACK_WEIGHT}`).status === 0 ? name : null)

/** What a scope that stands back asks for: its slice, and its weight there, where all have the same, or beside the other runs when there is no slice. */
function lowProperties(weight = STAND_BACK_WEIGHT) {
  const slice = lowSlice()
  return [...(slice === null ? [] : [["Slice", "s", slice]]), ["CPUWeight", "t", weight]]
}

/**
 * The words that start a command in a scope of its own with `limit` GiB, or null when the user has no systemd. The command keeps the process id, the
 * folder, the environment and the open files, but for `INVOCATION_ID`,
 * which is another one in each scope and would end every record. The kernel ends the whole scope when it needs more. `low`: nobody waits for it; else `weight`, if it is not the one that systemd gives. `command`: what will run there, for the journal.
 */
export function scoped(limit, { low = false, weight, command = [] } = {}) {
  if (!canScope()) return null
  const unit = unitName(low ? LOW : "tsl-run-")
  const { max, swap } = limitsOf(limit)
  return { unit, words: ["systemd-run", ...START_SCOPE, `--unit=${unit}`, `--description=${describeRun(command)}`, "-p", `MemoryMax=${max}`, "-p", `MemorySwapMax=${swap}`, "-p", "OOMPolicy=kill", ...(low ? lowProperties().flatMap(([name, , value]) => (name === "Slice" ? [`--slice=${value}`] : ["-p", `${name}=${value}`])) : weight === undefined ? [] : ["-p", `CPUWeight=${weight}`]), "--", "sh", "-c", 'unset INVOCATION_ID; exec "$@"', "sh"] }
}

/** Gives the scope `unit` another weight while it runs; false when systemd did not do it. */
export const setWeight = (unit, weight) => systemctl("set-property", "--runtime", unit, `CPUWeight=${weight}`).status === 0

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
 * kernel ends the largest process, so this one lives on and can say so. `low` as for `scoped`.
 */
export function enterScope(limit, { low = false } = {}) {
  const { max, swap } = limitsOf(limit)
  const unit = unitName(low ? LOW : "tsl-check-")
  if (!moveInto(unit, [["MemoryMax", "t", max], ["MemorySwapMax", "t", swap], ["OOMPolicy", "s", "continue"], ...(low ? lowProperties() : [])])) return null
  return {
    inside: folderOf("self", unit) !== null,
    kills: () => Number(/^oom_kill (\d+)$/m.exec(text(path.join(folderOf("self", unit) ?? "/", "memory.events")) ?? "")?.[1] ?? 0),
    stop: watchScope("self", unit),
  }
}

/** Moves this process into a new scope with these properties; false without systemd. */
function moveInto(unit, properties) {
  const values = [["PIDs", "au", 1, process.pid], ["Description", "s", describeRun(process.argv.slice(1))], ...properties].flat().map(String)
  const call = spawnSync("busctl", ["--user", "call", "org.freedesktop.systemd1", "/org/freedesktop/systemd1", "org.freedesktop.systemd1.Manager", "StartTransientUnit", "ssa(sv)a(sa(sv))", unit, "fail", String(properties.length + 2), ...values, "0"], { stdio: "ignore", timeout: 10_000 })
  if (call.status !== 0) return false
  // systemd answers before it has moved the process, and a child started before that stays outside.
  for (let left = 500; left > 0 && folderOf("self", unit) === null; left--) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20)
  return true
}

/** Does a gate wait for this process? Then one of those that started it is scripts/gate.mjs or scripts/gate-together.mjs. `read` gives the text of a file, or null. */
export const belowGate = (pid = process.pid, read = text) => isBelow(/\0?[^\0]*scripts\/gate(?:-together)?\.mjs\0/, pid, read)

/**
 * Does a landing wait for this process? Below a gate that judges a whole change, or anywhere below scripts/gate-together.mjs. A `gate.mjs --only` that somebody starts by hand, or its `--prepare`,
 * lands nothing: what it runs stands back like any run of a task (T-P6-703).
 */
export const belowLanding = (pid = process.pid, read = text) => isBelow(/(?:^|\0)[^\0]*scripts\/(?:gate-together\.mjs\0|gate\.mjs\0(?!(?:[^\0]*\0)*?--(?:only|prepare)[\0=]))/, pid, read)

/** Does a landing or the check of main wait for this process? Only then may it go before all others (`--train` of scripts/heavy.mjs). */
export const mayGoFirst = (pid = process.pid, read = text) => belowLanding(pid, read) || isBelow(/\/tslean-sentinel\/sentinel\.sh\0/, pid, read)

/** Is this process a part of what is run ahead of the gate of a round: the long generators, or what the gate would have to run first (T-P6-794)? */
export const belowPreparation = (pid = process.pid, read = text) => isBelow(/scripts\/(?:run-generators\.mjs\0--long|gate\.mjs\0(?:[^\0]*\0)*?--prepare)\0/, pid, read)

/** Is `words` in the command line of this process or of one of those that started it? */
function isBelow(words, pid, read) {
  for (let at = pid, left = 64; at > 1 && left > 0; left--) {
    if (words.test(read(`/proc/${at}/cmdline`) ?? "")) return true
    at = Number(/^PPid:\s+(\d+)$/m.exec(read(`/proc/${at}/status`) ?? "")?.[1] ?? 0)
  }
  return false
}

/**
 * May this process leave its scope for one with a limit on its memory (T-P6-706)? Null when it may not: it has a limit, a run of ours gave it its scope, or nobody can
 * tell. Else `{ weight }`: what it has when that is low, null for the normal one when a landing waits for it, else the one of a run that stands back.
 */
export function mayMove(read = text) {
  const group = /^0::(.*)$/m.exec(read("/proc/self/cgroup") ?? "")?.[1]
  if (group === undefined || /^tsl-/.test(path.basename(group))) return null
  const own = (name) => read(path.join("/sys/fs/cgroup", group, name))?.trim()
  if ((own("memory.max") ?? "max") !== "max") return null
  const weight = Number(own("cpu.weight") ?? 100)
  return { weight: weight < 100 ? weight : belowLanding(process.pid, read) ? null : STAND_BACK_WEIGHT }
}

/** Waits until this process is gone, however it ended, and then says it when the kernel ended something in the scope: the largest process there may be this one. */
const TELLS = `cat > /dev/null
ended=$(sed -n 's/^oom_kill //p' "$1/memory.events") peak=$(cat "$1/memory.peak")
[ "\${ended:-0}" -eq 0 ] || echo "memory: RED, ended for its memory: the limit is $2 GiB, its peak was $((peak / 1073741824)).$((peak % 1073741824 * 10 / 1073741824)) GiB, processes ended by the kernel: $ended. Nothing of this run counts as green. With another limit: node scripts/low.mjs --memory <GiB> -- <command>" >&2`

/**
 * For a run that nobody started in a scope with a limit: puts this process and all it starts from now on into one, where it may. `limit` in GiB, or what gives it.
 * Who reaches it is told in one line, and the run does not end with 0.
 * @param {number | (() => number | Promise<number>)} [limit]
 */
export async function limitHere(limit = MEMORY_LIMITS.suite, read = text) {
  const may = mayMove(read)
  if (may === null) return false
  const gib = Math.min(typeof limit === "function" ? await limit() : limit, machineMemory())
  const { max, swap } = limitsOf(gib)
  const unit = unitName(may.weight === null ? "tsl-check-" : LOW)
  if (!moveInto(unit, [["MemoryMax", "t", max], ["MemorySwapMax", "t", swap], ["OOMPolicy", "s", "continue"], ...(may.weight === null ? [] : lowProperties(may.weight))])) return false
  const folder = folderOf("self", unit)
  if (folder === null) return true
  const teller = spawn("sh", ["-c", TELLS, "sh", folder, String(gib)], { stdio: ["pipe", "ignore", "inherit"] })
  teller.on("error", () => {})
  teller.stdin.on("error", () => {})
  teller.stdin.unref()
  teller.unref()
  process.on("exit", () => {
    if ((memoryKills()?.count ?? 0) > 0) process.exitCode ||= OUT_OF_MEMORY
  })
  return true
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

/** What a run says that died of its memory; `live` null when it is no run of tests. Far below its limit it was ended for the machine: `systemd-oomd` ends a scope when all of them wait for memory. */
export const describeDeath = ({ limit, peak, live }) => {
  const early = peak !== null && peak < 0.9 * limit
  return `RED, ended for ${early ? "the memory of the machine, not for its own" : "its memory"}: the limit is ${limit} GiB${peak === null ? "" : `, its peak was ${peak.toFixed(1)} GiB`}. ${live === null ? "" : live.length === 0 ? "No test file is known to have been live. " : `Live test files: ${live.join(", ")}. `}Nothing of this run counts as green.`
}

/** The arguments that let a command of vitest note its live files, or none for another command or one that chooses its reporters itself. */
export function reportsLive(command) {
  const at = command.findIndex((word) => path.basename(word) === "vitest")
  if (at < 0 || at > 1 || command[at + 1] !== "run" || command.some((word) => word.startsWith("--reporter"))) return []
  return ["--reporter=default", `--reporter=${path.join(import.meta.dirname, "live-reporter.mjs")}`]
}

/** GiB of the whole machine: no limit can be above it. */
export const machineMemory = () => os.totalmem() / GIB
