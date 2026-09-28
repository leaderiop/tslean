// The solver driver: runs the planner's queries iteratively — with a real
// solver timeout, an honest `unknown` mapping, and counterexample
// localization by minimal unroll depth (ADR-EL-015, spec 010 §5–§6).
//
// Result contract (task T-PS-03):
// - { kind: "counterexample", model, depth } — a model witnessing the
//   violated ensures or a checked-op failure; `depth` is the minimal unroll
//   depth at which the counterexample still exists (localization).
// - { kind: "bounded", depth } — no witness exists within the bounded
//   fragment encoded at `depth` (the query is unsat).
// - { kind: "unknown", reason } — no trustworthy answer: unsupported forms
//   truncated the unrolling, the solver timed out, or the solver returned
//   `unknown`.
//
// The pitfall is load-bearing: `bounded` is NEVER reported when the
// unrolling hit the bound flag. A non-empty `unsupported` list forces
// bound-exceeded true, which contradicts the encoding's own
// `(assert (not bound-exceeded))` — every answer from such a script is
// vacuous, so the driver refuses to even trust a sat/unsat from it and
// reports `unknown` with the unsupported forms as the reason.

import type { TsirModule } from "@ts-lean/tsir"
import { runCheck, type CheckResult } from "./check.ts"
import { planQueries, type PlanQuery } from "./plan.ts"

export type QueryResult =
  | { readonly kind: "counterexample"; readonly model: string; readonly depth: number }
  | { readonly kind: "bounded"; readonly depth: number }
  | { readonly kind: "unknown"; readonly reason: string }

export type SolvedQuery = QueryResult & {
  /** The name of the query this result answers ("spec" / "no-fail"). */
  readonly name: string
}

export interface SolveOptions {
  /** Solver timeout in milliseconds (Z3's :timeout option); default 5000. */
  readonly timeoutMs?: number
  /** Localize sat counterexamples to the minimal unroll depth by re-running
   * the query at shallower depths; default true. */
  readonly localize?: boolean
}

interface CheckOutcome {
  readonly kind: "done" | "timeout"
  readonly result?: CheckResult
}

async function checkWithTimeout(script: string, timeoutMs: number): Promise<CheckOutcome> {
  // Real solver timeout: Z3's :timeout option is milliseconds. The wall
  // clock race is the belt over those braces: it also bounds solver
  // initialization hangs the in-script option cannot reach.
  const guarded = `(set-option :timeout ${timeoutMs})\n${script}`
  let timer: ReturnType<typeof setTimeout> | undefined
  const raced = await Promise.race([
    runCheck(guarded, timeoutMs).then((result) => ({ kind: "done", result }) as const),
    new Promise<{ kind: "timeout" }>((resolve) => {
      timer = setTimeout(() => resolve({ kind: "timeout" }), timeoutMs * 4)
    }),
  ])
  if (timer !== undefined) clearTimeout(timer)
  return raced
}

async function solveOne(
  tsir: TsirModule,
  fnName: string,
  query: PlanQuery,
  timeoutMs: number,
  localize: boolean,
): Promise<QueryResult> {
  if (query.unsupported.length > 0) {
    return {
      kind: "unknown",
      reason: `unsupported forms truncate the unrolling: ${query.unsupported.join("; ")}`,
    }
  }
  const outcome = await checkWithTimeout(query.script, timeoutMs)
  if (outcome.kind === "timeout") {
    return { kind: "unknown", reason: `timeout after ${timeoutMs}ms` }
  }
  const { status, model } = outcome.result!
  if (status === "unknown") {
    return { kind: "unknown", reason: `solver returned unknown (timeout ${timeoutMs}ms or undecided)` }
  }
  if (status === "unsat") {
    return { kind: "bounded", depth: query.depth }
  }
  // sat → counterexample. Localize: find the minimal unroll depth at which
  // the query is still satisfiable, so the report names the smallest
  // fragment in which the bug manifests.
  if (!localize || query.depth <= 1) {
    return { kind: "counterexample", model: model ?? "", depth: query.depth }
  }
  for (let d = 1; d < query.depth; d++) {
    const shallower = planQueries(tsir, fnName, d).find((q) => q.name === query.name)
    if (shallower === undefined || shallower.unsupported.length > 0) break
    const shallowOutcome = await checkWithTimeout(shallower.script, timeoutMs)
    if (shallowOutcome.kind === "timeout") break
    const shallow = shallowOutcome.result!
    if (shallow.status === "sat") {
      return { kind: "counterexample", model: shallow.model ?? "", depth: d }
    }
  }
  return { kind: "counterexample", model: model ?? "", depth: query.depth }
}

/** Plan and solve the bounded queries for one function. Iterative: each
 * query is driven through check.ts one solver call at a time, and a sat
 * counterexample triggers the localization re-runs at shallower depths. */
export async function solveQueries(
  tsir: TsirModule,
  fnName: string,
  depth: number,
  options: SolveOptions = {},
): Promise<readonly SolvedQuery[]> {
  const timeoutMs = options.timeoutMs ?? 5000
  const localize = options.localize ?? true
  const results: SolvedQuery[] = []
  for (const query of planQueries(tsir, fnName, depth)) {
    const result = await solveOne(tsir, fnName, query, timeoutMs, localize)
    results.push({ name: query.name, ...result })
  }
  return results
}
