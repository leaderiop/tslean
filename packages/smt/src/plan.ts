// Query planning for the bounded SMT analyzer (spec 010 §5–§6, ADR-EL-015).
//
// For each TSIR function the planner issues up to two bounded queries:
//
// 1. "spec" — the function's `requires` asserted as context and the
//    conjunction of the `ensures` negated. sat → an execution that violates
//    at least one ensures under the requires; unsat → every ensures holds
//    within the bounded fragment. (Negating each ensures separately would
//    ask for an execution violating ALL of them at once and miss a
//    violation of just one.) Emitted only when the function declares at
//    least one ensures.
// 2. "no-fail" — the requires as context plus a disjunction asserting that
//    the num-typed result left the safe-integer domain: nonIntegral
//    (jsFrac / jsNaN / ±Inf) or unsafeNumber (|payload| > 2^53 − 1).
//    sat → a bounded execution whose result is not a safe integer; unsat →
//    none at this depth. Emitted only for num-typed results. Both zeros are safe
//    integers.
//
// Specs are lowered by the encoder in the body's context (encodeFunction's
// `specs` argument), so the reserved `__result` binding resolves to the
// script's `result` constant and the spec's operator havoc values share the
// body's memo. The script does NOT constrain the `model-fail` and
// `model-escape` flags: the driver (solve.ts) adds those tiers.
//
// Every query carries the encoder's `unsupported` list. A non-empty list
// means the script does not encode the function, and the driver reports
// `unknown` without solving.

import type { DeclaredValues, TsirFunction, TsirModule } from "@ts-lean/tsir"
import { encodeFunction } from "./encode.ts"

export interface PlanQuery {
  /** Stable query name: "spec" or "no-fail". */
  readonly name: string
  readonly kind: "spec" | "no-fail"
  /** The complete SMT-LIB 2 script, without the driver's tier assertions. */
  readonly script: string
  /** The forms the encoder met but does not support; non-empty means the
   * script does not encode the function. */
  readonly unsupported: readonly string[]
  /** The unroll depth the script was encoded at. */
  readonly depth: number
  /** Why the `model-escape` flag may be reachable (a state the sorts cannot
   * represent); the driver must rule it out before reporting `bounded`. */
  readonly escapes: readonly string[]
  /** Whether some operator may take its havoc case (`model-fail`). */
  readonly mayFail: boolean
  /** The encoding plus the requires, without the query's goal: the driver
   * checks escape reachability on it, because after an escape the goal's
   * value is meaningless (the model holds a stand-in, not `undefined`). */
  readonly contextScript: string
}

/** 2^53 − 1: payloads beyond this are unsafeNumber per spec 006. */
const MAX_SAFE_INT = "9007199254740991"

const NO_FAIL_DISJUNCTION =
  `(assert (or (not (is-jsInt (plain result)))` +
  ` (let ((p (payload (plain result))))` +
  ` (or (> p ${MAX_SAFE_INT}) (< p (- ${MAX_SAFE_INT}))))))`

/** Plan the bounded queries for one function. Pure and deterministic: the
 * same module, name and depth always produce byte-identical queries.
 * `maker`: the constructor whose call makes the object that the function is called on. The inputs are its arguments then (T-P6-782), so an
 * unsat answer says nothing of an object that came another way. */
export function planQueries(
  tsir: TsirModule,
  fnName: string,
  depth: number,
  declared?: DeclaredValues,
  maker?: TsirFunction,
): readonly PlanQuery[] {
  const fn = tsir.functions.find((f) => f.name === fnName)
  if (fn === undefined) throw new Error(`plan: function ${fnName} not found`)
  const specs = fn.specs ?? { requires: [], ensures: [] }
  const base = encodeFunction(tsir, fnName, depth, specs, declared, maker)
  const requireLines = base.requires.map((term) => `(assert ${term})`)
  const contextScript = [base.script, ...requireLines].join("\n")
  const common = { unsupported: base.unsupported, depth, escapes: base.escapes, mayFail: base.mayFail, contextScript }
  const queries: PlanQuery[] = []

  if (base.ensures.length > 0) {
    const all = base.ensures.length === 1 ? base.ensures[0]! : `(and ${base.ensures.join(" ")})`
    queries.push({
      name: "spec",
      kind: "spec",
      script: `${contextScript}\n(assert (not ${all}))`,
      ...common,
    })
  }

  if (fn.result.k === "num") {
    queries.push({
      name: "no-fail",
      kind: "no-fail",
      script: `${contextScript}\n${NO_FAIL_DISJUNCTION}`,
      ...common,
    })
  }

  return queries
}
