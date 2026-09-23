/**
 * Reference implementation — Phase-2 pilot: qadi predicate/evaluator
 * agreement (INV-QD-018), at the shapes the extraction dialect expresses.
 *
 * qadi's Predicate.ts runs TWO interpreters over one policy tree: the
 * evaluator judges the in-hand resource; the compiled predicate filters
 * unloaded rows. Nothing structural makes them agree — the agreement is
 * INV-QD-018, and it is checked here at two levels:
 *
 * 1. THE LEAF: compileLeaf translates a resource matcher into a row filter
 *    1:1, and compile_leaf_agrees proves the two interpreters agree on every
 *    field value, per op (rfl — the compile is the identity on semantics).
 * 2. THE COMPOSITION: the And2/Or2/Negate combinators agree with their
 *    evaluator-side counterparts (all2/any2/negate_agrees).
 *
 * Honest scope: the general tree walk needs recursive corpus functions
 * (recorded as the dialect's ELIR/1 candidate); the fixed shapes here are
 * the kernel the induction would sit on. The differential harness extension
 * against real qadi Predicate.ts needs the Effect-service driving harness
 * and is likewise recorded.
 *
 * Provenance: docs/pilot-charter-qadi.md (DP-P02); INV-QD-018, from
 * qadi/spec/invariants.md.
 */

export type CompareOp = "Eq" | "Neq" | "Gte" | "Lt"

/** The policy-side leaf (qadi's Matcher): a resource field against a bound. */
export interface Compare {
  readonly op: CompareOp
  readonly bound: number
}

/** The compiled row-filter leaf: the same comparison, filter form. */
export interface RowFilter {
  readonly op: CompareOp
  readonly value: number
}

/** The compile: matcher -> row filter. The translatable subset is 1:1. */
export const compileLeaf = (c: Compare): RowFilter => ({ op: c.op, value: c.bound })

/** Interpreter 1 — the evaluator: matcher against the in-hand field. */
export const evalMatcher = (c: Compare, field: number): boolean => {
  if (c.op === "Eq") {
    return c.bound === field
  }
  if (c.op === "Neq") {
    return c.bound !== field
  }
  if (c.op === "Gte") {
    return field >= c.bound
  }
  return field < c.bound
}

/** Interpreter 2 — the row filter: predicate against the row value. */
export const runFilter = (p: RowFilter, field: number): boolean => {
  if (p.op === "Eq") {
    return p.value === field
  }
  if (p.op === "Neq") {
    return p.value !== field
  }
  if (p.op === "Gte") {
    return field >= p.value
  }
  return field < p.value
}

/** Conjunction, short-circuiting as the evaluator does (INV-QD-005 shape). */
export const runAll2 = (p: RowFilter, q: RowFilter, field: number): boolean => {
  const a = runFilter(p, field)
  const b = runFilter(q, field)
  if (a === false) {
    return false
  }
  return b
}

export const evalAll2 = (p: Compare, q: Compare, field: number): boolean => {
  const a = evalMatcher(p, field)
  const b = evalMatcher(q, field)
  if (a === false) {
    return false
  }
  return b
}

/** Disjunction, short-circuiting on the first permit. */
export const runAny2 = (p: RowFilter, q: RowFilter, field: number): boolean => {
  const a = runFilter(p, field)
  if (a === true) {
    return true
  }
  return runFilter(q, field)
}

export const evalAny2 = (p: Compare, q: Compare, field: number): boolean => {
  const a = evalMatcher(p, field)
  if (a === true) {
    return true
  }
  return evalMatcher(q, field)
}

/** Negation of a single comparison. */
export const runNegate = (p: RowFilter, field: number): boolean => {
  const a = runFilter(p, field)
  if (a === false) {
    return true
  }
  return false
}

export const evalNegate = (p: Compare, field: number): boolean => {
  const a = evalMatcher(p, field)
  if (a === false) {
    return true
  }
  return false
}

/**
 * INV-QD-021 — the explanation: ONE fragment per policy node, in evaluation
 * order. Total by construction: no error channel, no services, no Option
 * fields on the node shape — a fragment is a literal plus the Nat bound, so
 * "undefined" cannot leak into a sentence a reviewer reads as prose.
 */
export const explainCompare = (c: Compare): ReadonlyArray<string> => [
  `Compare ${c.op} ${c.bound}`
]

export const explainAll2 = (p: Compare, q: Compare): ReadonlyArray<string> => {
  const self = ["AllOf"]
  const withLeft = [...self, ...explainCompare(p)]
  return [...withLeft, ...explainCompare(q)]
}

export const explainAny2 = (p: Compare, q: Compare): ReadonlyArray<string> => {
  const self = ["AnyOf"]
  const withLeft = [...self, ...explainCompare(p)]
  return [...withLeft, ...explainCompare(q)]
}

export const explainNegate = (p: Compare): ReadonlyArray<string> => {
  const self = ["Negate"]
  return [...self, ...explainCompare(p)]
}
