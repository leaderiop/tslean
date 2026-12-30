import { readFileSync, readdirSync } from "node:fs"
import { startCheckersWith } from "../../src/tsapi.ts"
import type { CheckerProcess } from "../../src/tsapi.ts"

export type Signal = "SIGTERM" | "SIGINT" | "SIGHUP" | "SIGKILL"

/** T-P6-578: what the client of the TypeScript package keeps private. `child` is the process it started itself. */
interface Channel {
  readonly child: { readonly pid?: number; kill(signal?: Signal): boolean; once(event: "exit", heard: (code: number | null, signal: Signal | null) => void): unknown }
  writeTuple(type: number, method: { toString(): string }, payload: unknown): void
}
export const channelOf = (process: CheckerProcess): Channel => (process.client as unknown as { readonly channel: Channel }).channel

const REQUEST = 1
/** Blocks this thread, so a child that ended meanwhile is not reaped: its number is still its own. */
export const nap = (ms: number): void => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

/** The fields of `/proc/<pid>/status` that are asked here; `undefined` where there is no such file: the process is gone, or this is no Linux. */
function statusOf(path: string): { readonly state: string; readonly pending: boolean } | undefined {
  try {
    const text = readFileSync(`${path}/status`, "utf8")
    return { state: /^State:\s+(\S)/m.exec(text)![1]!, pending: /^(?:SigPnd|ShdPnd):\s+0*[1-9a-f]/m.test(text) }
  } catch {
    return undefined
  }
}
const onLinux = statusOf("/proc/self") !== undefined
const LONGEST_WAIT = 60_000
/** Waits until `there` holds, with this thread blocked. A machine that is busy gets the time it needs; what never comes is an error. */
function until(what: string, there: () => boolean): void {
  for (const end = Date.now() + LONGEST_WAIT; !there(); nap(2)) if (Date.now() > end) throw new Error(`the TypeScript process has not ${what} within ${LONGEST_WAIT} ms`)
}
const ended = (pid: number): boolean => (statusOf(`/proc/${pid}`)?.state ?? "Z") === "Z"
/** No signal waits for the process, and none of its threads has work: what it does about a signal is done. */
const settled = (pid: number): boolean => {
  if (ended(pid)) return true
  try {
    return readdirSync(`/proc/${pid}/task`).every((thread) => {
      const status = statusOf(`/proc/${pid}/task/${thread}`)
      return status === undefined || (status.state === "S" && !status.pending)
    })
  } catch {
    return true
  }
}

/** Sends `signal` to the child of `process` and waits until it has arrived. SIGHUP and SIGKILL end the process at once. After SIGTERM and
 * SIGINT it answers one question more, so its end is waited for with `waitForEnd` ahead of the question after that one. */
export function sendSignal(process: CheckerProcess, signal: Signal): void {
  const { child } = channelOf(process)
  child.kill(signal)
  if (!onLinux) return nap(50)
  if (signal === "SIGHUP" || signal === "SIGKILL") return waitForEnd(process)
  // Asked twice: work that passes from one thread to another can be missed once.
  until(`taken ${signal}`, () => settled(child.pid!) && (nap(2), settled(child.pid!)))
}
/** Waits until the child of `process` has ended. This thread does not reap it meanwhile, so its number stays its own. */
export function waitForEnd(process: CheckerProcess): void {
  if (!onLinux) return nap(50)
  until("ended", () => ended(channelOf(process).child.pid!))
}
/** Ends `process` with `signal`, called ahead of each question with the question's number `count`: the signal goes out ahead of number `at`. */
export function endAhead(process: CheckerProcess, signal: Signal, at: number, count: number): void {
  if (count === at) sendSignal(process, signal)
  if (count === at + 1) waitForEnd(process)
}

/** The names of the questions that `process` is asked from here on. `before` is called ahead of each. */
export function questionsOf(process: CheckerProcess, before: (count: number) => void = () => {}): string[] {
  const channel = channelOf(process)
  const write = channel.writeTuple.bind(channel)
  const asked: string[] = []
  channel.writeTuple = (type, method, payload) => {
    if (type === REQUEST) {
      asked.push(method.toString())
      before(asked.length)
    }
    write(type, method, payload)
  }
  return asked
}

/** `use`, with the checker process number `which` that it starts ended by `signal` ahead of its question number `at`. The signal goes to the
 * child that was started here, through its handle. Without `at` nothing is ended. Gives the questions that each process was asked. */
export async function withCheckerEnded(use: () => unknown, signal?: Signal, at?: number, which = 0): Promise<string[][]> {
  const asked: string[][] = []
  startCheckersWith((_cwd, start) => {
    const process = start()
    const number = asked.length
    asked.push(
      questionsOf(process, (count) => {
        if (signal !== undefined && at !== undefined && number === which) endAhead(process, signal, at, count)
      }),
    )
    return process
  })
  try {
    await use()
  } finally {
    startCheckersWith(undefined)
  }
  return asked
}

/** The number of the last question whose answer a run uses: what comes after it only ends the process. */
export const lastThatMatters = (asked: readonly string[]): number => asked.findLastIndex((method) => method !== "echo" && method !== "release") + 1
