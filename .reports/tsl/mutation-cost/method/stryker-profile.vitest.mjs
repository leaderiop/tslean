// T-P2-102 measurement method (not a gate): the committed mutation-run vitest config (stryker.config.vitest.mjs,
// configOf(TSL_STRYKER_PACKAGE)) with `isolate: true` forced. Selected by stryker-profile.config.mjs when
// TSL_PROFILE_ISOLATE=1. Why: on main, front's dry run under its committed `isolate: false` grows one Stryker worker past
// 14 GB and runs out of heap (README.md, "Front's dry run"), the failure T-P2-68 met in translate and fixed with this
// same switch. Isolation changes how often a file's module graph is loaded, not which tests cover which mutant.
import { fileURLToPath } from "node:url"
import { configOf } from "../../../../stryker.config.vitest.mjs"

const base = configOf(process.env.TSL_STRYKER_PACKAGE ?? "")

export default { ...base, root: fileURLToPath(new URL("../../../../", import.meta.url)), test: { ...base.test, isolate: true } }
