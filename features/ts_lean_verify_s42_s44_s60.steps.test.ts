/** Runner of S42, S44 and S60 of ts_lean_verify.feature, in a file of their own to run beside the others (T-P6-418); see ts_lean_verify.steps.test.ts. */
import { describeFeature, loadFeature } from "@effect-cucumber/vitest"
import { fileURLToPath } from "node:url"
import { verifySteps } from "./step-definitions/VerifySteps.ts"
import { partOf } from "./step-definitions/PartOfFeature.ts"
import { WorldLive } from "./step-definitions/SharedWorldLive.ts"
import { sharedLean } from "../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

const feature = await loadFeature(fileURLToPath(new URL("./ts_lean_verify.feature", import.meta.url)))

describeFeature(partOf(feature, ["S42", "S44", "S60"]), WorldLive, ({ use }) => {
  use(verifySteps)
})
