/**
 * Reference implementation — Use Case A: idempotent payment processing (PRD §11.1).
 *
 * Deterministic by construction: no clock, no randomness, receipts are
 * sequential `R-001…`. This is the seed of the Phase-0 extraction corpus
 * (fixtures/apps/, SPD-F1) — the Effect program form that `effect-lean
 * extract` will consume; the pure state transition it performs is the
 * business invariant the BDD scenarios assert.
 *
 * Provenance: fixtures/README.md — owning scenarios BDD-S01, BDD-S02
 * (REQ-EL-001); born planned.
 */
import { Effect } from "effect"

export interface PaymentRecord {
  readonly receipt: string
}

export interface Charge {
  readonly paymentId: string
  readonly receipt: string
}

export interface PaymentState {
  readonly charges: ReadonlyArray<Charge>
  readonly payments: ReadonlyMap<string, PaymentRecord>
}

export interface PaymentOutcome {
  readonly state: PaymentState
  readonly receipt: string
  /** 1 when this call charged, 0 when the stored receipt was returned. */
  readonly chargesIssued: number
}

export const initialPaymentState: PaymentState = { charges: [], payments: new Map() }

/**
 * The idempotency invariant as code: for a given payment ID, at most one
 * successful gateway charge ever exists, and every retry returns the
 * original receipt.
 */
export const processPayment = (
  state: PaymentState,
  paymentId: string,
): Effect.Effect<PaymentOutcome> =>
  Effect.sync(() => {
    const existing = state.payments.get(paymentId)
    if (existing !== undefined) {
      return { state, receipt: existing.receipt, chargesIssued: 0 }
    }
    const receipt = `R-${String(state.charges.length + 1).padStart(3, "0")}`
    return {
      state: {
        charges: [...state.charges, { paymentId, receipt }],
        payments: new Map(state.payments).set(paymentId, { receipt }),
      },
      receipt,
      chargesIssued: 1,
    }
  })

/** Seed a stored receipt without issuing a charge (pre-existing payment). */
export const withStoredReceipt = (state: PaymentState, paymentId: string, receipt: string): PaymentState => ({
  ...state,
  payments: new Map(state.payments).set(paymentId, { receipt }),
})
