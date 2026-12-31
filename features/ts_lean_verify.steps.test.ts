/**
 * Runner — REQ-EL-012 (BDD-F13). Ten scenarios register, each running the
 * real `ts-lean verify --project` on a temp project: S41 (a proved property
 * is PROVEN, kernel-checked, about its TS declaration), S42 (a broken proof
 * fails the build, located at the TS line), S43 (a `sorry` is UNPROVEN and
 * fails the audit), S44 (an ill-typed file is refused, exit 2, TSL-E001
 * located, nothing translated), S45 (no proof library: every step passes and
 * nothing is claimed). T-P2-17 adds the ADR-EL-010/013 scenarios: S57 (a
 * `for…of` is a Lean `for`, a theorem about it PROVEN by `rfl`), S58 (a
 * `while` is a `TsLean.Loop.run`, its divergence PROVEN), S59 (a `return` out
 * of `finally` refused `TSL-E504`, the loops beside it built), S60 (a
 * hand-written file on the generated tree kept, the translation refused), S61
 * (a proof resting on a declared axiom UNPROVEN, the audit failing).
 * The other scenarios of the feature are in the runner files beside this one (T-P6-418).
 */
import { describeFeature, loadFeature } from "@effect-cucumber/vitest"
import { fileURLToPath } from "node:url"
import { verifySteps } from "./step-definitions/VerifySteps.ts"
import { partOf } from "./step-definitions/PartOfFeature.ts"
import { WorldLive } from "./step-definitions/SharedWorldLive.ts"
import { sharedLean } from "../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

const feature = await loadFeature(fileURLToPath(new URL("./ts_lean_verify.feature", import.meta.url)))

describeFeature(partOf(feature, ["S41"]), WorldLive, ({ use }) => {
  use(verifySteps)
})
