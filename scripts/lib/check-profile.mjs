/**
 * The check profile (T-P4-22, owner decision 2026-12-13: "do not run mutation tests on ci").
 *
 * Mutation testing runs only on the owner's machine: the T-P2-101 runner (systemd timer, H-16 option 2) attests into
 * `mutation-ledger`, and a local `pnpm check` keeps every mutation step and test. On GitHub Actions `pnpm check` runs
 * none of it. While MUTATION_DEFERRED is true (D-21 item 6, T-TRK-46) a local run starts none of it by default either.
 *
 * - `local`: nothing is skipped. The default outside CI once the deferral ends; until then it has to be asked for.
 * - `ci`: the check-steps in CI_SKIPPED_STEPS are skipped by scripts/run-check.mjs, the test files in
 *   CI_EXCLUDED_TESTS (and, while MUTATION_DEFERRED is true, DEFERRED_EXCLUDED_TESTS) are excluded by vitest.config.ts, and check-step 65 refuses its Stryker modes
 *   (TSL_MUTATION=pr|nightly). Each skip prints one line ending in CI_SKIP_REASON.
 * - `deferred` (the default outside CI while MUTATION_DEFERRED is true; not a TSL_CHECK_PROFILE value): skips, excludes
 *   and refuses exactly what `ci` does. Each skip prints one line ending in DEFERRED_SKIP_REASON.
 *
 * DEFERRED_EXCLUDED_TESTS (T-P6-117) are left out for the deferral alone, under `ci` as well as `deferred`, and their
 * line names D-21 in both. They run again in every profile once MUTATION_DEFERRED is false.
 *
 * The profile is TSL_CHECK_PROFILE (`ci` or `local`; .github/workflows/check.yml sets `ci`), or, when it is unset or
 * empty, `ci` exactly when GITHUB_ACTIONS is "true" (GitHub sets it in every job), else the default above. Any other
 * TSL_CHECK_PROFILE value is an error: refuse, never guess.
 *
 * What is NOT skipped on CI, and why: step 65's consistency check (no Stryker run, seconds); steps 66 and 67 (they read
 * and re-verify the `mutation-ledger` attestations and run no mutant; a CI checkout has no local `mutation-ledger`
 * branch, so 66 reports "no attestation" and 67 "no attestation on mutation-ledger", and both pass); the test files of
 * the mutation tooling that start no Stryker, mutant or enumeration run (tests/mutation-gate.test.ts, once the
 * deferral ends, and tests/mutation-equivalents.test.ts use a fake run over saved reports, and pin TSL_CHECK_PROFILE=local where they
 * drive step 65's scored modes, which the ci profile refuses, as check run 49077103976 showed;
 * tests/stryker-coverage-copy.test.ts evaluates the runner's setup file with stand-in hooks,
 * tests/stryker-lean-skip.test.ts starts vitest and Lean, never Stryker,
 * packages/drt/test/mutation.test.ts is the pure part of the DRT mutants, and packages/translate/test/mutation-*.test.ts
 * are ordinary tests that kill mutants).
 */

/**
 * Mutation testing is deferred (D-21, .tasks/decisions/D-21-defer-mutation-runs.md). Ending the deferral means setting
 * this to false: an unset TSL_CHECK_PROFILE is then `local` again.
 */
export const MUTATION_DEFERRED = true

export const CI_SKIP_REASON = "skipped on CI (owner decision 2026-12-13)"
export const DEFERRED_SKIP_REASON = "skipped while mutation testing is deferred (D-21; TSL_CHECK_PROFILE=local runs it)"

/** Check-steps whose work is mutation testing or its cost control: step 68 runs the three mutation-run suites against their budgets (T-P2-104). */
export const CI_SKIPPED_STEPS = Object.freeze(["68-test-time-budget"])

/**
 * Test files that start a Stryker run, a mutant run, a dry run or a mutation enumeration (the audit of T-P4-22). The
 * whole file is excluded on CI and while mutation is deferred, its pure tests included; all of them run under `local`.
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

/**
 * Test files of the paused mutation gate that start no Stryker run but are slow in a loaded full check (T-P6-117, D-21 item 7).
 * Excluded under every profile but `local`, only while mutation is deferred. Check-steps 65 to 67 still run.
 */
export const DEFERRED_EXCLUDED_TESTS = Object.freeze([
  // drives steps 65 and 67 over many git fixture repositories: 997.6 s in the overloaded check of wf136-train-4 (15 s alone)
  "tests/mutation-gate.test.ts",
])

const PROFILES = ["ci", "local"]

/** The profile of this process's environment: "ci", "local" or "deferred". Throws on a TSL_CHECK_PROFILE that is neither "ci" nor "local". */
export function checkProfile(env = process.env, mutationDeferred = MUTATION_DEFERRED) {
  const explicit = env.TSL_CHECK_PROFILE ?? ""
  if (explicit !== "") {
    if (!PROFILES.includes(explicit)) throw new Error(`TSL_CHECK_PROFILE must be unset, "ci" or "local"; got "${explicit}"`)
    return explicit
  }
  if (env.GITHUB_ACTIONS === "true") return "ci"
  return mutationDeferred ? "deferred" : "local"
}

/** Whether `profile` runs no mutation testing. */
export const skipsMutation = (profile) => profile !== "local"

/** Whether `name` (a check-step module name without .mjs) is skipped under `profile`. */
export const skipsStep = (profile, name) => skipsMutation(profile) && CI_SKIPPED_STEPS.includes(name)

/** The test files vitest excludes under `profile`. */
export const excludedTests = (profile, mutationDeferred = MUTATION_DEFERRED) =>
  skipsMutation(profile) ? [...CI_EXCLUDED_TESTS, ...(mutationDeferred ? DEFERRED_EXCLUDED_TESTS : [])] : []

/** The one line a skipped step or an excluded test file prints under `profile`. */
export const skipLine = (name, profile = "ci") =>
  `${name}: ${profile === "deferred" || DEFERRED_EXCLUDED_TESTS.includes(name) ? DEFERRED_SKIP_REASON : CI_SKIP_REASON}`
