// T-P2-102 measurement method (not a gate): the committed mutation config (stryker.config.mjs) unchanged, plus the
// profile reporter. Run from the repository root; TSL_STRYKER_CONCURRENCY and TSL_STRYKER_MUTATE apply as usual.
// TSL_PROFILE_DRYRUN_MINUTES raises the dry-run timeout only (it changes no mutant's plan or budget): front's
// single-worker instrumented dry run can exceed the committed 30 minutes, and the profile records by how much.
// TSL_PROFILE_DISABLE_BAIL=1 sets Stryker's disableBail: every covering test of a mutant runs even after one fails,
// so a killed mutant costs what a survivor costs, which is what the model in analyse.mjs predicts.
// TSL_PROFILE_ISOLATE=1 runs the vitest config through stryker-profile.vitest.mjs (`isolate: true`; it says why).
import { fileURLToPath } from "node:url"
import base from "../../../../stryker.config.mjs"

const reporter = fileURLToPath(new URL("./stryker-profile-reporter.mjs", import.meta.url))

const dryRunTimeoutMinutes = Number(process.env.TSL_PROFILE_DRYRUN_MINUTES ?? base.dryRunTimeoutMinutes)

const disableBail = process.env.TSL_PROFILE_DISABLE_BAIL === "1"
const vitest = process.env.TSL_PROFILE_ISOLATE === "1" ? { ...base.vitest, configFile: ".reports/tsl/mutation-cost/method/stryker-profile.vitest.mjs" } : base.vitest

export default { ...base, vitest, dryRunTimeoutMinutes, disableBail, plugins: [...base.plugins, reporter], reporters: [...base.reporters, "tsl-profile"] }
