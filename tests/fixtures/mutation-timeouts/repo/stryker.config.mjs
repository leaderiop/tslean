// The fixture repository's Stryker config (tests/mutation-timeouts.test.ts): the shape of the repository's
// stryker.config.mjs (vitest runner, perTest coverage, the package's full mutate scope, reports under .reports/tmp),
// scaled to one package of one file, with a 1 s timeoutMS so a mutant that never settles a promise is a time-based
// Timeout within seconds. The test copies this directory into a throwaway git repository.
export default {
  testRunner: "vitest",
  plugins: ["@stryker-mutator/vitest-runner"],
  vitest: { configFile: "vitest.config.mjs" },
  mutate: ["packages/demo/src/**/*.ts", "!packages/demo/src/**/*.d.ts"],
  coverageAnalysis: "perTest",
  incremental: false,
  incrementalFile: ".reports/tmp/stryker/demo/incremental.json",
  tempDirName: ".reports/tmp/stryker/demo/sandbox",
  cleanTempDir: true,
  concurrency: 2,
  timeoutMS: 1_000,
  timeoutFactor: 1.5,
  thresholds: { high: 90, low: 80, break: null },
  reporters: ["json"],
  jsonReporter: { fileName: ".reports/tmp/stryker/demo/mutation.json" },
}
