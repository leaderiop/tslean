/**
 * Reference implementation — Phase-2 pilot: qadi authorization decision
 * engine, combining algorithms and subject-set batching (INV-QD-016,
 * INV-QD-017).
 *
 * Extraction-corpus form of qadi `packages/core/src/Evaluate.ts`
 * (evaluateRules: FirstApplicable / DenyOverrides) and `SubjectSet.ts`
 * (per-element batch).
 *
 * INV-QD-017: every combining algorithm has a stated stopping condition and
 * evaluation performs no work beyond it — FirstApplicable stops at the first
 * applying rule (nothing overrides anything); DenyOverrides stops at the
 * first applying Deny, and a permit is the expensive answer because
 * nothing-denied is knowable only by asking every rule. No applying rule is
 * a Deny (fail-closed, INV-QD-007's discipline carried into the algorithms).
 *
 * INV-QD-016: a batch decision is the decision made alone — the batch is
 * the pointwise map of the solo policy and holds no state of its own, so
 * there is no carrier for one subject's answer to reach the next.
 *
 * Provenance: docs/pilot-charter-qadi.md (DP-P01/P02); owning invariants
 * INV-QD-016 (high), INV-QD-017 (high), from qadi/spec/invariants.md.
 */

export type RuleEffect = "Permit" | "Deny"
export type Verdict = "Permit" | "Deny"

export interface Rule {
  readonly applies: boolean
  readonly effect: RuleEffect
}

export type Rules = ReadonlyArray<Rule>

/**
 * FirstApplicable — qadi's default combining algorithm: the first applying
 * rule decides, nothing overrides anything. No applying rule: Deny.
 */
export const firstApplicable = (rules: Rules): Verdict => {
  const hit = rules.find((r) => r.applies)
  if (hit === undefined) {
    return "Deny"
  }
  return hit.effect
}

/**
 * DenyOverrides — stops at the first applying Deny; otherwise a permit
 * requires that every rule was asked and none denied.
 */
export const denyOverrides = (rules: Rules): Verdict => {
  const denied = rules.find((r) => r.applies && r.effect === "Deny")
  if (denied !== undefined) {
    return "Deny"
  }
  const permitted = rules.find((r) => r.applies)
  if (permitted !== undefined) {
    return "Permit"
  }
  return "Deny"
}

/**
 * The solo policy kernel — the subject's own decision, the element INV-QD-016
 * protects (admin permits, everything else denies: fail-closed).
 */
export const soloDecision = (role: string): Verdict => {
  if (role === "admin") {
    return "Permit"
  }
  return "Deny"
}

/**
 * INV-QD-016 — the batch: pointwise map of the solo decision. Nothing is
 * memoised across elements and the batch holds no state of its own.
 */
export const batchDecide = (roles: ReadonlyArray<string>): ReadonlyArray<Verdict> =>
  roles.map((role) => soloDecision(role))
