import { describe, expect, it } from "vitest"
import { check, survey } from "../../scripts/record-tsir.mjs"
import { DIRECTORY } from "./recorded-tsir-copy.ts"

/** T-P6-431: in how many shares the recordings are checked. Each is a test file `tests/recorded-tsir-fresh-<number>.test.ts`, to run beside
 * the others; `tests/recorded-tsir-shares.test.ts` holds that each program falls on one of them. */
export const SHARES = 4

/** T-P6-363 (D-33): the translator's tests read recorded TSIR, so this is where a change of the front end is seen by them.
 * Every recording of the share is made again and compared as a whole. */
export function checkShare(number: number): void {
  describe("the recorded TSIR of the translator's tests", () => {
    it(`every recording of share ${number} is what the front end gives now`, { timeout: 600_000 }, async () => {
      const share = { number, of: SHARES }
      const { problems, recordings } = await check(DIRECTORY, undefined, share)
      expect(problems, problems.join("\n")).toEqual([])
      expect(recordings).toBe(survey(DIRECTORY, undefined, share).wanted.size)
      expect(recordings).toBeGreaterThan(0)
    })
  })
}
