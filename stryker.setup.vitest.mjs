// Setup file of the mutation run (stryker.config.vitest.mjs, T-P2-68): reports the source-text tests skipped.
//
// The list (SOURCE_TEXT_TESTS, the exact full names "describe > … > test") arrives in TSL_STRYKER_SKIP_TESTS as a
// JSON array. It is not a `testNamePattern`: vitest copies a config's own `testNamePattern` into its global override,
// which outranks the per-run pattern Stryker sets on the project to run only the tests that cover a mutant. With one,
// every mutant run executed every test of each covering file, far past the time budget Stryker derives from the
// covering tests alone, and the run reported Timeout (a detection) for mutants no test kills.
import { beforeEach } from "vitest"

export const SKIP_TESTS_ENV = "TSL_STRYKER_SKIP_TESTS"

const names = new Set(JSON.parse(process.env[SKIP_TESTS_ENV] || "[]"))

beforeEach((context) => {
  if (names.has(context.task.fullTestName)) context.skip(`${SKIP_TESTS_ENV}: reads the package's own source text`)
})
