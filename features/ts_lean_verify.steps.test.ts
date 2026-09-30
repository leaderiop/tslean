/**
 * Runner — REQ-EL-012 (BDD-F13). Five scenarios register, each running the
 * real `ts-lean verify --project` on a temp project: S41 (a proved property
 * is PROVEN, kernel-checked, about its TS declaration), S42 (a broken proof
 * fails the build, located at the TS line), S43 (a `sorry` is UNPROVEN and
 * fails the audit), S44 (an ill-typed file is refused, exit 2, TSL-E001
 * located, nothing translated), S45 (no proof library: every step passes and
 * nothing is claimed).
 */
import { describeFeature, loadFeature } from "@effect-cucumber/vitest"
import { fileURLToPath } from "node:url"
import { verifySteps } from "./step-definitions/VerifySteps.ts"
import { WorldLive } from "./step-definitions/SharedWorldLive.ts"

const feature = await loadFeature(fileURLToPath(new URL("./ts_lean_verify.feature", import.meta.url)))

describeFeature(feature, WorldLive, ({ use }) => {
  use(verifySteps)
})
