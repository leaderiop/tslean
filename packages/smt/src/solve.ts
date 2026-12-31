// The solver driver: runs the planner's queries iteratively — with a real
// solver timeout, an honest `unknown` mapping, and counterexample
// localization by minimal unroll depth (ADR-EL-015, spec 010 §5–§6).
//
// Result contract (tasks T-PS-03, T-PS-10):
// - { kind: "counterexample", model, depth, exact } — a model witnessing the
//   violated ensures or the no-fail condition; `depth` is the minimal unroll
//   depth at which it still exists (localization). `exact` is true when the
//   witnessing execution never takes a model-fail (havoc) case: every value
//   on its path is determined by the spec 006 tables, so its replay on the
//   real TypeScript MUST confirm it (a disagreement is an encoder bug). A
//   non-exact counterexample may be an artifact of the havoc
//   over-approximation and needs replay to mean anything.
// - { kind: "bounded", depth } — no witness exists within the bounded
//   fragment encoded at `depth`, including through havoc values, and no
//   model escape is reachable.
// - { kind: "unknown", reason } — no trustworthy answer: unsupported forms,
//   a reachable model escape (a state the sorts cannot represent), a solver
//   timeout, `unknown`, or a solver error.
//
// Tiers (each a separate solver call on the same script):
//   1. exact     — `(not model-escape)`, `(not model-fail)`: sat → exact cex;
//   2. havoc     — `(not model-escape)` only (skipped when no operator can
//                  fail): sat → non-exact cex. It contains tier 1, so when
//                  it applies it is asked FIRST: unsat settles the query in
//                  one call, sat then asks tier 1 for an exact model;
//   3. escape    — `model-escape` under the requires alone, without the
//                  goal (skipped when no escape is possible): sat → unknown,
//                  because the bounded model cannot say what happens after
//                  the escape.
// All unsat → bounded. `bounded` is NEVER reported when unsupported forms
// were met: the driver refuses to trust any answer from such a script.

import type { DeclaredValues, TsirFunction, TsirModule } from "@ts-lean/tsir"
import { runCheck, type CheckResult } from "./check.ts"
import { planQueries, type PlanQuery } from "./plan.ts"

export type QueryResult =
  | { readonly kind: "counterexample"; readonly model: string; readonly depth: number; readonly exact: boolean }
  | { readonly kind: "bounded"; readonly depth: number }
  | { readonly kind: "unknown"; readonly reason: string }

export type SolvedQuery = QueryResult & {
  /** The name of the query this result answers ("spec" / "no-fail"). */
  readonly name: string
}

export interface SolveOptions {
  /** What the declared types have where the TSIR has a wider type (T-P6-678): the search is inside them. */
  readonly declared?: DeclaredValues
  /** Solver timeout in milliseconds (Z3's :timeout option); default 5000. */
  readonly timeoutMs?: number
  /** Localize sat counterexamples to the minimal unroll depth by re-running
   * the query at shallower depths; default true. */
  readonly localize?: boolean
}

type CheckOutcome =
  | { readonly kind: "done"; readonly result: CheckResult }
  | { readonly kind: "timeout" }
  | { readonly kind: "error"; readonly message: string }

async function checkWithTimeout(script: string, timeoutMs: number): Promise<CheckOutcome> {
  // Real solver timeout: Z3's :timeout option is milliseconds. The wall
  // clock race is the belt over those braces: it also bounds solver
  // initialization hangs the in-script option cannot reach.
  const guarded = `(set-option :timeout ${timeoutMs})\n${script}`
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      runCheck(guarded, timeoutMs).then((result) => ({ kind: "done", result }) as const),
      new Promise<{ readonly kind: "timeout" }>((resolve) => {
        timer = setTimeout(() => resolve({ kind: "timeout" }), timeoutMs * 4)
      }),
    ])
  } catch (error) {
    return { kind: "error", message: error instanceof Error ? error.message : String(error) }
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

type Tier = "exact" | "havoc" | "escape"

function tierScript(query: PlanQuery, tier: Tier): string {
  switch (tier) {
    case "exact":
      return `${query.script}\n(assert (not model-escape))\n(assert (not model-fail))`
    case "havoc":
      return `${query.script}\n(assert (not model-escape))`
    case "escape":
      // Reachability only: the goal is not asserted (see PlanQuery.contextScript).
      return `${query.contextScript}\n(assert model-escape)`
  }
}

type TierAnswer =
  | { readonly kind: "sat"; readonly model: string }
  | { readonly kind: "unsat" }
  | { readonly kind: "unknown"; readonly reason: string }

async function runTier(query: PlanQuery, tier: Tier, timeoutMs: number): Promise<TierAnswer> {
  const outcome = await checkWithTimeout(tierScript(query, tier), timeoutMs)
  if (outcome.kind === "timeout") return { kind: "unknown", reason: `timeout after ${timeoutMs}ms` }
  if (outcome.kind === "error") return { kind: "unknown", reason: `solver error: ${outcome.message}` }
  const { status, model, reason } = outcome.result
  if (status === "unknown" && reason !== undefined) return { kind: "unknown", reason: `solver returned unknown: ${reason}` }
  if (status === "unknown") return { kind: "unknown", reason: `solver returned unknown (timeout ${timeoutMs}ms or undecided)` }
  if (status === "unsat") return { kind: "unsat" }
  return { kind: "sat", model: model ?? "" }
}

async function localizeCounterexample(
  tsir: TsirModule,
  fnName: string,
  query: PlanQuery,
  tier: Tier,
  model: string,
  timeoutMs: number,
  declared: DeclaredValues | undefined,
): Promise<{ readonly model: string; readonly depth: number }> {
  // Find the minimal unroll depth at which the counterexample still exists
  // in the same tier, so the report names the smallest fragment in which
  // the bug manifests.
  for (let d = 1; d < query.depth; d++) {
    const shallower = planQueries(tsir, fnName, d, declared).find((q) => q.name === query.name)
    if (shallower === undefined || shallower.unsupported.length > 0) break
    const answer = await runTier(shallower, tier, timeoutMs)
    if (answer.kind === "unknown") break
    if (answer.kind === "sat") return { model: answer.model, depth: d }
  }
  return { model, depth: query.depth }
}

async function solveOne(
  tsir: TsirModule,
  fnName: string,
  query: PlanQuery,
  timeoutMs: number,
  localize: boolean,
  declared: DeclaredValues | undefined,
): Promise<QueryResult> {
  if (query.unsupported.length > 0) {
    return {
      kind: "unknown",
      reason: `unsupported forms truncate the unrolling: ${query.unsupported.join("; ")}`,
    }
  }
  const counterexample = async (tier: Tier, model: string): Promise<QueryResult> => {
    const exact = tier === "exact"
    if (!localize || query.depth <= 1) return { kind: "counterexample", model, depth: query.depth, exact }
    const localized = await localizeCounterexample(tsir, fnName, query, tier, model, timeoutMs, declared)
    return { kind: "counterexample", ...localized, exact }
  }
  if (query.mayFail) {
    const wide = await runTier(query, "havoc", timeoutMs)
    if (wide.kind === "unknown") return wide
    if (wide.kind === "sat") {
      const narrow = await runTier(query, "exact", timeoutMs)
      if (narrow.kind === "sat") return counterexample("exact", narrow.model)
      // Unsat or undecided: the havoc model stands, as a non-exact
      // counterexample that only replay can confirm.
      return counterexample("havoc", wide.model)
    }
  } else {
    const answer = await runTier(query, "exact", timeoutMs)
    if (answer.kind === "unknown") return answer
    if (answer.kind === "sat") return counterexample("exact", answer.model)
  }
  if (query.escapes.length > 0) {
    const answer = await runTier(query, "escape", timeoutMs)
    if (answer.kind === "unknown") return answer
    if (answer.kind === "sat") {
      return {
        kind: "unknown",
        reason: `a model escape is reachable (the bounded model cannot represent what follows): ${query.escapes.join("; ")}`,
      }
    }
  }
  return { kind: "bounded", depth: query.depth }
}

/** One more model of a query's havoc tier with extra assertions (the
 * replay's block-and-re-solve, T-PS-15): the model text when sat, undefined
 * when unsat, unknown, or the query is not encodable. Only a candidate:
 * nothing it returns counts until replay confirms it, and unsat here
 * says nothing about a bounded tier (the blocks remove models). */
export async function solveBlocked(
  tsir: TsirModule,
  fnName: string,
  depth: number,
  queryName: string,
  blocks: readonly string[],
  timeoutMs = 5000,
  declared?: DeclaredValues,
  /** The constructor whose arguments are asked for (`planQueries`). An exact model is taken first then: in one of the havoc tier a sum can be
   * anything, and each such model costs one of the few rounds. */
  maker?: TsirFunction,
): Promise<string | undefined> {
  const query = planQueries(tsir, fnName, depth, declared, maker).find((q) => q.name === queryName)
  if (query === undefined || query.unsupported.length > 0) return undefined
  const blocked = { ...query, script: [query.script, ...blocks].join("\n") }
  for (const tier of maker === undefined ? (["havoc"] as const) : (["exact", "havoc"] as const)) {
    const answer = await runTier(blocked, tier, timeoutMs)
    if (answer.kind === "sat") return answer.model
  }
  return undefined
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
  for (const query of planQueries(tsir, fnName, depth, options.declared)) {
    const result = await solveOne(tsir, fnName, query, timeoutMs, localize, options.declared)
    results.push({ name: query.name, ...result })
  }
  return results
}
