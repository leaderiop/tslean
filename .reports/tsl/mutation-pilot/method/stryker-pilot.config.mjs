// The pilot's Stryker config (T-P2-99): the committed stryker.config.mjs unchanged, except `ignoreStatic`, which
// TSL_PILOT_IGNORE_STATIC sets: "1" = on (the iterate profile, Phase A), "0" = off (Phases B and C: every static or
// hybrid mutant runs all tests with static activation and a full environment reload, mutant-test-planner.js).
// Never used by a gate; nothing under stryker.config.* or packages/*/src changes.
import base from "../../../../stryker.config.mjs"

const flag = process.env.TSL_PILOT_IGNORE_STATIC
if (flag !== "0" && flag !== "1") throw new Error(`TSL_PILOT_IGNORE_STATIC must be 0 or 1; got "${flag ?? ""}"`)

export default { ...base, ignoreStatic: flag === "1" }
