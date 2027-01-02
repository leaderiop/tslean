/**
 * What a test file leaves alive when it has ended (T-P6-452). A traced run knows its processes (scripts/lib/test-record-trace.c). Every other run gives them a
 * mark, a variable of their environment, which each process hands on to those it starts, also when it goes to the background or into a session of its own. A
 * process that is started with an environment made by hand has no mark, and is not found.
 */
import { randomBytes } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import { setTimeout } from "node:timers/promises"

/** What the processes of a good run have to end after the tests: the helpers of T-P6-391 look for the end of theirs. */
export const LEFT_GRACE_MS = 5000

/** The list of the tracer: `{ left: [{ pid, age, command }], settledMs, waited }`. `waited`: how often a removal or a move was held for a look of another thread, and how long in all and at most (T-P6-855). */
export function readLeft(file) {
  const lines = readFileSync(file, "utf8").trimEnd().split("\n")
  const settled = /^settled (\d+)$/.exec(lines.pop() ?? "")
  const waited = /^waited (\d+) (\d+) (\d+)$/.exec(lines.pop() ?? "")
  if (settled === null || waited === null) throw new Error(`${file} has no end: the tracer was ended`)
  return { left: lines.map((line) => /^(\d+) (-?\d+) (.*)$/.exec(line)).filter(Boolean).map(([, pid, age, command]) => ({ pid: Number(pid), age: Number(age), command })), settledMs: Number(settled[1]), waited: { times: Number(waited[1]), ms: Number(waited[2]) / 1000, longestMs: Number(waited[3]) / 1000 } }
}

export const MARK = "TSL_RUN_MARK"
export const newMark = () => `${process.pid}-${randomBytes(8).toString("hex")}`

const ENDING = 0x4 // PF_EXITING in the flags of /proc/<pid>/stat: set before the memory goes
const TICKS = 100 // of a second, in /proc on every Linux that runs node

/**
 * One look at the processes: `found`, those with this mark, and `starting`, those of ours in the middle of `exec`. Then the kernel gives neither its
 * environment nor its command for a moment, on a busy machine for longer, and nobody can say whose it is.
 */
function look(mark, proc) {
  const of = (pid, name) => {
    try {
      return readFileSync(`${proc}/${pid}/${name}`, "utf8")
    } catch {
      return null // it has ended, or is somebody else's
    }
  }
  /**
   * Is it only for a moment that the environment is empty, or closed to us? One that was started without any variable, or that lets nobody read it, has a
   * command. One that is dead, or a thread of the kernel (below 2), has none for good. One that is ending has given its memory back before it is dead, and
   * takes longer the more it had: nobody's leftover. The owner is asked of `status`: the folder is root's meanwhile.
   */
  const isStarting = (pid) => {
    const status = of(pid, "status")
    const [, state, parent, user] = /^State:\t(\w)[^]*^PPid:\t(\d+)[^]*^Uid:\t(\d+)/m.exec(status ?? "") ?? []
    if (user !== String(process.getuid()) || state === "Z" || state === "X" || parent === "2" || pid === "2") return false
    const stat = of(pid, "stat") ?? ""
    if (Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[6]) & ENDING) return false
    return of(pid, "cmdline") === "" || Boolean(of(pid, "environ"))
  }
  const uptime = Number(of(".", "uptime")?.split(" ")[0])
  const found = []
  const starting = []
  for (const pid of readdirSync(proc).filter((name) => /^\d+$/.test(name))) {
    const environment = of(pid, "environ")
    if (!environment && isStarting(pid)) starting.push(Number(pid))
    const file = environment?.split("\0").find((entry) => entry.startsWith(`${MARK}=${mark}`))?.slice(MARK.length + mark.length + 2)
    if (file === undefined) continue
    const [stat, command] = [of(pid, "stat") ?? "", (of(pid, "cmdline") ?? "").split("\0").join(" ").trim()]
    if (command === "") {
      if (isStarting(pid)) starting.push(Number(pid)) // between the two looks
    } else found.push({ pid: Number(pid), age: Math.round(uptime - Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19]) / TICKS), command, ...(file === "" ? {} : { file }) })
  }
  return { found, starting }
}

/** The live processes with this mark: `[{ pid, age, command, file }]`; `file` is the test file, where the mark says it. A process that sets the mark for its children has none itself. */
export const marked = (mark) => (process.platform === "linux" ? look(mark, "/proc").found : [])

/** Looks until one is found or none is starting, for `LEFT_GRACE_MS`: `found`, and `unknown`, the numbers of those that were starting to the end of that time. */
async function settled(mark, proc) {
  if (process.platform !== "linux") return { found: [], unknown: [] }
  for (const until = Date.now() + LEFT_GRACE_MS; ; await setTimeout(20)) {
    const { found, starting } = look(mark, proc)
    if (found.length > 0 || starting.length === 0) return { found, unknown: [] }
    if (Date.now() >= until) return { found, unknown: starting }
  }
}

/**
 * After the end of a run: waits until its processes have ended too, `graceMs` at most, ends those that are left, and gives them. One of which nobody could say
 * whose it is comes with them, as `{ pid, unknown: true }`: it is not ended, and the run is not green for it. `proc` is for the tests.
 * @returns {Promise<{ pid: number, age?: number, command?: string, file?: string, unknown?: boolean }[]>}
 */
export async function endMarked(mark, graceMs = LEFT_GRACE_MS, proc = "/proc") {
  const until = Date.now() + graceMs
  let now = await settled(mark, proc)
  while (now.found.length > 0 && Date.now() < until) {
    await setTimeout(100)
    now = await settled(mark, proc)
  }
  const left = now.found
  // Again until none is there: one may have started another meanwhile.
  for (let tries = 0; now.found.length > 0 && tries < 50; now = await settled(mark, proc), tries++) {
    for (const { pid } of now.found) {
      try {
        process.kill(pid, "SIGKILL")
      } catch {
        // it has just ended
      }
    }
    await setTimeout(20)
  }
  return [...left, ...now.unknown.map((pid) => ({ pid, unknown: true }))]
}

const MANY = 10
/** For a run that knows its processes by the mark. The tracer sees each. */
export const LIMIT_OF_MARKS = `    There can be more: a process that was started with an environment made by hand (\`env: { … }\` without \`...process.env\`) carries no mark and is not found.`
const listOf = (all, line) => [...all.slice(0, MANY).map(line), ...(all.length > MANY ? [`    and ${all.length - MANY} more`] : [])]
const count = (all) => `${all.length} process${all.length === 1 ? "" : "es"}`
export function describeLeft(all) {
  const left = all.filter(({ unknown }) => !unknown)
  const unknown = all.filter((one) => one.unknown)
  return [
    ...(left.length === 0 ? [] : [`LEFT ALIVE ${count(left)}, ended now. A test ends what it starts, also when it fails:`]),
    ...listOf(left, ({ pid, age, command, file }) => `    ${file === undefined ? "" : `${file}: `}pid ${pid}, ${age} s old: ${command.length > 300 ? `${command.slice(0, 300)}…` : command}`),
    ...(unknown.length === 0 ? [] : [`NOT KNOWN whether something was left alive: ${count(unknown)} of this user stood in the middle of a start for ${LEFT_GRACE_MS / 1000} s, and nobody can say whose. Not ended:`]),
    ...listOf(unknown, ({ pid }) => `    pid ${pid}`),
  ].join("\n")
}
