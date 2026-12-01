/**
 * Runner — REQ-EL-011 (BDD-F12). Nine scenarios register: S37 (clean
 * extract, exit 0 + stable summary line + TSIR artifact), S38/S39 (the
 * project-refusal contract: exit 2 with a located TSL-E001/TSL-E002;
 * GAP-EXTRACT-PROJECT-ERRORS closed by T-P2-43), S40 (a renamed Effect import recognized
 * through origin: reaches the registered block owner, refusing later in the
 * gen lowering, never with E251/E213). S52..S56 (T-P3-09) are the Tier-1
 * ownership refusals of ADR-EL-012 (EL-BEH-004): an observable interior
 * assignment (TSL-E314), a captured-counter callback (TSL-E302), record
 * identity and membership (TSL-E303/E304), inexact reflection (TSL-E305),
 * a reflected realm operation (TSL-E310), and the six realm assumptions
 * stated verbatim in the written TSIR.
 */
import { describeFeature, loadFeature } from "@effect-cucumber/vitest"
import { fileURLToPath } from "node:url"
import { extractSteps } from "./step-definitions/ExtractSteps.ts"
import { WorldLive } from "./step-definitions/SharedWorldLive.ts"

const feature = await loadFeature(fileURLToPath(new URL("./ts_lean_extract.feature", import.meta.url)))

describeFeature(feature, WorldLive, ({ use }) => {
  use(extractSteps)
})
