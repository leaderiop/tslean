/**
 * §93 pilot — INV-PILOT-004, the fourth real-qadi invariant (CCR-EL-048
 * follow-through, SUB-R-134..138 consumer): a different qadi module than
 * Policy.ts — the security-label dominance lattice
 * (qadi/packages/core/src/SecurityLabel.ts) that backs Bell–LaPadula-style
 * access decisions.
 *
 * Real qadi's own doc comment on `join` names an exact, documented defect
 * class (ADR-QD-029): "the natural mistake is to take the higher level and
 * carry ITS compartments, which yields a label the correct one dominates —
 * so the result under-classifies... a reader without the BIO clearance
 * reads BIO material while every comparison in the system behaves
 * correctly." INV-PILOT-004 is the formal statement that `join`'s actual
 * implementation does NOT have that defect: `join(a, b)` dominates both
 * `a` and `b`, for every possible label — not just the ones a test suite
 * happened to exercise.
 *
 * This fixture is byte-faithful to real qadi's `covers`/`compareLabels`/
 * `labelDominates`/`join`/`meet` (function bodies unchanged; the extensive
 * ADR-cross-referencing doc comments are trimmed for fixture focus, per the
 * same convention as policy-field-options.ts / policy-history-options.ts).
 */
export interface SecurityLabel {
  readonly level: number
  readonly compartments: ReadonlyArray<string>
}

export type LabelOrdering = "Equal" | "Dominates" | "DominatedBy" | "Incomparable"

const covers = (
  wider: ReadonlyArray<string>,
  narrower: ReadonlyArray<string>,
): boolean => {
  if (narrower.length === 0) return true
  const have = new Set(wider)
  return narrower.every((c) => have.has(c))
}

export const compareLabels = (a: SecurityLabel, b: SecurityLabel): LabelOrdering => {
  const aOverB = a.level >= b.level && covers(a.compartments, b.compartments)
  const bOverA = b.level >= a.level && covers(b.compartments, a.compartments)

  if (aOverB && bOverA) return "Equal"
  if (aOverB) return "Dominates"
  if (bOverA) return "DominatedBy"
  return "Incomparable"
}

export const labelDominates = (a: SecurityLabel, b: SecurityLabel): boolean => {
  const ordering = compareLabels(a, b)
  return ordering === "Equal" || ordering === "Dominates"
}

export const join = (a: SecurityLabel, b: SecurityLabel): SecurityLabel => ({
  level: Math.max(a.level, b.level),
  compartments: [...new Set([...a.compartments, ...b.compartments])],
})

export const meet = (a: SecurityLabel, b: SecurityLabel): SecurityLabel => {
  const inB = new Set(b.compartments)
  return {
    level: Math.min(a.level, b.level),
    compartments: [...new Set(a.compartments.filter((c) => inB.has(c)))],
  }
}
