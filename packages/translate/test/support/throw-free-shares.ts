import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { type RecordedProgram, compareThrowFree, dependsOnTheLoad, judge, notCompared, recordedPrograms } from "./throw-free.ts"
import { unexplained } from "./throw-rules.ts"

/** T-P6-573: in how many shares the whole comparison runs. Each is a test file `packages/translate/test/throw-free-programs-<number>.test.ts`. */
export const SHARES = 6

export const OPTIONS = { seed: 573, cases: 5 }

/** The whole runs where no test may use the work of another (`TSL_TEST_FRESH=1`): in the daily complete run of main, and in the check
 * `throw-free` of the gate. Everywhere else a share compares one small program. The number of tests is the same in both, since the daily run compares
 * it with the record of the file. */
const isWhole = (): boolean => process.env.TSL_TEST_FRESH === "1"

const SMALL = { least: 5, most: 30 }

/** The first program of the share with a few functions that say they throw nothing. */
function* small(share: { readonly number: number; readonly of: number }): Generator<RecordedProgram> {
  for (const program of recordedPrograms(share)) {
    const count = program.modules.flatMap((m) => m.functions).filter((fn) => fn.throws === null && fn.exported).length
    if (count >= SMALL.least && count <= SMALL.most) return yield program
  }
}

export function compareShare(number: number): void {
  describe("T-P6-573: the functions of the recorded programs that say they throw nothing", () => {
    beforeAll(() => void vi.stubEnv("TZ", "UTC"))
    afterAll(() => void vi.unstubAllEnvs())

    it(`share ${number}: where Node throws, the model fails, and no value differs`, { timeout: 3_600_000 }, async () => {
      const listed = notCompared()
      const share = { number, of: SHARES }
      const [wrong, done]: [string[], Set<string>] = [[], new Set()]
      for (const { modules } of isWhole() ? recordedPrograms(share) : small(share)) {
        wrong.push(...unexplained(modules).map((call) => `NO RULE  ${call}: say in test/support/throw-rules.ts why it throws nothing`))
        for (const row of await compareThrowFree(modules, { ...OPTIONS, patient: (id) => listed[id] === undefined }, done)) {
          const { wrong: found, gone } = judge(row, listed[row.id])
          wrong.push(...found)
          if (gone && !dependsOnTheLoad(listed[row.id]!)) wrong.push(`COMPARED BY NOW  ${row.id}: node --experimental-strip-types scripts/throw-free.mjs --write takes it off the list`)
        }
      }
      expect(wrong, wrong.join("\n")).toEqual([])
      expect(done.size).toBeGreaterThan(0)
    })
  })
}
