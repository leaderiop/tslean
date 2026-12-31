/** Runner of S51 of ts_lean_analyze.feature, in a file of its own to run beside the others (T-P6-418); see ts_lean_analyze.steps.test.ts. */
import { describeFeature, loadFeature } from "@effect-cucumber/vitest"
import { fileURLToPath } from "node:url"
import { afterAll } from "vitest"
import { analyzeSteps, removeAnalyzeScratch } from "./step-definitions/AnalyzeSteps.ts"
import { partOf } from "./step-definitions/PartOfFeature.ts"
import { WorldLive } from "./step-definitions/SharedWorldLive.ts"
import { sharedLean } from "../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const feature = await loadFeature(fileURLToPath(new URL("./ts_lean_analyze.feature", import.meta.url)))

describeFeature(partOf(feature, ["S51"]), WorldLive, ({ use }) => {
  use(analyzeSteps)
})

afterAll(removeAnalyzeScratch)
