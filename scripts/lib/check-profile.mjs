/**
 * The check profile (T-P4-22, owner decision 2026-12-13: "do not run mutation tests on ci").
 *
 * Mutation testing runs only on the owner's machine: the T-P2-101 runner (systemd timer, H-16 option 2) attests into
 * `mutation-ledger`, and a local `pnpm check` keeps every mutation step and test. On GitHub Actions `pnpm check` runs
 * none of it. Two profiles:
 *
 * - `local` (the default): nothing is skipped.
 * - `ci`: the check-steps in CI_SKIPPED_STEPS are skipped by scripts/run-check.mjs, the test files in
 *   CI_EXCLUDED_TESTS are excluded by vitest.config.ts, and check-step 65 refuses its Stryker modes
 *   (TSL_MUTATION=pr|nightly). Each skip prints one line ending in CI_SKIP_REASON.
 *
 * The profile is TSL_CHECK_PROFILE (`ci` or `local`; .github/workflows/check.yml sets `ci`), or, when it is unset or
 * empty, `ci` exactly when GITHUB_ACTIONS is "true" (GitHub sets it in every job). Any other TSL_CHECK_PROFILE value
 * is an error: refuse, never guess.
 *
 * What is NOT skipped on CI, and why: step 65's consistency check (no Stryker run, seconds); steps 66 and 67 (they read
 * and re-verify the `mutation-ledger` attestations and run no mutant; a CI checkout has no local `mutation-ledger`
 * branch, so 66 reports "no attestation" and 67 "no attestation on mutation-ledger", and both pass); the test files of
 * the mutation tooling that start no Stryker, mutant or enumeration run (tests/mutation-gate.test.ts and
 * tests/mutation-equivalents.test.ts use a fake run over saved reports, and pin TSL_CHECK_PROFILE=local where they
 * drive step 65's scored modes, which the ci profile refuses, as check run 49077103976 showed;
 * tests/stryker-coverage-copy.test.ts evaluates the runner's setup file with stand-in hooks,
 * tests/stryker-lean-skip.test.ts starts vitest and Lean, never Stryker,
 * packages/drt/test/mutation.test.ts is the pure part of the DRT mutants, and packages/translate/test/mutation-*.test.ts
 * are ordinary tests that kill mutants).
 */

export const CI_SKIP_REASON = "skipped on CI (owner decision 2026-12-13)"

/** Check-steps whose work is mutation testing or its cost control: step 68 runs the three mutation-run suites against their budgets (T-P2-104). */
export const CI_SKIPPED_STEPS = Object.freeze(["68-test-time-budget"])

/**
 * Test files that start a Stryker run, a mutant run, a dry run or a mutation enumeration (the audit of T-P4-22). The
 * whole file is excluded on CI, its pure tests included; all of them still run in a local `pnpm check`.
 */
export const CI_EXCLUDED_TESTS = Object.freeze([
  // the last three describes start scripts/drt-mutation.mjs, which builds the oracle once per DRT mutant
  "tests/drt-mutation-post-state.test.ts",
  // enumerate() runs the enumeration worker (Stryker's planner) on packages/tsir
  "tests/mutation-enumerate.test.ts",
  // "real Stryker runs": starts @stryker-mutator/core's bin on a fixture repository
  "tests/mutation-incremental.test.ts",
  // beforeAll: coldRun and seededRerun (Stryker) on the fixture repository
  "tests/mutation-ledger.test.ts",
  // coldRun (Stryker) through the runner on a fixture repository
  "tests/mutation-runner.test.ts",
  // beforeAll: coldRun (Stryker) and the re-confirmation stage
  "tests/mutation-timeouts.test.ts",
])

const PROFILES = ["ci", "local"]

/** The profile of this process's environment: "ci" or "local". Throws on a TSL_CHECK_PROFILE that is neither. */
export function checkProfile(env = process.env) {
  const explicit = env.TSL_CHECK_PROFILE ?? ""
  if (explicit !== "") {
    if (!PROFILES.includes(explicit)) throw new Error(`TSL_CHECK_PROFILE must be unset, "ci" or "local"; got "${explicit}"`)
    return explicit
  }
  return env.GITHUB_ACTIONS === "true" ? "ci" : "local"
}

/** Whether `name` (a check-step module name without .mjs) is skipped under `profile`. */
export const skipsStep = (profile, name) => profile === "ci" && CI_SKIPPED_STEPS.includes(name)

/** The test files vitest excludes under `profile`. */
export const excludedTests = (profile) => (profile === "ci" ? [...CI_EXCLUDED_TESTS] : [])

/** The one line a skipped step or an excluded test file prints. */
export const skipLine = (name) => `${name}: ${CI_SKIP_REASON}`
