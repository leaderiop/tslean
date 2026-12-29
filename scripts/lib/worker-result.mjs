/**
 * The one judgement of a child process that measures something: a census worker, the CLI, `tsc` (T-P6-446).
 *
 * A child is judged by its exit code and its result, never by a line on its stderr. The TypeScript 7 server shares that stderr and
 * writes `context canceled` when it is stopped at an unlucky moment after good work: 1 of 200 census workers.
 *
 * A child that a signal, the memory or the time limit ended says nothing about the program it measured, and neither does one that
 * ended with 0 and no whole result. Both throw `WorkerStopped`, so that the caller writes no file.
 */
import { subscribe } from "node:diagnostics_channel"
import { constants } from "node:os"

export class WorkerStopped extends Error {
  constructor(message) {
    super(message)
    this.name = "WorkerStopped"
  }
}

/** What ended a `spawnSync` child from outside, in words, or `undefined` when it ended by itself. */
function stopOf(child, limitMs) {
  if (child.error?.code === "ETIMEDOUT") return `ended by the time limit${limitMs === undefined ? "" : ` of ${limitMs / 1000} s`}`
  if (child.error?.code === "ENOBUFS") return "ended because its output passed the limit of the buffer"
  if (child.error !== undefined && child.error !== null) return `not run: ${child.error.message}`
  // A shell gives a signal as 128 + its number, and so does a census worker whose server was killed (`endWithServer`).
  const signal = child.signal ?? Object.entries(constants.signals).find(([, number]) => child.status === 128 + number)?.[0]
  if (signal === undefined) return undefined
  return `ended by ${signal}${signal === "SIGKILL" ? " (the kernel sends it when memory runs out)" : signal === "SIGABRT" ? " (node sends it when its heap is full)" : ""}`
}

/** The exit code of a census worker whose server ended too early with an exit code of its own (`endWithServer`). */
const SERVER_ENDED = 75

/** The exit code, the signal and the whole stderr: what a log says of a child that gave no result. */
function logOf(child) {
  const stderr = String(child.stderr ?? "").trimEnd()
  return `exit code ${child.status ?? "none"}, signal ${child.signal ?? "none"}, stderr${stderr === "" ? " empty" : `:\n${stderr.replace(/^/gm, "    ")}`}`
}

/** Returns when the child ended by itself, with any exit code. `name` says what it measured. */
export function requireEnded(child, name, limitMs) {
  const stop = stopOf(child, limitMs)
  if (stop !== undefined) throw new WorkerStopped(`${name}: ${stop}; ${logOf(child)}`)
}

/** `requireEnded` for a command of `ts-lean`, which ends with `noResult` when the TypeScript server was ended under it (T-P6-625): that
 * says nothing of the program either.
 * @param {import("node:child_process").SpawnSyncReturns<string>} child @param {string} name @param {number} noResult @param {number} [limitMs] */
export function requireResult(child, name, noResult, limitMs) {
  requireEnded(child, name, limitMs)
  if (child.status === noResult) throw new WorkerStopped(`${name}: its TypeScript server ended before the work was done; ${logOf(child)}`)
}

/** The result of a census worker (`scripts/tsl-census.mjs --worker`) for the module `relFile`, or the log of a failed extraction: the
 * worker ended by itself with another exit code than 0. */
export function workerResult(child, relFile, limitMs) {
  requireEnded(child, relFile, limitMs)
  if (child.status === SERVER_ENDED) throw new WorkerStopped(`${relFile}: its TypeScript server ended before the work was done; ${logOf(child)}`)
  if (child.status !== 0) return { result: null, log: logOf(child) }
  let result
  try {
    result = JSON.parse(child.stdout)
  } catch {}
  if (result?.relFile !== relFile || result.hasModule !== true || !Array.isArray(result.outcomes)) throw new WorkerStopped(`${relFile}: exit code 0 without a whole result; ${logOf(child)}`)
  return { result, log: null }
}

/** Watches the children that this process starts from now on, for a census worker: its extraction runs in one, the TypeScript server.
 * The function it returns waits until they have ended and then ends this process as they ended, 128 + the number, if a signal from outside
 * ended one: a killed server makes any extraction fail, and what is left of the answers is no statement about the module.
 *
 * The front end itself closes the server with a signal, which `killed` tells. It is also set when the server was dead by then and nobody had
 * read its end. On SIGTERM, SIGINT and SIGABRT the server ends with an exit code and no signal (TypeScript 7.0.2, written in Go). The front end
 * asks the server once more before it closes it, and throws `CheckerEndedError` when that is not answered: so the function is handed what the
 * extraction threw, and that error alone ends the worker too, with `SERVER_ENDED` when no signal is known. */
export function watchServers() {
  const ends = []
  subscribe("child_process", ({ process: child }) => {
    ends.push(new Promise((resolve) => child.once("exit", (_code, signal) => resolve({ signal, ours: child.killed })).once("error", () => resolve({ signal: null, ours: false }))))
  })
  return async function endWithServer(thrown) {
    // The server does not keep this process alive, and the wait for it has to.
    const alive = setInterval(() => {}, 1000)
    const early = thrown?.name === "CheckerEndedError"
    const signal = (await Promise.all(ends)).find((end) => end.signal !== null && (early || !end.ours))?.signal
    clearInterval(alive)
    if (signal === undefined) {
      if (early) process.exit(SERVER_ENDED)
      return
    }
    console.error(`the TypeScript server was ended by ${signal}`)
    process.exit(128 + constants.signals[signal])
  }
}
