// T-P2-102 measurement method (not a gate): the mutation run's vitest config for TSL_STRYKER_PACKAGE
// (stryker.config.vitest.mjs, unchanged) with the timing reporter added. TSL_PROFILE_CPU=<dir> also runs the files in
// forked workers with --cpu-prof (one V8 CPU profile per worker into <dir>), for cpuprofile-summary.mjs.
// TSL_PROFILE_ISOLATE=1 forces `isolate: true`, as stryker-profile.vitest.mjs does for the measured front run.
//
//   TSL_PROFILE_OUT=<dir> TSL_STRYKER_PACKAGE=<pkg> npx vitest run --config .reports/tsl/mutation-cost/method/vitest-profile.config.mjs
import path from "node:path"
import { fileURLToPath } from "node:url"
import { configOf } from "../../../../stryker.config.vitest.mjs"

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url))
const base = configOf(process.env.TSL_STRYKER_PACKAGE ?? "")
const cpu = process.env.TSL_PROFILE_CPU ?? ""

export default {
  ...base,
  root: ROOT,
  test: {
    ...base.test,
    // per-file import times (vitest collects none unless a limit is set)
    experimental: { ...base.test.experimental, importDurations: { limit: 100_000 } },
    reporters: ["default", fileURLToPath(new URL("./vitest-timing-reporter.mjs", import.meta.url))],
    ...(process.env.TSL_PROFILE_ISOLATE === "1" ? { isolate: true } : {}),
    ...(cpu === "" ? {} : { pool: "forks", execArgv: ["--cpu-prof", `--cpu-prof-dir=${path.resolve(cpu)}`] }),
  },
}
