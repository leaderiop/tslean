/**
 * Runner — REQ-EL-013 (BDD-F14). Six scenarios register, each running the real
 * `ts-lean analyze` (and, for S51, `ts-lean verify` and `ts-lean report`) on
 * `fixtures/analyze-claims/`: S46 (a replay-confirmed counterexample is REFUTED,
 * with its witness), S47 (a counterexample the real TypeScript does not
 * reproduce is unconfirmed with its reason, never REFUTED or BOUNDED), S48
 * (every planned query unsat: BOUNDED at the depth), S49 (a solver timeout is
 * unknown, the same function BOUNDED without it), S50 (a reachable model escape
 * is unknown), S51 (`ts-lean report` fails an analyze document whose summary
 * claims a level its replay records do not support, and keeps the re-derived
 * level).
 * The other scenarios of the feature are in the runner files beside this one (T-P6-418).
 */
import { describeFeature, loadFeature } from "@effect-cucumber/vitest"
import { fileURLToPath } from "node:url"
import { afterAll } from "vitest"
import { analyzeSteps, removeAnalyzeScratch } from "./step-definitions/AnalyzeSteps.ts"
import { partOf } from "./step-definitions/PartOfFeature.ts"
import { WorldLive } from "./step-definitions/SharedWorldLive.ts"

const feature = await loadFeature(fileURLToPath(new URL("./ts_lean_analyze.feature", import.meta.url)))

describeFeature(partOf(feature, ["S46", "S47", "S48", "S49", "S50"]), WorldLive, ({ use }) => {
  use(analyzeSteps)
})

afterAll(removeAnalyzeScratch)
