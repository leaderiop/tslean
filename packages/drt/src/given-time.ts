import * as nodeFs from "node:fs"

/* T-P6-408 — what a case is given, on both sides.
 *
 * The limit of a case is time its process is GIVEN, never time on the clock on the wall: a busy machine must not turn an
 * answer into "no end". The TypeScript runner reads it from its worker (`tsrunner.ts`, T-P6-281). The Lean oracle is a
 * process of its own, and the system counts for it: `processTime`.
 *
 * `CaseBudget` is the limit of each case of one declaration: the full one, and a tenth of it once a few cases had no
 * answer. Which verdict such a case gets is decided afterwards (`runFunction`), in the order of the cases. */

/** The kernel's unit of `utime` and `stime` in `/proc/<pid>/stat` (USER_HZ is 100 on every Linux that Node runs on). */
const TICK_MS = 10

/** Time (ms) of a process since it started, over ALL its threads: `used` on a processor (threads that have ended
 * included), and `queued`, ready to run while the machine ran something else (threads that live). */
export interface ProcessTime {
  readonly used: number
  readonly queued: number
}

const { readFileSync, readdirSync } = nodeFs as unknown as { readFileSync(path: string, encoding: "utf8"): string; readdirSync(path: string): string[] }

/** The processor time (ms) of process `pid`; `null` when the system does not say (no `/proc`, or the process is gone). */
export function usedMs(pid: number | undefined): number | null {
  if (pid === undefined) return null
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8")
    // The name of the program (field 2) is in parentheses and may hold anything; field 3 follows the last one.
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ")
    const used = (Number(fields[11]) + Number(fields[12])) * TICK_MS
    return Number.isFinite(used) ? used : null
  } catch {
    return null
  }
}

/** The times of process `pid`; `null` as {@link usedMs}. */
export function processTime(pid: number | undefined): ProcessTime | null {
  const used = usedMs(pid)
  if (used === null) return null
  let queued = 0
  try {
    for (const thread of readdirSync(`/proc/${pid}/task`)) {
      try {
        queued += Number(readFileSync(`/proc/${pid}/task/${thread}/schedstat`, "utf8").split(" ")[1]) / 1e6
      } catch {
        // The thread ended meanwhile, or the kernel keeps no such account: it counts as not queued.
      }
    }
  } catch {
    // The process ended meanwhile: its exit is on its way.
  }
  return { used, queued: Number.isFinite(queued) ? queued : 0 }
}

/** So many cases of one declaration must have the same confirmed verdict of no answer before another is cut short. */
export const CONFIRMED_ENDLESS = 3
/** The full limit of a case over the short one. */
export const SHORT_FRACTION = 10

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

  /** The limit of the next case. */
  readonly next = (): number => (this.cut && this.unanswered >= CONFIRMED_ENDLESS ? shortLimit(this.timeoutMs) : this.timeoutMs)

  /** The last case had no answer within its limit. */
  readonly missed = (): void => {
    this.unanswered += 1
  }
}
