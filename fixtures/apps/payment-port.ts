/**
 * svc-0 second golden — the payment-gateway port with an ERROR-CARRYING
 * operation (CCR-EL-043/044, EL-COUNCIL-07-SVC §5).
 *
 * The gateway contract is PRD §27's own example: "a successful charge is
 * counted exactly once". The clause needs call history the direct-value
 * model does not carry, so per CCR-EL-044 it lives in the spec module as an
 * explicit ghost log (chargedOnce over a List), consumed by handler
 * instantiation lemmas — program proofs never mention the ghost device.
 *
 * Provenance: PRD §11.1 (idempotent payment), §27 (external contracts);
 * the state machine mirrors fixtures/apps/payment-service.ts.
 */
import { Context, Effect } from "effect"

export interface Charge {
  paymentId: string
  receipt: string
}

export interface PaymentState {
  charges: Charge[]
  payments: Charge[]
}

export interface PaymentOutcome {
  _tag: string
  state: PaymentState
  receipt: string
  chargesIssued: number
}

/** The gateway's answer to a charge: the authorization code. */
export interface GatewayResult {
  authCode: string
}

/**
 * The payment-gateway port: charge is an ERROR-CARRYING op — the declared
 * error channel folds into the consuming function's E (CCR-EL-043), so a
 * decline aborts the checkout with the gateway's error verbatim.
 */
export interface GatewayService {
  charge(paymentId: string, amount: number): Effect.Effect<GatewayResult, string>
}

export const Gateway = Context.Service<GatewayService>("Gateway")

export const findReceipt = (state: PaymentState, paymentId: string): string | undefined => {
  const hit = state.payments.find((p) => p.paymentId === paymentId)
  if (hit === undefined) {
    return undefined
  }
  return hit.receipt
}

/**
 * Checkout a fresh payment exactly once: a stored receipt short-circuits
 * (zero charges, reliance footprint EMPTY — no gateway behavior consumed);
 * otherwise the charge goes through the port and the receipt embeds the
 * gateway's authorization code.
 */
export const checkout = (id: string, state: PaymentState, amount: number): Effect.Effect<PaymentOutcome, string, GatewayService> =>
  Effect.gen(function* () {
    const existing = findReceipt(state, id)
    if (existing !== undefined) {
      return { _tag: "Stored", state: state, receipt: existing, chargesIssued: 0 }
    }
    const gw = yield* Gateway
    const res = yield* gw.charge(id, amount)
    const receipt = `R-${res.authCode}`
    const nextState = {
      charges: [...state.charges, { paymentId: id, receipt: receipt }],
      payments: [...state.payments, { paymentId: id, receipt: receipt }],
    }
    return { _tag: "Charged", state: nextState, receipt: receipt, chargesIssued: 1 }
  })
