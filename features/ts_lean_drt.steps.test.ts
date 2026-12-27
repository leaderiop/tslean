/**
 * Runner — REQ-EL-014 (BDD-F15). Four scenarios register, each running the real
 * `ts-lean drt` on one corpus declaration against the corpus `tsl-oracle`, or
 * against an oracle in front of it that changes that declaration's answers:
 * S62 (agreement passes; the report states its seed, case count, TSIR and blind
 * spots, and is byte-identical when re-run), S63 (a wrong result is a confirmed,
 * shrunk divergence that its replay command reproduces), S64 (a model failure is
 * outside the model, counted, never a pass, and a rise above the pin fails the
 * gate), S65 (a protocol violation is a harness failure).
 * The other scenarios of the feature are in the runner files beside this one (T-P6-418).
 */
import { describeFeature, loadFeature } from "@effect-cucumber/vitest"
import { fileURLToPath } from "node:url"
import { afterAll } from "vitest"
import { drtSteps, removeDrtScratch } from "./step-definitions/DrtSteps.ts"
import { partOf } from "./step-definitions/PartOfFeature.ts"
import { WorldLive } from "./step-definitions/SharedWorldLive.ts"

const feature = await loadFeature(fileURLToPath(new URL("./ts_lean_drt.feature", import.meta.url)))

describeFeature(partOf(feature, ["S62", "S63"]), WorldLive, ({ use }) => {
  use(drtSteps)
})

afterAll(removeDrtScratch)
