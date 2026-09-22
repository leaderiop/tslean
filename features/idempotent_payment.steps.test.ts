/**
 * Runner — REQ-EL-001 (BDD-F01, artifact 04 §4). All scenarios register;
 * the model-oracle scenarios (S03–S05, @oracle:proof) carry @skip until the
 * extractor lands — the lib's designed deferral mechanism, recorded as
 * divergence #2 in CCR-EL-002 and in the DoD standing-gaps table.
 */
import { describeFeature, loadFeature } from "@effect-cucumber/vitest"
import { fileURLToPath } from "node:url"
import { paymentSteps } from "./step-definitions/PaymentSteps.ts"
import { WorldLive } from "./step-definitions/SharedWorldLive.ts"

const feature = await loadFeature(fileURLToPath(new URL("./idempotent_payment.feature", import.meta.url)))

describeFeature(feature, WorldLive, ({ use }) => {
  use(paymentSteps)
})
