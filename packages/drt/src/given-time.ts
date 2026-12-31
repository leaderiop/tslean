import * as nodeFs from "node:fs"

/* T-P6-408 — what a case is given, on both sides.
 *
 * The limit of a case is time its process is GIVEN, never time on the clock on the wall: a busy machine must not turn an
 * answer into "no end". The TypeScript runner reads it from its worker (`tsrunner.ts`, T-P6-281). The Lean oracle is a
 * process of its own, and the system counts for it: `processTime`.
 *
 * `CaseBudget` is the limit of each case of one declaration: the full one, and a tenth of it once a few cases had no
 * answer. Which verdict such a case gets is decided afterwards (`runFunction`), in the order of the cases. A case with the
 * short limit has no second try. So on both sides an answer is judged by the time it took, not by whether this process saw it
 * in time: `OracleProcess.answer`, and `given` in the reply of the TypeScript worker. */

/** The kernel's unit of `utime` and `stime` in `/proc/<pid>/stat` (USER_HZ is 100 on every Linux that Node runs on). */
const TICK_MS = 10

/** Time (ms) that a process and all its descendants were given since they started, over ALL their threads: `used` on a
 * processor (with that of threads and of awaited children that have ended), and `queued`, ready to run while the machine
 * ran something else (threads that live). */
export interface ProcessTime {
  readonly used: number
  readonly queued: number
}

const { readFileSync, readdirSync } = nodeFs as unknown as { readFileSync(path: string, encoding: "utf8"): string; readdirSync(path: string): string[] }

/** The text of a file of `/proc`, or `null`: the process or thread ended meanwhile, or the kernel keeps no such account. */
const readProc = (path: string): string | null => {
  try {
    return readFileSync(path, "utf8")
  } catch {
    return null
  }
}

/** The times of process `pid`; `null` when the system does not say (no `/proc`, or the process is gone). The program that
 * was started may be a script that leaves the work to another one, so its descendants count with it. A parent is read
 * before its children: one that ends in between is missing from this reading and in its parent's account at the next, never
 * counted twice. `proc` is where the system keeps its accounts. */
export function processTime(pid: number | undefined, proc = "/proc"): ProcessTime | null {
  const stat = pid === undefined ? null : readProc(`${proc}/${pid}/stat`)
  if (stat === null) return null
  // The name of the program (field 2) is in parentheses and may hold anything; field 3 follows the last one. Fields 14 to
  // 17 are the user and system time of the process and of its awaited children.
  let used = stat.slice(stat.lastIndexOf(")") + 2).split(" ").slice(11, 15).reduce((sum, ticks) => sum + Number(ticks), 0) * TICK_MS
  let queued = 0
  let threads: string[] = []
  try {
    threads = readdirSync(`${proc}/${pid}/task`)
  } catch {
    // The process ended meanwhile: its exit is on its way.
  }
  for (const thread of threads) {
    queued += Number(readProc(`${proc}/${pid}/task/${thread}/schedstat`)?.split(" ")[1] ?? 0) / 1e6
    for (const child of readProc(`${proc}/${pid}/task/${thread}/children`)?.split(" ") ?? []) {
      const time = child.trim() === "" ? null : processTime(Number(child), proc)
      used += time?.used ?? 0
      queued += time?.queued ?? 0
    }
  }
  return { used, queued }
}

/** What is known of a case when it is judged. */
export interface CaseTime {
  /** The account of its side (ms) when the case began, and now; `null`: the system does not say. */
  readonly before: number | null
  readonly now: number | null
  readonly limit: number
  /** Whether its answer has been read, its side has ended without one, or neither. `nothing` is asked only when the limit has passed on the wall. */
  readonly seen: "answer" | "end" | "nothing"
  /** This process has stopped the side, for its limit. */
  readonly stopped: boolean
}

/** The one rule for a case on either side (EL-COMP-009 §8.5). An answer that took the limit is none in time, however late this process
 * reads it. A side that ended and was not stopped by this process has crashed, whatever time was read: a crash is a finding, and it
 * has its second try. `wait`: the case has time left. */
export function judgeCase({ before, now, limit, seen, stopped }: CaseTime): "timeout" | "answer" | "crash" | "wait" {
  if (stopped) return "timeout"
  if (seen === "end") return "crash"
  if (before !== null && now !== null && now - before >= limit) return "timeout"
  if (seen === "answer") return "answer"
  // With no account from the beginning the clock on the wall is the limit. An account that is gone belongs to a process that has ended: its exit is on its way.
  return before === null ? "timeout" : "wait"
}

/** So many cases of one declaration must have the same confirmed verdict of no answer before another is cut short. */
export const CONFIRMED_ENDLESS = 3
/** The full limit of a case over the short one. */
export const SHORT_FRACTION = 10

/** A timed-out or crashed case is re-run once with this many times the budget. */
export const RETRY_FACTOR = 6

/** The default settle bound (ms) of the TypeScript runner. A timer armed with a delay below it is observed; one above it is not (see `TsRunner.faults`). */
export const DEFAULT_SETTLE_MS = 100

/** The short limit that belongs to the per-call limit `timeoutMs`. */
export const shortLimit = (timeoutMs: number): number => timeoutMs / SHORT_FRACTION

/** The limits of the cases of one declaration on ONE side, asked for in the order of the cases. */
export class CaseBudget {
  private unanswered = 0
  private readonly timeoutMs: number
  private readonly cut: boolean

  constructor(timeoutMs: number, cut: boolean) {
    this.timeoutMs = timeoutMs
    this.cut = cut
  }

  /** Whether the next case gets the short limit. Such a case has no second try, so what it was given must be known exactly. */
  readonly short = (): boolean => this.cut && this.unanswered >= CONFIRMED_ENDLESS

  /** The limit of the next case. */
  readonly next = (): number => (this.short() ? shortLimit(this.timeoutMs) : this.timeoutMs)

  /** The last case had no answer within its limit. */
  readonly missed = (): void => {
    this.unanswered += 1
  }
}
