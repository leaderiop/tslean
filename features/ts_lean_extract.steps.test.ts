/**
 * Runner — REQ-EL-011 (BDD-F12). Four scenarios register: S37 (clean
 * extract, exit 0 + stable summary line + TSIR artifact), S38/S39 (the
 * project-refusal contract, pinned at today's recorded-gap behavior —
 * GAP-EXTRACT-PROJECT-ERRORS), S40 (a renamed Effect import recognized
 * through origin: reaches the registered block owner, refusing later in the
 * gen lowering, never with E251/E213).
 */
import { describeFeature, loadFeature } from "@effect-cucumber/vitest"
import { fileURLToPath } from "node:url"
import { extractSteps } from "./step-definitions/ExtractSteps.ts"
import { WorldLive } from "./step-definitions/SharedWorldLive.ts"

const feature = await loadFeature(fileURLToPath(new URL("./ts_lean_extract.feature", import.meta.url)))

describeFeature(feature, WorldLive, ({ use }) => {
  use(extractSteps)
})
