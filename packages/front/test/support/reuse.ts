/** T-P6-393: whether the tests may answer one extraction with the work of another. They may, unless `TSL_TEST_FRESH=1`.
 *
 * With `TSL_TEST_FRESH=1`, `extractCached` extracts for every caller, and `onKeptChecker` and `onKeptCheckerSync` give every program
 * a checker process of its own. Nothing else changes: the same tests run, and they must give the same answers. This is the run that
 * finds a test that is green only because of what ran before it; T-P6-375 decides when it runs.
 *
 * The switch does not reach what one file keeps for itself (`memoInTests`, a value of a `beforeAll`, a module constant): that is the
 * set-up of the file, and it was computed once before there was anything to reuse. */
export const reuse = (): boolean => process.env.TSL_TEST_FRESH !== "1"
