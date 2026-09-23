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

/** `a` dominates `b` — at least as high, at least as broad. */
export const labelDominates = (a: SecLabel, b: SecLabel): boolean =>
  compareLabels(a, b) === "Equal" || compareLabels(a, b) === "Dominates"
