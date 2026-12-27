import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-406: beside `Object.freeze({ us })`, which is admitted, what stays refused and what Node does there.
 * `packages/translate/test/object-in-a-constraint.test.ts` runs what is admitted, `call-flows.test.ts` has the relation itself. */

const DIR = "packages/translate/test/fixtures/object-in-a-constraint"
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

/** The refused functions: the code, and what Node returns for a list of one text. */
const REFUSED: Readonly<Record<string, readonly [string, unknown]>> = {
  parameter: ["TSL-E305", 1], parameterField: ["TSL-E305", 1], shape: ["TSL-E217", undefined],
  field: ["TSL-E314", TypeError], innerFrozen: ["TSL-E313", TypeError], innerNamed: ["TSL-E313", TypeError],
  shared: ["TSL-E313", 2], sharedBack: ["TSL-E313", 2], below: ["TSL-E313", 2], sharedMap: ["TSL-E313", 1], sharedDate: ["TSL-E313", 5],
}

describe("beside a frozen literal (T-P6-406)", () => {
  const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))

  it.each(Object.entries(REFUSED))("%s is refused", async (name, [code, value]) => {
    const { outcomes } = await extracted()
    expect(outcomes.find((o) => o.decl === `v:${DIR}/refused.ts#${name}`)!.codes).toEqual([code])
    const run = ((await import(pathToFileURL(join(ROOT, DIR, "refused.ts")).href)) as Record<string, (us: readonly string[]) => unknown>)[name]!
    if (value === TypeError) expect(() => run(["a"])).toThrow(TypeError)
    else expect(run(["a"])).toBe(value)
  })

  it("no other function is refused, but the instance of `copied` that `shape` calls", async () => {
    const { outcomes } = await extracted()
    const refused = outcomes.filter((o) => o.status === "refused").map((o) => o.decl)
    expect(refused.sort()).toEqual([...Object.keys(REFUSED), "copied__roarr(str)"].map((name) => `v:${DIR}/refused.ts#${name}`).sort())
  })
})
