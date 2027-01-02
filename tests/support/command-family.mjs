import { existsSync, readdirSync, readFileSync } from "node:fs"

/** The programs that a command starts inherit this variable, also those in a session of their own. A command inside a command adds its own word. */
export const MARK = "TSL_TEST_COMMAND"

const LOOKS = 500
const PAUSE_MS = 10

/** The processes of this machine. The rows give others, with their states in order. */
const LINUX = {
  pids: () => readdirSync("/proc").filter((name) => /^\d+$/.test(name) && name !== String(process.pid)).map(Number),
  read: (pid, name) => readFileSync(`/proc/${pid}/${name}`, "utf8"),
  signal: (pid, name) => process.kill(pid, name),
  pause: () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, PAUSE_MS),
}

const textOf = (system, pid, name) => {
  try {
    return system.read(pid, name)
  } catch {
    return null // It ended meanwhile, or it is another user's.
  }
}

/** `<pid> (<name>) <state> <parent> ...`, and a name may hold anything. The number of a process is given again after its end, and `start` is not. */
function statOf(system, pid) {
  const fields = textOf(system, pid, "stat")?.replace(/^.*\)\s+/s, "").split(" ")
  return fields && { state: fields[0], parent: Number(fields[1]), start: fields[19] }
}

const isDead = ({ state }) => state === "Z" || state === "X"

/** Whether a process without an environment is only for a moment so: in the middle of `exec`, or at its end, when its memory goes before it does. Nobody can say then
 * whose it is. One that was started without any variable has a command, and a thread of the kernel has the parent 2. */
const isBetween = (system, pid, { parent }) =>
  parent !== 2 && pid !== 2 && textOf(system, pid, "cmdline") === "" && /^Uid:\t(\d+)/m.exec(textOf(system, pid, "status") ?? "")?.[1] === String(process.getuid())

/** One look: `found`, the processes with `mark` and all that descend from them, each with its start, and `between`, those of which the mark cannot be read now. */
function look(mark, system) {
  const all = new Map()
  const found = new Map()
  const between = new Set()
  for (const pid of system.pids()) {
    const stat = statOf(system, pid)
    if (!stat || isDead(stat)) continue
    all.set(pid, stat)
    const environment = textOf(system, pid, "environ")
    if (environment?.split("\0").some((entry) => entry.startsWith(`${MARK}=`) && entry.includes(mark))) found.set(pid, stat.start)
    else if (!environment && isBetween(system, pid, stat)) between.add(pid)
  }
  for (let size = -1; size !== found.size; ) {
    size = found.size
    for (const [pid, { parent, start }] of all) if (found.has(parent)) found.set(pid, start)
  }
  return { found, between }
}

/**
 * Ends every process with `mark`, and all that descend from them: `{ count, left, unknown }`. `left` are those that had not ended at the limit, and `unknown`
 * those of which nobody could say until then whose they are.
 *
 * Each is stopped before the next look, so that none starts another one meanwhile. A killed process loses its mark before it ends, so the end is asked of
 * the process itself (T-P6-877).
 */
export function endFamily(mark, system = LINUX) {
  if (!existsSync("/proc/self/environ")) return { count: 0, left: [], unknown: [] }
  const send = (pids, name) => {
    for (const pid of pids) try { system.signal(pid, name) } catch {} // It ended meanwhile.
  }
  const family = new Map()
  let unknown
  for (let looks = 0; ; ) {
    const { found, between } = look(mark, system)
    const fresh = [...found].filter(([pid, start]) => family.get(pid) !== start)
    send(fresh.map(([pid]) => pid), "SIGSTOP")
    for (const [pid, start] of fresh) family.set(pid, start)
    // Only those of the first look that found nobody new: on a busy machine some other process is always being started.
    unknown = fresh.length > 0 ? undefined : [...between].filter((pid) => unknown?.includes(pid) ?? true)
    if (unknown?.length === 0 || looks === LOOKS) break
    if (unknown !== undefined) {
      looks++
      system.pause()
    }
  }
  send(family.keys(), "SIGKILL")
  const living = () => [...family].filter(([pid, start]) => {
    const stat = statOf(system, pid)
    return stat && stat.start === start && !isDead(stat)
  }).map(([pid]) => pid)
  let left = living()
  for (let looks = 0; left.length > 0 && looks < LOOKS; looks++) {
    system.pause()
    left = living()
  }
  return { count: family.size, left, unknown: unknown ?? [] }
}

/** What `endFamily` did, for the message about the command. `own`: how many of them are the command itself. */
export function wordsOf({ count, left, unknown }, own = 0) {
  const seconds = (LOOKS * PAUSE_MS) / 1000
  return [
    count > own ? `, and so were ${count - own} process(es) that it had started` : "",
    left.length > 0 ? `; killed and not ended after ${seconds} s: pid ${left.join(", ")}` : "",
    unknown.length > 0 ? `; in the middle of a start or an end for ${seconds} s, and nobody can say whose: pid ${unknown.join(", ")}` : "",
  ].join("")
}
