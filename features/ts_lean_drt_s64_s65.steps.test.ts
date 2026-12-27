/** Runner of S64 and S65 of ts_lean_drt.feature, in a file of their own to run beside the others (T-P6-418); see ts_lean_drt.steps.test.ts. */
import { describeFeature, loadFeature } from "@effect-cucumber/vitest"
import { fileURLToPath } from "node:url"
import { afterAll } from "vitest"
import { drtSteps, removeDrtScratch } from "./step-definitions/DrtSteps.ts"
import { partOf } from "./step-definitions/PartOfFeature.ts"
import { WorldLive } from "./step-definitions/SharedWorldLive.ts"

const feature = await loadFeature(fileURLToPath(new URL("./ts_lean_drt.feature", import.meta.url)))

describeFeature(partOf(feature, ["S64", "S65"]), WorldLive, ({ use }) => {
  use(drtSteps)
})

afterAll(removeDrtScratch)
