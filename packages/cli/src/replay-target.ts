// The production ReplayTarget (T-RUN-02, D-06 Decision 5): drt's one runner
// (`openTsRunner`) mapped onto smt's replay port. smt owns the port and imports
// no execution code; this is the one type-checked mapping between the two.
//
// One runner per module path, opened on first use and reused by every attempt
// (per-call isolation: the worker is recycled after each call, so module state
// never carries over between attempts); `close()` closes them all. `analyze`
// opens one target per run (the module loop and the bench) and closes it in
// `finally`.

import { resolve } from "node:path"
import { openTsRunner, type Erased, type TsOutcome, type TsRunner } from "@ts-lean/drt"
import type { LeanReplay, ReplayRequest, ReplayRun, ReplayTarget, TsReplay } from "@ts-lean/smt"

/** The Lean side until T-RUN-03 lands the oracle replay. */
export const LEAN_NOT_YET: LeanReplay = { k: "skipped", reason: "lean replay lands in T-RUN-03" }

const ERASED_WHAT: Readonly<Record<Erased["what"], (fact: Erased) => string>> = {
  instance: (fact) => `an instance of ${fact.detail ?? "a class"}`,
  accessor: () => "an accessor property",
  "symbol-keys": () => "symbol keys",
  hole: () => "an array hole",
}

/** The reason a value carrying erased facts is outside the model: replay
 * judges the structured clone, and these facts are what the clone dropped. */
export function erasedReason(erased: readonly Erased[]): string {
  const first = erased[0]!
  const more = erased.length > 1 ? ` (and ${erased.length - 1} more)` : ""
  return `the structured clone erases ${ERASED_WHAT[first.what](first)} at ${first.path}${more}`
}

/** What the real TypeScript did, as the replay rules read it (spec 010 §7).
 * Total: a new `TsOutcome` variant fails to compile here. */
export function tsReplayOf(outcome: TsOutcome): TsReplay {
  switch (outcome.k) {
    case "returned":
      // Erased facts (on the result, or on an argument the call left behind)
      // are outside the model: the clone is not what the program produced.
      return outcome.erased.length > 0 ? { k: "outside", reason: erasedReason(outcome.erased) } : { k: "returned", value: outcome.value }
    case "threw":
      return { k: "threw", message: outcome.thrown.k === "error" ? outcome.thrown.error.message : String(outcome.thrown.value) }
    case "stack":
      return { k: "outside", reason: "call-stack RangeError: bounded recursion is a realm assumption" }
    case "timeout":
      return { k: "failed", reason: `timed out after ${outcome.ms} ms` }
    case "runner":
      return { k: "failed", reason: outcome.message }
    default: {
      const unreachable: never = outcome
      return unreachable
    }
  }
}

export function openReplayTarget(options: { readonly timeoutMs: number }): ReplayTarget & { close(): void } {
  const runners = new Map<string, TsRunner>()
  let closed = false
  const runnerOf = (modulePath: string): TsRunner => {
    let runner = runners.get(modulePath)
    if (runner === undefined) {
      runner = openTsRunner(modulePath, { timeoutMs: options.timeoutMs, isolation: "per-call" })
      runners.set(modulePath, runner)
    }
    return runner
  }
  return {
    async replay(request: ReplayRequest): Promise<ReplayRun> {
      // A replay after close() starts no worker (the port never rejects).
      if (closed) return { ts: { k: "failed", reason: "the replay target was closed" }, lean: LEAN_NOT_YET, request: null }
      const [outcome] = await runnerOf(resolve(request.modulePath)).run([{ exportName: request.fn.name, kind: "function", async: false, args: [...request.args] }])
      return { ts: tsReplayOf(outcome!), lean: LEAN_NOT_YET, request: null }
    },
    close(): void {
      closed = true
      for (const runner of runners.values()) runner.close()
      runners.clear()
    },
  }
}
