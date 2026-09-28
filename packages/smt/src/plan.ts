// Query planning for the bounded SMT analyzer (spec 010 §5–§6, ADR-EL-015).
//
// For each TSIR function the planner issues up to two bounded queries:
//
// 1. "spec" — the function's `requires` asserted as context and every
//    `ensures` negated. sat → a counterexample to the ensures under the
//    requires; unsat → the ensures hold within the bounded fragment.
//    Emitted only when the function declares at least one ensures (with no
//    ensures there is nothing to violate, and running the bare script would
//    report a bogus "counterexample" for a satisfiable encoding).
// 2. "no-fail" — the requires as context plus a disjunction asserting the
//    checked numeric failure modes on the function's num-typed result:
//    nonIntegral (the result left the jsInt domain: jsFrac / jsNaN / ±Inf)
//    and unsafeNumber (|payload| > 2^53 − 1). sat → a model where the
//    bounded execution produces an unsafe number; unsat → no fail at this
//    depth. Emitted only for num-typed results: every checked op in the
//    encoding is total and non-jsInt values propagate through the num
//    operators, so the result constant is the observable failure channel.
//    `signOfZero` is unobservable in this substrate — the JsNum encoding
//    folds −0 into jsInt 0 (spec 010 §2) — so it is not queried.
//
// Every query carries the encoder's `unsupported` list. A non-empty list
// means the script under-approximates the function (the bound-exceeded flag
// is forced), and the driver must refuse to report `bounded` — see the
// pitfall in solve.ts.

import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { encodeFunction, lowerExpr } from "./encode.ts"

export interface PlanQuery {
  /** Stable query name: "spec" or "no-fail". */
  readonly name: string
  readonly kind: "spec" | "no-fail"
  /** The complete SMT-LIB 2 script to hand to the solver driver. */
  readonly script: string
  /** The forms the encoder met but does not support; non-empty means the
   * script under-approximates the function. */
  readonly unsupported: readonly string[]
  /** The unroll depth the script was encoded at. */
  readonly depth: number
}

/** 2^53 − 1: payloads beyond this are unsafeNumber per spec 006. */
const MAX_SAFE_INT = "9007199254740991"

/** The reserved ensures binding: T-PS-02 lowers ensures against a wrapper
 * whose first parameter is the reserved `__result` binding, while the
 * script declares the function's result as the `result` constant. The
 * planner lowers spec expressions with this state so the reserved binding
 * resolves to the script's constant. */
const RESULT_BINDING_STATE: ReadonlyMap<string, string> = new Map([
  ["__result", "result"],
  ["l:__result", "result"],
])

function requireLines(
  specs: { readonly requires: ReadonlyArray<TsirExpr> },
  unsupported: string[],
): string[] {
  return specs.requires.map((req) => `(assert ${lowerExpr(req, unsupported, RESULT_BINDING_STATE)})`)
}

const NO_FAIL_DISJUNCTION =
  `(assert (or (not (is-jsInt result))` +
  ` (let ((p (payload result)))` +
  ` (or (> p ${MAX_SAFE_INT}) (< p (- ${MAX_SAFE_INT}))))))`

/** Plan the bounded queries for one function. Pure and deterministic: the
 * same module, name and depth always produce byte-identical queries. */
export function planQueries(
  tsir: TsirModule,
  fnName: string,
  depth: number,
): readonly PlanQuery[] {
  const fn = tsir.functions.find((f) => f.name === fnName)
  if (fn === undefined) throw new Error(`plan: function ${fnName} not found`)
  const base = encodeFunction(tsir, fnName, depth)
  const queries: PlanQuery[] = []

  if (fn.specs !== null && fn.specs.ensures.length > 0) {
    const unsupported = [...base.unsupported]
    const lines = requireLines(fn.specs, unsupported)
    for (const ens of fn.specs.ensures) {
      lines.push(`(assert (not ${lowerExpr(ens, unsupported, RESULT_BINDING_STATE)}))`)
    }
    queries.push({
      name: "spec",
      kind: "spec",
      script: [base.script, ...lines].join("\n"),
      unsupported,
      depth,
    })
  }

  if (fn.result.k === "num") {
    const unsupported = [...base.unsupported]
    const lines = fn.specs === null ? [] : requireLines(fn.specs, unsupported)
    lines.push(NO_FAIL_DISJUNCTION)
    queries.push({
      name: "no-fail",
      kind: "no-fail",
      script: [base.script, ...lines].join("\n"),
      unsupported,
      depth,
    })
  }

  return queries
}
