import { spawnSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import { fileURLToPath } from "node:url"
import { endFamily, MARK } from "./command-family.mjs"

/**
 * How a test starts a command and waits for it (T-P6-483). The call blocks the process of the test, so the limit of the row, a timer of that
 * process, is looked at only after the command has returned: a command that hangs would hold the run for good. Here each command has a limit.
 *
 * What ends in any other way than by itself throws: past the limit, killed, more output than fits, not started at all. So no row that expects
 * exit code 1 is green because the command was killed. When it throws, everything that the command started is ended too: the CLI starts Lean, the
 * oracle and workers, and they outlive a parent that is killed.
 *
 * A limit on the clock also stops a command that is only slow because the machine is busy. `processorMs` is the limit for a row where that happens: time
 * that the processor was given to the command, with standing still for `stillMs` as the second one (T-P6-869, command-watch.mjs).
 */
export const LIMIT_MS = 100_000

/** The limit of a row that only waits for commands with `processorMs`. Each of them has its own, so this one is not what stops a command that hangs. */
export const ROW_OF_COMMANDS_MS = 3_600_000

export class CommandFailure extends Error {
  name = "CommandFailure"
}

const written = (command, args) => [command, ...args].join(" ").slice(0, 400)
const said = ({ stdout, stderr }) => [["stdout", stdout], ["stderr", stderr]].filter(([, text]) => text).map(([name, text]) => `\n--- the end of its ${name}\n${text.slice(-2000)}`).join("")

const WATCH = fileURLToPath(new URL("./command-watch.mjs", import.meta.url))

/** Runs `command` and answers `{ code, stdout, stderr }`. It throws a `CommandFailure` when the command did not end by itself. */
export function runCommand(command, args = [], { cwd, env = process.env, input, limitMs, processorMs, stillMs = LIMIT_MS, maxBuffer = 256 * 1024 * 1024 } = {}) {
  const isWatched = processorMs !== undefined
  if (isWatched && limitMs !== undefined) throw new RangeError("runCommand: limitMs and processorMs are two limits, and a command has one of them")
  const limits = isWatched ? [processorMs, stillMs] : [limitMs ?? LIMIT_MS]
  for (const limit of limits) if (!(limit > 0 && limit < Infinity)) throw new RangeError(`runCommand: the limit is ${limit} ms, and a command always has one`)
  const mark = randomUUID()
  const options = { cwd, input, maxBuffer, encoding: "utf8", env: { ...env, [MARK]: [env[MARK], mark].filter(Boolean).join(" ") } }
  const run = isWatched
    ? spawnSync(process.execPath, ["--no-warnings", WATCH, JSON.stringify({ mark, processorMs, stillMs }), command, ...args], { ...options, stdio: ["pipe", "pipe", "pipe", "pipe"] })
    : spawnSync(command, args, { ...options, timeout: limits[0], killSignal: "SIGKILL" })
  // An error of Node comes first: output that was cut is no answer, even when the watching process had written how the command ended.
  const end = isWatched && run.error === undefined && run.output?.[3] ? JSON.parse(run.output[3]) : undefined
  if (end?.code !== undefined) return { code: end.code, stdout: run.stdout, stderr: run.stderr }
  if (!isWatched && run.error === undefined && run.signal === null) return { code: run.status, stdout: run.stdout, stderr: run.stderr }
  const others = end === undefined ? endFamily(mark) : (end.others ?? 0)
  const why = end !== undefined ? end.why
    : run.error?.code === "ETIMEDOUT" ? `did not end within ${limits[0] / 1000} s and was killed`
    : run.error?.code === "ENOBUFS" ? `wrote more than ${maxBuffer} bytes and was killed`
    : run.error !== undefined ? `was not started: ${run.error.message}`
    : run.signal !== null ? `was ended by ${run.signal}`
    : `has no answer: what watched it ended with exit code ${run.status}`
  throw new CommandFailure(`${written(command, args)}\n${why}${others > 0 ? `, and so were ${others} process(es) that it had started` : ""}${said(run)}`)
}

/** The stdout of a command that has to end with exit code 0; any other end throws a `CommandFailure`. */
export function outputOf(command, args = [], options = {}) {
  const run = runCommand(command, args, options)
  if (run.code !== 0) throw new CommandFailure(`${written(command, args)}\nended with exit code ${run.code}${said(run)}`)
  return run.stdout
}
