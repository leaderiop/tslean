import { spawnSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import { existsSync, readdirSync, readFileSync } from "node:fs"

/**
 * How a test starts a command and waits for it (T-P6-483). The call blocks the process of the test, so the limit of the row, a timer of that
 * process, is looked at only after the command has returned: a command that hangs would hold the run for good. Here each command has a limit.
 *
 * What ends in any other way than by itself throws: past the limit, killed, more output than fits, not started at all. So no row that expects
 * exit code 1 is green because the command was killed. When it throws, everything that the command started is ended too: the CLI starts Lean, the
 * oracle and workers, and they outlive a parent that is killed.
 */
export const LIMIT_MS = 100_000

/** The programs that a command starts inherit this variable, also those in a session of their own. A command inside a command adds its own word. */
const MARK = "TSL_TEST_COMMAND"

export class CommandFailure extends Error {
  name = "CommandFailure"
}

/** The processes with `mark`, and all that descend from them. */
function family(mark) {
  const parents = new Map()
  const found = new Set()
  for (const pid of readdirSync("/proc").filter((name) => /^\d+$/.test(name)).map(Number)) {
    try {
      // `<pid> (<name>) <state> <parent> ...`, and a name may hold anything.
      parents.set(pid, Number(readFileSync(`/proc/${pid}/stat`, "utf8").replace(/^.*\)\s+/s, "").split(" ")[1]))
      if (readFileSync(`/proc/${pid}/environ`, "utf8").split("\0").some((entry) => entry.startsWith(`${MARK}=`) && entry.includes(mark))) found.add(pid)
    } catch {} // It ended meanwhile, or it is another user's.
  }
  for (let size = -1; size !== found.size; ) {
    size = found.size
    for (const [pid, parent] of parents) if (found.has(parent)) found.add(pid)
  }
  return [...found]
}

const signal = (pids, name) => {
  for (const pid of pids) try { process.kill(pid, name) } catch {} // It ended meanwhile.
}

/** Ends them all, and answers how many. Each is stopped before the next look, so that none starts another one meanwhile. */
function endFamily(mark) {
  if (!existsSync("/proc/self/environ")) return 0
  const stopped = new Set()
  for (;;) {
    const fresh = family(mark).filter((pid) => !stopped.has(pid))
    if (fresh.length === 0) break
    signal(fresh, "SIGSTOP")
    for (const pid of fresh) stopped.add(pid)
  }
  signal(stopped, "SIGKILL")
  const pause = new Int32Array(new SharedArrayBuffer(4))
  for (let i = 0; i < 500 && family(mark).length > 0; i++) Atomics.wait(pause, 0, 0, 10)
  return stopped.size
}

const written = (command, args) => [command, ...args].join(" ").slice(0, 400)
const said = ({ stdout, stderr }) => [["stdout", stdout], ["stderr", stderr]].filter(([, text]) => text).map(([name, text]) => `\n--- the end of its ${name}\n${text.slice(-2000)}`).join("")

/** Runs `command` and answers `{ code, stdout, stderr }`. It throws a `CommandFailure` when the command did not end by itself. */
export function runCommand(command, args = [], { cwd, env = process.env, input, limitMs = LIMIT_MS, maxBuffer = 256 * 1024 * 1024 } = {}) {
  if (!(limitMs > 0 && limitMs < Infinity)) throw new RangeError(`runCommand: the limit is ${limitMs} ms, and a command always has one`)
  const mark = randomUUID()
  const run = spawnSync(command, args, {
    cwd, input, maxBuffer, encoding: "utf8", timeout: limitMs, killSignal: "SIGKILL",
    env: { ...env, [MARK]: [env[MARK], mark].filter(Boolean).join(" ") },
  })
  if (run.error === undefined && run.signal === null) return { code: run.status, stdout: run.stdout, stderr: run.stderr }
  const others = endFamily(mark)
  const why = run.error?.code === "ETIMEDOUT" ? `did not end within ${limitMs / 1000} s and was killed`
    : run.error?.code === "ENOBUFS" ? `wrote more than ${maxBuffer} bytes and was killed`
    : run.error !== undefined ? `was not started: ${run.error.message}`
    : `was ended by ${run.signal}`
  throw new CommandFailure(`${written(command, args)}\n${why}${others > 0 ? `, and so were ${others} process(es) that it had started` : ""}${said(run)}`)
}

/** The stdout of a command that has to end with exit code 0; any other end throws a `CommandFailure`. */
export function outputOf(command, args = [], options = {}) {
  const run = runCommand(command, args, options)
  if (run.code !== 0) throw new CommandFailure(`${written(command, args)}\nended with exit code ${run.code}${said(run)}`)
  return run.stdout
}
