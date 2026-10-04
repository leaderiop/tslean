// The replay port (T-RUN-02, D-06 Decision 4, ADR-EL-002, ADR-EL-015).
//
// SMT replay needs exactly one thing from the outside world: "run this
// exported function on these inputs, and tell me what happened". Execution is
// what varies between production (a worker thread running the real
// TypeScript, composed by the cli) and tests (an in-process import, or a
// scripted table). The confirmation RULES do not vary: they live in
// `reify.ts` (spec 010 §7), written over the types below. smt owns the port,
// so it imports no execution code and `@ts-lean/smt` does not depend on
// the drt package (ARCHITECTURE §3: smt -> tsir, z3-solver).
//
// The duplication with drt's `TsOutcome`/`Verdict` is deliberate: the consumer
// owns its port, and the cli adapter is the one type-checked mapping.

import type { TsirFunction, TsirModule } from "@ts-lean/tsir"

/** One replay attempt: call `fn` of the module at `modulePath` on `args`. */
export interface ReplayRequest {
  readonly module: TsirModule
  readonly fn: TsirFunction
  /** Absolute path of the real TypeScript module. */
  readonly modulePath: string
  /** The reified JS values (bigint allowed), one per parameter. */
  readonly args: readonly unknown[]
}

/**
 * What the real TypeScript did. The rules (spec 010 §7):
 *  - `returned` is judged against the requires/ensures (or the no-fail goal);
 *  - `threw` CONFIRMS: the bounded encoding has no throwing path;
 *  - `outside` never confirms: the run left the model (a call-stack
 *    `RangeError` is excluded by the declared realm assumption "bounded
 *    recursion depth", ADR-EL-012; a result or an argument carrying facts
 *    the structured clone erases cannot be judged by the spec evaluator);
 *  - `failed` never confirms: the runner or the timeout, not the program.
 */
export type TsReplay =
  | { readonly k: "returned"; readonly value: unknown }
  | { readonly k: "threw"; readonly message: string }
  | { readonly k: "outside"; readonly reason: string }
  | { readonly k: "failed"; readonly reason: string }

/** What the Lean oracle said about the same input (T-RUN-03 fills it in). */
export type LeanReplay =
  | { readonly k: "agree" }
  | { readonly k: "diverge"; readonly kind: string; readonly ts: string; readonly lean: string }
  | { readonly k: "outside"; readonly reason: string }
  | { readonly k: "harness"; readonly detail: string }
  | { readonly k: "skipped"; readonly reason: string }

/** One input on both sides. `request` is the oracle line when it was encodable. */
export interface ReplayRun {
  readonly ts: TsReplay
  readonly lean: LeanReplay
  readonly request: string | null
}

export interface ReplayTarget {
  /** Never rejects: every failure is a `TsReplay` / `LeanReplay`. */
  replay(request: ReplayRequest): Promise<ReplayRun>
}
