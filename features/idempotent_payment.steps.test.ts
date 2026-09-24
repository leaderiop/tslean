/**
 * Runner — REQ-EL-001 (BDD-F01, artifact 04 §4). All scenarios register,
 * including the model-oracle scenarios (S03-S05, @oracle:proof) — the
 * deferral recorded as divergence #2 in CCR-EL-002 (§93 pilot's DoD 8) is
 * closed: their step definitions (PaymentSteps.ts) invoke the real
 * `effect-lean check` proof gate, the same live-witness pattern S12
 * (AuthorizationSteps.ts) already used.
 */
import { describeFeature, loadFeature } from "@effect-cucumber/vitest"
import { fileURLToPath } from "node:url"
import { paymentSteps } from "./step-definitions/PaymentSteps.ts"
import { WorldLive } from "./step-definitions/SharedWorldLive.ts"

const feature = await loadFeature(fileURLToPath(new URL("./idempotent_payment.feature", import.meta.url)))

describeFeature(feature, WorldLive, ({ use }) => {
  use(paymentSteps)
})
