// T-P2-102 measurement method (not a gate): the committed mutation-run vitest config (stryker.config.vitest.mjs,
// configOf(TSL_STRYKER_PACKAGE)) with `isolate: true` forced. Selected by stryker-profile.config.mjs when
// TSL_PROFILE_ISOLATE=1. Why: on main, front's dry run under its committed `isolate: false` grows one Stryker worker past
// 14 GB and runs out of heap (README.md, Finding 1), the failure T-P2-68 met in translate and fixed with this
// same switch. Isolation changes how often a file's module graph is loaded, and it may also change which mutants are
// static: without it, module-level caches (extractCached, the `cached ??=` memos) persist across the files of one worker,
// so lowering code can run inside an earlier file's test instead of at collection. The static count under the committed
// `isolate: false` is therefore unmeasured and may be lower than this config's (README.md, row 1); not assumed equal.
import { fileURLToPath } from "node:url"
import { configOf } from "../../../../stryker.config.vitest.mjs"

const base = configOf(process.env.TSL_STRYKER_PACKAGE ?? "")

export default { ...base, root: fileURLToPath(new URL("../../../../", import.meta.url)), test: { ...base.test, isolate: true } }
