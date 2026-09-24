/**
 * Runner — REQ-EL-002 (BDD-F02, artifact 04 §4). All scenarios register,
 * including S07/S09 (@oracle:proof, model-level) — the deferral recorded as
 * CCR-EL-002 divergence #2 is closed: their step definitions
 * (TransferSteps.ts) invoke the real `effect-lean check` proof gate.
 */
import { describeFeature, loadFeature } from "@effect-cucumber/vitest"
import { fileURLToPath } from "node:url"
import { transferSteps } from "./step-definitions/TransferSteps.ts"
import { WorldLive } from "./step-definitions/SharedWorldLive.ts"

const feature = await loadFeature(fileURLToPath(new URL("./transfer_invariants.feature", import.meta.url)))

describeFeature(feature, WorldLive, ({ use }) => {
  use(transferSteps)
})
