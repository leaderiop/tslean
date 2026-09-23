/**
 * Reference implementation — Phase-2 pilot: qadi authorization decision
 * engine, security-label lattice (INV-QD-015).
 *
 * Extraction-corpus form of qadi `packages/core/src/SecurityLabel.ts`
 * (compareLabels / labelDominates / covers). A label is (level,
 * compartments), ordered by DOMINANCE: `a` dominates `b` when it is at least
 * as high and at least as broad. The order is *partial* — the partiality is
 * the security property (INV-QD-015): incomparable labels deny in both
 * directions, where a scalar comparison would allow.
 *
 * `covers` is the subset test: every compartment of `inner` appears in
 * `outer` — expressed with the dialect's find (no Set, no every).
 *
 * Provenance: docs/pilot-charter-qadi.md (DP-P01/P02); owning invariants
 * INV-QD-015 (critical), from qadi/spec/invariants.md.
 */
export interface SecLabel {
  readonly level: number
  readonly compartments: ReadonlyArray<string>
}

/** Every compartment of `inner` appears in `outer`. */
export const covers = (outer: ReadonlyArray<string>, inner: ReadonlyArray<string>): boolean => {
  const missing = inner.find((c) => outer.find((o) => o === c) === undefined)
  return missing === undefined
}

export type LabelOrdering = "Equal" | "Dominates" | "DominatedBy" | "Incomparable"

/** The four-answer partial order (qadi compareLabels). */
export const compareLabels = (a: SecLabel, b: SecLabel): LabelOrdering => {
  const aOverB = a.level >= b.level && covers(a.compartments, b.compartments)
  const bOverA = b.level >= a.level && covers(b.compartments, a.compartments)
  if (aOverB && bOverA) {
    return "Equal"
  }
  if (aOverB) {
    return "Dominates"
  }
  if (bOverA) {
    return "DominatedBy"
  }
  return "Incomparable"
}

/**
 * INV-QD-023 — the least upper bound: the label of something derived from
 * both. Maximum level, union of compartments. The corpus form does not
 * deduplicate (no Set in the dialect); the lattice laws are covers-based and
 * insensitive to duplicates, and the differential harness compares through
 * the order (compareLabels is covers-based), where the two representations
 * agree by construction. The natural mistake — higher level, carry ITS
 * compartments — under-classifies; under_classifies_hazard pins it.
 */
export const joinLabel = (a: SecLabel, b: SecLabel): SecLabel => {
  const level = a.level >= b.level ? a.level : b.level
  const extra = b.compartments.filter((c) => a.compartments.find((o) => o === c) === undefined)
  return { level, compartments: [...a.compartments, ...extra] }
}

/**
 * INV-QD-023 — the greatest lower bound: minimum level, intersection of
 * compartments. Over-restriction fails visibly as a refusal (the dual hazard
 * is under-classification, join's side).
 */
export const meetLabel = (a: SecLabel, b: SecLabel): SecLabel => {
  const level = a.level >= b.level ? b.level : a.level
  return { level, compartments: a.compartments.filter((c) => b.compartments.find((o) => o === c) !== undefined) }
}

/** `a` dominates `b` — at least as high, at least as broad. */
export const labelDominates = (a: SecLabel, b: SecLabel): boolean =>
  compareLabels(a, b) === "Equal" || compareLabels(a, b) === "Dominates"
