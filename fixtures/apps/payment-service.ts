/**
 * Reference implementation — Use Case A: idempotent payment processing (PRD §11.1).
 *
 * THE extraction corpus form: written in the MOD-EL-001 v0 dialect
 * (Effect.gen, if/else, records, assoc arrays, find/length builtins,
 * template-string concat) — this file is what `effect-lean extract`
 * consumes. The pure state transition it performs is the business
 * invariant the BDD scenarios assert.
 *
 * Deterministic by construction: no clock, no randomness, receipts are
 * sequential `R-1…` — makeReceipt is the only formatting site.
 *
 * Provenance: fixtures/README.md — owning scenarios BDD-S01, BDD-S02
 * (REQ-EL-001); born planned.
 */
import { Effect } from "effect"

export interface Charge {
  readonly paymentId: string
  readonly receipt: string
}

export interface PaymentRecord {
  readonly paymentId: string
  readonly receipt: string
}

export interface PaymentState {
  readonly charges: ReadonlyArray<Charge>
  readonly payments: ReadonlyArray<PaymentRecord>
}

export interface PaymentOutcome {
  /** "Stored": a receipt already existed — no charge. "Charged": new charge issued. */
  readonly _tag: "Stored" | "Charged"
  readonly state: PaymentState
  readonly receipt: string
  /** 1 when this call charged, 0 when the stored receipt was returned. */
  readonly chargesIssued: number
}

export const initialPaymentState: PaymentState = { charges: [], payments: [] }

export const findReceipt = (state: PaymentState, paymentId: string): string | undefined => {
  const hit = state.payments.find((p) => p.paymentId === paymentId)
  if (hit === undefined) {
    return undefined
  }
  return hit.receipt
}

export const makeReceipt = (n: number): string => {
  return `R-${n}`
}

/**
 * The idempotency invariant as code: for a given payment ID, at most one
 * successful gateway charge ever exists, and every retry returns the
 * original receipt.
 */
export const processPayment = (state: PaymentState, paymentId: string): Effect.Effect<PaymentOutcome> =>
  Effect.gen(function* () {
    const existing = findReceipt(state, paymentId)
    if (existing !== undefined) {
      return { _tag: "Stored", state, receipt: existing, chargesIssued: 0 }
    }
    const receipt = makeReceipt(state.charges.length + 1)
    const nextState: PaymentState = {
      charges: [...state.charges, { paymentId, receipt }],
      payments: [...state.payments, { paymentId, receipt }],
    }
    return { _tag: "Charged", state: nextState, receipt, chargesIssued: 1 }
  })

/** Seed a stored receipt without issuing a charge (pre-existing payment). */
export const withStoredReceipt = (state: PaymentState, paymentId: string, receipt: string): PaymentState => ({
  ...state,
  payments: [...state.payments, { paymentId, receipt }],
})
