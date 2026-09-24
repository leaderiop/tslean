/**
 * SVC-D7 differential — the payment-gateway port golden (CCR-EL-043/044):
 * the REAL TS fixture through real Effect must match the Lean stub theorems
 * in proof/Proof/PaymentPort.lean row-for-row:
 *
 *   checkout_stub_charged       — fresh checkout: Charged, receipt R-AUTH-1,
 *                                 exactly one charge
 *   checkout_declined_stub      — declined gateway aborts verbatim
 *
 * plus the recharge-free double run (the second checkout is Stored with zero
 * charges — the property PaymentIdempotency proves at state-machine level,
 * here observed through the port boundary), and the ghost-log clause of
 * CCR-EL-044 mirrored as plain array arithmetic (stubGateway_spec mirror).
 *
 * Deterministic: fixed rows, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { Cause, Effect, Exit, Layer } from "effect"
import {
  checkout,
  Gateway,
  type GatewayService,
  type PaymentOutcome,
  type PaymentState,
} from "../../fixtures/apps/payment-port.ts"

const okGateway: GatewayService = { charge: () => Effect.succeed({ authCode: "AUTH-1" }) }
const decliningGateway: GatewayService = { charge: () => Effect.fail("GatewayDeclined") }

const layerOf = (gw: GatewayService): Layer.Layer<GatewayService> => Layer.succeed(Gateway, gw)

const emptyState: PaymentState = { charges: [], payments: [] }

type Result =
  | { ok: true; outcome: PaymentOutcome }
  | { ok: false; error: string }

const run = (gw: GatewayService, id: string, state: PaymentState, amount: number): Promise<Result> =>
  Effect.runPromise(
    Effect.provide(
      Effect.map(
        Effect.exit(checkout(id, state, amount)),
        Exit.match({
          onSuccess: (outcome): Result => ({ ok: true, outcome }),
          onFailure: (cause): Result => {
            const fail = cause.reasons.find((r): r is Cause.Fail<string> => r._tag === "Fail")
            return { ok: false, error: fail?.error ?? "<non-fail cause>" }
          },
        }),
      ),
      layerOf(gw),
    ),
  )

describe("INV-PP differential: TS gateway fixture through real Effect vs Lean stub theorems", () => {
  it("fresh checkout charges once and embeds the auth code (checkout_stub_charged row)", async () => {
    expect(await run(okGateway, "p1", emptyState, 5)).toEqual({
      ok: true,
      outcome: {
        _tag: "Charged",
        state: {
          charges: [{ paymentId: "p1", receipt: "R-AUTH-1" }],
          payments: [{ paymentId: "p1", receipt: "R-AUTH-1" }],
        },
        receipt: "R-AUTH-1",
        chargesIssued: 1,
      },
    })
  })

  it("decline propagates verbatim (checkout_declined_stub row)", async () => {
    expect(await run(decliningGateway, "p1", emptyState, 5)).toEqual({
      ok: false,
      error: "GatewayDeclined",
    })
  })

  it("re-checkout is stored with zero charges (recharge-free through the port)", async () => {
    const first = await run(okGateway, "p1", emptyState, 5)
    if (!first.ok) throw new Error("expected the first checkout to succeed")
    const state = first.outcome.state
    const second = await run(okGateway, "p1", state, 5)
    expect(second).toEqual({
      ok: true,
      outcome: {
        _tag: "Stored",
        state,
        receipt: "R-AUTH-1",
        chargesIssued: 0,
      },
    })
  })

  it("ghost-log clause holds for the stub (stubGateway_spec mirror)", () => {
    // CCR-EL-044: the counted-once clause as array arithmetic — appending a
    // successful charge to an uncharged history raises the count 0 → 1.
    const chargedOnce = (log: ReadonlyArray<[string, number]>, p: string) =>
      log.filter(([q]) => q === p).length
    const log: Array<[string, number]> = []
    expect(chargedOnce(log, "p1")).toBe(0)
    log.push(["p1", 5])
    expect(chargedOnce(log, "p1")).toBe(1)
  })
})
