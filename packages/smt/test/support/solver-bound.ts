// T-TRK-22, T-TRK-26: the solver bound of every smt test that runs a real Z3 solve or re-solve.
//
// The solver's own bound (Z3 `(set-option :timeout)`, wall-clock), not vitest's per-test timeout, decides
// such a test at high load. `solveQueries`, `replayCounterexample`'s block-and-re-solve rounds and
// `runCheck` default to 5000 ms per solver call. T-TRK-22 measured the slowest call it found
// (`solveQueries` of the replay-inputs NaN test) at 2.1 to 2.6 s at idle (load average 14 to 15, 3 runs);
// at a load average of 178 to 222 that call passed 5000 ms, Z3 answered `unknown` and the test failed
// 3 of 3 although it passes alone. 30_000 ms gives each call six times the default.
//
// It is a bound, not a retry: no test retries on `unknown`, so an `unknown` that persists at
// SOLVER_TIMEOUT_MS still fails the test's own assertion. Never raise it to hide a verdict.
export const SOLVER_TIMEOUT_MS = 30_000

// The per-test vitest timeout of a test that makes solver calls. Rule: the vitest timeout must exceed
// SOLVER_TIMEOUT_MS times the number of solver calls the test makes at worst (the bound is per solver
// call, not per test: one `solveQueries` can run havoc, exact and localization calls, one re-solving
// replay up to REFINE_ROUNDS calls). A default of 30_000 ms, as the unit project had, is
// NOT enough for a 30_000 ms bound: vitest's timeout would fire first and hide the `unknown`. The default is 120_000 now
// (vitest.config.ts TIMEOUTS), and these tests keep a bound of their own, so that no change of it reaches them.
// 120_000 is 4 times the bound (spec + no-fail + two localization re-runs). A literal, not
// `4 * SOLVER_TIMEOUT_MS`: lowering the bound for a mutation run (SOLVER_TIMEOUT_MS = 1) must leave vitest's
// timeout alone, so the test fails on its own `unknown` assertion, not on a 4 ms vitest timeout.
// A test whose worst chain exceeds 4 calls keeps its own larger timeout (180_000 in cli's smt-differential).
export const SOLVER_TEST_TIMEOUT_MS = 120_000
