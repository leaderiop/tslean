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
  /** Arguments with which the constructor of its class should make the object that `fn` is called on, by the solver (T-P6-782): the call to try first. */
  readonly from?: readonly unknown[]
}

/**
 * What the real TypeScript did. The rules (spec 010 §7):
 *  - `returned` is judged against the requires/ensures (or the no-fail goal);
 *  - `threw` CONFIRMS: the bounded encoding has no throwing path;
 *  - `outside` never confirms: the run left the model (a call-stack
 *    `RangeError` is excluded by the declared realm assumption "bounded
 *    recursion depth", ADR-EL-012; a result or an argument carrying facts
 *    the structured clone erases cannot be judged by the spec evaluator);
 *  - `failed` never confirms: the runner, not the program;
 *  - `absent` never confirms: the program has no function to call under this name, so nothing ran and nothing went
 *    wrong (T-P6-628). No other input is tried;
 *  - `unmade` never confirms: the input holds a value that the program may not be able to make, so nothing ran
 *    (T-P6-647); a value that a call makes, or a literal, runs (T-P6-648, `ReplayRun.made`). Other inputs are tried, after an exact model too;
 *  - `timeout` never confirms either: the call did not finish within its budget (reported apart from `failed`
 *    so a consumer can tell them without parsing prose, spec 010 §7 `replayStatus`).
 */
export type TsReplay =
  | { readonly k: "returned"; readonly value: unknown }
  | { readonly k: "threw"; readonly message: string }
  | { readonly k: "outside"; readonly reason: string }
  | { readonly k: "failed"; readonly reason: string }
  | { readonly k: "absent"; readonly reason: string }
  | { readonly k: "unmade"; readonly reason: string }
  | { readonly k: "timeout"; readonly reason: string }

/** What the Lean oracle said about the same input (T-RUN-03, D-06 Decision 6; spec 010 §7). */
export type LeanReplay =
  | { readonly k: "agree" }
  | { readonly k: "diverge"; readonly kind: string; readonly ts: string; readonly lean: string }
  | { readonly k: "outside"; readonly reason: string }
  | { readonly k: "harness"; readonly detail: string }
  | { readonly k: "skipped"; readonly reason: string }

/** A fault the user's module raised that belongs to no call (an unhandled promise rejection, an uncaught exception
 * from a timer; D-06 A1). `afterCall` is the runner's position (the last call that replied before it), not an owner. */
export interface ReplayFault {
  readonly message: string
  readonly afterCall: number
}

/** An object of a class in the input of a replay, at `at` (`y`, `r.v`), and how a caller gets it (T-P6-648). */
export interface MadeInput {
  readonly at: string
  /** The call that made it, as JavaScript, and the module of each class that the call names. */
  readonly call?: string
  readonly from?: Readonly<Record<string, string>>
  /** No call was found: it was written as an object literal, which TypeScript takes for this type. */
  readonly literal?: string
}

/** One input on both sides. `request` is the oracle line when it was encodable. */
export interface ReplayRun {
  readonly ts: TsReplay
  readonly lean: LeanReplay
  readonly request: string | null
  /** Present when the input holds such objects and was run. */
  readonly made?: readonly MadeInput[]
  /** The program does not make an object of the model with all of its fields, and the input that ran has the nearest one (T-P6-648). That input counts when
   * it confirms; else nothing is known of the one that was asked for, and `reason` says why. */
  readonly near?: { readonly args: readonly unknown[]; readonly reason: string }
  /** The runner faults that surfaced during this attempt. Never part of the verdict. */
  readonly faults: readonly ReplayFault[]
  /** Present when the target cannot say whether the module left a fault (its worker was given no time to show one, EL-COMP-009
   * §8.3), one text per reason. It says nothing about the module: replay reports each as a `harness` finding, never as a `fault`. */
  readonly undecided?: readonly string[]
}

/** What replay reports beside a verdict (spec 010 §7): never silent, never a change of verdict. */
export type ReplayFinding =
  /** The TS side and the Lean oracle disagree at an attempted input: a translator or model defect. */
  | { readonly k: "translation-divergence"; readonly args: readonly unknown[]; readonly request: string | null; readonly kind: string; readonly ts: string; readonly lean: string }
  /** The comparator could not classify the pair (never agreement), or the target could not say whether the module left a fault. */
  | { readonly k: "harness"; readonly args: readonly unknown[]; readonly detail: string }
  /** The module left a runner fault during the attempt. */
  | { readonly k: "fault"; readonly args: readonly unknown[]; readonly message: string; readonly afterCall: number }

export interface ReplayTarget {
  /** Why no input of this declaration can be replayed (T-P6-628): a model has no value for one of its inputs, so there is nothing to run and
   * nothing went wrong. Asked once for each counterexample, before the first attempt. Undefined, or absent: `replay` is asked. */
  unable?(request: Omit<ReplayRequest, "args">): string | undefined
  /** Whether a call of this constructor can make the object of an input. Its arguments are asked for only then (T-P6-782). Absent: it can. */
  canMake?(maker: Omit<ReplayRequest, "args">): boolean
  /** Never rejects: every failure is a `TsReplay` / `LeanReplay`. */
  replay(request: ReplayRequest): Promise<ReplayRun>
}
