/**
 * SharedWorld — one flat readonly WorldState in a single Ref, exposed as a
 * Context.Service ("features/World"). readState/patch/resetWorld in the v4
 * Effect.fn idiom (qadi SharedWorld pattern); patch accepts a Partial object
 * or a Partial-returning function, whichever reads better at the step site.
 * Fresh state per scenario via WorldLive (SharedWorldLive.ts), which is what
 * makes vitest isolate:false safe (qadi-measured 8s → 1.1s).
 *
 * The world holds the corpus apps' own shapes (assoc arrays, `_tag`
 * outcomes) — one representation everywhere, no dual-representation drift.
 *
 * "Unwired" is distinct from "empty": an absent payment record or account is
 * a different state than a zero-valued one, and steps assert on the named
 * difference (SPD-B3).
 */
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Ref from "effect/Ref"
import { type Accounts } from "../../fixtures/apps/ledger-service.ts"
import { initialPaymentState, type PaymentState } from "../../fixtures/apps/payment-service.ts"
import { type Grants } from "../../fixtures/apps/authorization-service.ts"

export interface WorldState {
  /** Payment domain: gateway charge log + stored receipts. */
  readonly payment: PaymentState
  /** Transfer domain: account balances (assoc array — the ledger app's own shape). */
  readonly accounts: Accounts
  /** Charge-log length snapshotted at the last seeding Given — "additional charges" baseline. */
  readonly chargesAtGiven: number
  /** The payment ID the current scenario operates on. */
  readonly paymentId?: string
  /** Outcome of the last workflow run. */
  readonly receipt?: string
  /** Outcome of the last attempted transfer, when it failed (ledger error tag). */
  readonly transferError?: string | undefined
  /** Authorization domain: explicit (user, permission) grant pairs (the auth app's own shape). */
  readonly grants: Grants
  /** Outcome of the last attempted authorization: success | denied. */
  readonly authOutcome?: string
  /** The typed error from the last denied authorization. */
  readonly authError?: string | undefined
  /** Operations authorized for execution — the side-effect record. */
  readonly executed: ReadonlyArray<string>
  /** Proof-gate report captured by the S12 model-oracle steps. */
  readonly authReport?: { implication: string; gate: string; invariants: Array<{ name: string; status: string; axioms: string[] }> }
  /** Proof-gate report captured by the S03 model-oracle step. */
  readonly paymentReport?: { implication: string; gate: string; invariants: Array<{ name: string; status: string; axioms: string[] }> }
  /** S04's mutation description (Given) and before/after proof-gate verdicts + live counterexample (When). */
  readonly paymentMutation?: {
    description: string
    baselineGate: string
    afterGate: string
    counterexample: { paymentId: string; chargesForId: number }
  }
  /** S05's before/after proof-gate verdicts for the harmless-rename refactor. */
  readonly paymentRefactor?: { beforeGate: string; afterGate: string; invariants: Array<{ name: string; status: string }> }
  /** Proof-gate report captured by the S07/S09 model-oracle steps. */
  readonly transferReport?: { property: string; gate: string; invariants: Array<{ name: string; status: string; axioms: string[] }> }
}

export const initialWorldState = (): WorldState => ({
  payment: initialPaymentState,
  accounts: [],
  chargesAtGiven: 0,
  grants: [],
  executed: [],
})

export interface WorldShape {
  readonly state: Ref.Ref<WorldState>
}

export class World extends Context.Service<World, WorldShape>()("features/World") {}

export const readState = Effect.fn("features.readState")(function*() {
  const w = yield* World
  return yield* Ref.get(w.state)
})

export const patch = Effect.fn("features.patch")(function*(
  input: Partial<WorldState> | ((s: WorldState) => Partial<WorldState>),
) {
  const w = yield* World
  yield* Ref.update(w.state, (s) => ({ ...s, ...(typeof input === "function" ? input(s) : input) }))
})

/** WorldLive already rebuilds state per Scenario; kept for explicit resets. */
export const resetWorld = Effect.fn("features.resetWorld")(function*() {
  const w = yield* World
  yield* Ref.set(w.state, initialWorldState())
})
