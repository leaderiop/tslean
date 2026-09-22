/**
 * Runner — REQ-EL-002 (BDD-F02, artifact 04 §4). All scenarios register;
 * S07/S09 (@oracle:proof, model-level) carry @skip until the extractor
 * lands — CCR-EL-002 divergence #2, DoD standing gap.
 */
import { describeFeature, loadFeature } from "@effect-cucumber/vitest"
import { fileURLToPath } from "node:url"
import { transferSteps } from "./step-definitions/TransferSteps.ts"
import { WorldLive } from "./step-definitions/SharedWorldLive.ts"

const feature = await loadFeature(fileURLToPath(new URL("./transfer_invariants.feature", import.meta.url)))

describeFeature(feature, WorldLive, ({ use }) => {
  use(transferSteps)
})
