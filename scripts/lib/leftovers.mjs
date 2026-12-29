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

/** The list of the tracer: `{ left: [{ pid, age, command }], settledMs }`. */
export function readLeft(file) {
  const lines = readFileSync(file, "utf8").trimEnd().split("\n")
  const settled = /^settled (\d+)$/.exec(lines.pop() ?? "")
  if (settled === null) throw new Error(`${file} has no end: the tracer was ended`)
  return { left: lines.map((line) => /^(\d+) (-?\d+) (.*)$/.exec(line)).filter(Boolean).map(([, pid, age, command]) => ({ pid: Number(pid), age: Number(age), command })), settledMs: Number(settled[1]) }
}

export const MARK = "TSL_RUN_MARK"
export const newMark = () => `${process.pid}-${randomBytes(8).toString("hex")}`

const of = (pid, name) => {
  try {
    return readFileSync(`/proc/${pid}/${name}`, "utf8")
  } catch {
    return "" // it has ended, or is somebody else's
  }
}
const TICKS = 100 // of a second, in /proc on every Linux that runs node

/** The live processes with this mark: `[{ pid, age, command, file }]`; `file` is the test file, where the mark says it. A process that sets the mark for its children has none itself. */
export function marked(mark) {
  if (process.platform !== "linux") return []
  const uptime = Number(of("..", "proc/uptime").split(" ")[0])
  return readdirSync("/proc")
    .filter((name) => /^\d+$/.test(name))
    .map((name) => ({ name, value: of(name, "environ").split("\0").find((entry) => entry.startsWith(`${MARK}=${mark}`))?.slice(MARK.length + mark.length + 2) }))
    .filter(({ value }) => value !== undefined)
    .map(({ name, value }) => {
      const stat = of(name, "stat")
      return { pid: Number(name), age: Math.round(uptime - Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19]) / TICKS), command: of(name, "cmdline").split("\0").join(" ").trim(), ...(value === "" ? {} : { file: value }) }
    })
    .filter(({ command }) => command !== "")
}

/** After the end of a run: waits until its processes have ended too, `graceMs` at most, ends those that are left, and gives them. */
export async function endMarked(mark, graceMs = LEFT_GRACE_MS) {
  const until = Date.now() + graceMs
  let left = marked(mark)
  while (left.length > 0 && Date.now() < until) {
    await setTimeout(100)
    left = marked(mark)
  }
  // Again until none is there: one may have started another meanwhile.
  for (let found = left, tries = 0; found.length > 0 && tries < 50; found = marked(mark), tries++) {
    for (const { pid } of found) {
      try {
        process.kill(pid, "SIGKILL")
      } catch {
        // it has just ended
      }
    }
    await setTimeout(20)
  }
  return left
}

/** The exit code of a vitest run that ended before the look for what is left did (scripts/lib/leftovers-global.mjs). A number of its own: `run-check` gives 0 to 6 and
 * those above 128 a meaning (3 says that a partial run passed), and Node those to 13. */
export const NOT_LOOKED = 20

const MANY = 10
/** For a run that knows its processes by the mark. The tracer sees each. */
export const LIMIT_OF_MARKS = `    There can be more: a process that was started with an environment made by hand (\`env: { … }\` without \`...process.env\`) carries no mark and is not found.`
export const describeLeft = (left) =>
  [
    `LEFT ALIVE ${left.length} process${left.length === 1 ? "" : "es"}, ended now. A test ends what it starts, also when it fails:`,
    ...left.slice(0, MANY).map(({ pid, age, command, file }) => `    ${file === undefined ? "" : `${file}: `}pid ${pid}, ${age} s old: ${command.length > 300 ? `${command.slice(0, 300)}…` : command}`),
    ...(left.length > MANY ? [`    and ${left.length - MANY} more`] : []),
  ].join("\n")
