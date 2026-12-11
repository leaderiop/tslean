// The fixture repository's Stryker config (tests/mutation-incremental.test.ts): the shape of the repository's
// stryker.config.mjs (vitest runner, perTest coverage, the package's full mutate scope, reports under .reports/tmp),
// scaled to one package of one file. Its `incremental` option goes through the exactness wrapper, which the test names
// in TSL_INCREMENTAL_MODULE (the repository's scripts/mutation-incremental.mjs), exactly as stryker.config.mjs does;
// DEMO_RAW=1 bypasses it (Stryker's own incremental mode over whatever seed is there), to show the stale reuse the
// wrapper prevents.
import path from "node:path"
import { fileURLToPath } from "node:url"

const { incrementalOption } = await import(process.env.TSL_INCREMENTAL_MODULE)
const root = path.dirname(fileURLToPath(import.meta.url))

export default {
  testRunner: "vitest",
  plugins: ["@stryker-mutator/vitest-runner"],
  vitest: { configFile: "vitest.config.mjs" },
  mutate: ["packages/demo/src/**/*.ts", "!packages/demo/src/**/*.d.ts"],
  coverageAnalysis: "perTest",
  incremental: process.env.DEMO_RAW === "1" ? process.env.TSL_STRYKER_INCREMENTAL === "1" : incrementalOption({ root, pkg: "demo", narrowed: [] }),
  incrementalFile: ".reports/tmp/stryker/demo/incremental.json",
  tempDirName: ".reports/tmp/stryker/demo/sandbox",
  cleanTempDir: true,
  concurrency: 2,
  timeoutMS: 30_000,
  thresholds: { high: 90, low: 80, break: null },
  reporters: ["json", "clear-text"],
  jsonReporter: { fileName: ".reports/tmp/stryker/demo/mutation.json" },
}
