/**
 * Runner — REQ-EL-003 (BDD-F03, Use Case C). All four scenarios register:
 * S10 (Examples-table outline), S11 (typed denial + no side effect),
 * S12 (the universal proof obligation — discharged by the proof gate, DoD 8),
 * S13 (revocation denies the next attempt).
 */
import { describeFeature, loadFeature } from "@effect-cucumber/vitest"
import { fileURLToPath } from "node:url"
import { authorizationSteps } from "./step-definitions/AuthorizationSteps.ts"
import { WorldLive } from "./step-definitions/SharedWorldLive.ts"

const feature = await loadFeature(fileURLToPath(new URL("./authorization.feature", import.meta.url)))

describeFeature(feature, WorldLive, ({ use }) => {
  use(authorizationSteps)
})
