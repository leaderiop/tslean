// A ReplayTarget driven by a table (T-RUN-02, D-06): "function f called with
// these arguments gives this run". It executes nothing, records every request
// it receives, and fails loudly on a request nobody scripted (a test that
// replays an input it did not expect is wrong, not unconfirmed).

import type { LeanReplay, ReplayFault, ReplayRequest, ReplayRun, ReplayTarget, TsReplay } from "../../src/replay-target.ts"

/** A canonical text of an argument vector: distinguishes bigint, NaN, the
 * infinities, -0 and undefined, which JSON would conflate or drop. */
export function argsKey(args: readonly unknown[]): string {
  return JSON.stringify(args, (_key, value: unknown) => {
    if (typeof value === "bigint") return `bigint:${value}`
    if (typeof value === "number" && (!Number.isFinite(value) || Object.is(value, -0))) return `number:${Object.is(value, -0) ? "-0" : String(value)}`
    if (value === undefined) return "undefined:"
    return value
  })
}

export interface ScriptedRow {
  readonly fn: string
  readonly args: readonly unknown[]
  readonly ts: TsReplay
  readonly lean?: LeanReplay
  readonly request?: string | null
  /** The runner faults of this attempt (default none). */
  readonly faults?: readonly ReplayFault[]
}

export interface ScriptedTarget extends ReplayTarget {
  /** Every request, in arrival order. */
  readonly requests: ReplayRequest[]
}

/** The first row whose function and arguments equal the request's answers; a
 * row can be a function of the request to answer the same input differently
 * on later calls. */
export function scriptedTarget(rows: ReadonlyArray<ScriptedRow | ((request: ReplayRequest, nth: number) => ScriptedRow | undefined)>): ScriptedTarget {
  const requests: ReplayRequest[] = []
  return {
    requests,
    async replay(request: ReplayRequest): Promise<ReplayRun> {
      const nth = requests.length
      requests.push(request)
      for (const row of rows) {
        const hit = typeof row === "function" ? row(request, nth) : row
        if (hit !== undefined && hit.fn === request.fn.name && argsKey(hit.args) === argsKey(request.args)) {
          return { ts: hit.ts, lean: hit.lean ?? { k: "skipped", reason: "scripted target" }, request: hit.request ?? null, faults: hit.faults ?? [] }
        }
      }
      throw new Error(`scripted target: no run scripted for ${request.fn.name}(${argsKey(request.args).slice(1, -1)}) (request #${nth})`)
    },
  }
}
