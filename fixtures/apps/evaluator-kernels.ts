/**
 * Reference implementation — Phase-2 pilot: qadi authorization decision
 * engine, history-port polarity, rule-walk short-circuit, and the error-code
 * table (INV-QD-014, INV-QD-005, INV-QD-010).
 *
 * Extraction-corpus form of qadi `packages/core/src/DecisionHistory.ts` (the
 * three-valued history port: DecisionHistoryUnknown answers "Unknown", which
 * satisfies neither policy variant), `Evaluate.ts` (AllOf/AnyOf node
 * combinators at the decision level), and `Errors.ts` (the ERROR_CODES table).
 *
 * INV-QD-014: an unwired history port denies BOTH polarities. `hasNotActed`
 * is NOT `not(hasActed)` — a boolean-collapsed design grants under the
 * unwired port ("Unknown" inverted), and that defect is a theorem here.
 *
 * INV-QD-005: short-circuit preservation — AllOf returns at its first denial
 * and AnyOf at its first allow; evaluation is blind beyond the deciding leaf.
 *
 * INV-QD-010: error codes are injective — no two tags share a code, so
 * log aggregation keyed on codes cannot conflate unrelated failures.
 *
 * Provenance: docs/pilot-charter-qadi.md (DP-P02); owning invariants
 * INV-QD-014, INV-QD-005, INV-QD-010, from qadi/spec/invariants.md.
 */

export type Verdict = "Permit" | "Deny"

/**
 * INV-QD-014 — the history port is THREE-valued: Acted / NotActed / Unknown.
 * There is no safe boolean: a false-answering default would grant under
 * hasNotActed, a true-answering one under hasActed.
 */
export type HistoryAnswer = "Acted" | "NotActed" | "Unknown"

/** The unwired default port: DecisionHistoryUnknown. */
export const historyUnknown: HistoryAnswer = "Unknown"

/** hasActed permits only when the history answers Acted. */
export const hasActedPolicy = (answer: HistoryAnswer): Verdict => {
  if (answer === "Acted") {
    return "Permit"
  }
  return "Deny"
}

/** hasNotActed permits only when the history answers NotActed. */
export const hasNotActedPolicy = (answer: HistoryAnswer): Verdict => {
  if (answer === "NotActed") {
    return "Permit"
  }
  return "Deny"
}

/**
 * The WRONG design the invariant warns about: boolean-collapsed hasNotActed
 * as an inversion of hasActed. Under "Unknown" the inversion grants.
 */
export const notHasActedNaive = (answer: HistoryAnswer): Verdict => {
  const acted = hasActedPolicy(answer)
  if (acted === "Permit") {
    return "Deny"
  }
  return "Permit"
}

/**
 * INV-QD-005 — AllOf/AnyOf at the decision level: AllOf denies at its first
 * false, AnyOf permits at its first true, and evaluation is blind beyond.
 */
export const allOf = (applies: ReadonlyArray<boolean>): boolean => {
  const first = applies.find((a) => a === false)
  if (first === undefined) {
    return true
  }
  return false
}

export const anyOf = (applies: ReadonlyArray<boolean>): boolean => {
  const first = applies.find((a) => a === true)
  if (first === undefined) {
    return false
  }
  return true
}

/**
 * INV-QD-010 — the error-code table: one numeric code per tag, visible in
 * one place, injective by theorem.
 */
export interface ErrorCode {
  readonly tag: string
  readonly code: number
}

export const ERROR_CODES: ReadonlyArray<ErrorCode> = [
  { tag: "AuthorizationDenied", code: 1001 },
  { tag: "AttributeStoreOutage", code: 1002 },
  { tag: "HistoryUnknown", code: 1003 },
  { tag: "ObligationUndischarged", code: 1004 },
]
