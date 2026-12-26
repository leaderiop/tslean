/** The fixture of the builders of a lambda's own frame (T-P2-140), read by two tests: `lambda-builders.test.ts` holds the
 * translator to Node on it, and `lambda-builders-parity-end-to-end.test.ts` the frames of the translator to the front end's. */

export const DIR = "packages/translate/test/fixtures/lambda-builders"
export const REL = `${DIR}/input.ts`

/** The functions of the fixture that are extracted, each with a builder that is rebound. */
export const EXTRACTED = ["insideLambda", "upToEach", "distinctPerRow", "nested", "lastPlusRest", "pairs"]
