import { describe, expect, it } from "vitest"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-396: the flow of the entries into the map that is built is judged as any other.
 * `packages/translate/test/map-of-converted-values.test.ts` runs what is admitted. */

const DIR = "packages/translate/test/fixtures/map-of-converted-values"
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
/** The refused functions: the code, and a part of the message. */
const REFUSED: Readonly<Record<string, readonly [string, string]>> = {
  excess: ["TSL-E305", "widening of l:from to readonly [string, Wide][] reads `[].[].s`"],
  list: ["TSL-E305", "into its parameter type [string, Len] at `[].[]`: the value there is an array"],
  listCopy: ["TSL-E305", "into its parameter type [string, Len] at `[].[]`: the value there is an array"],
  shared: ["TSL-E314", "`c.z` is assigned in place"],
}

describe("map of converted values (T-P6-396)", () => {
  const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))

  it.each(Object.entries(REFUSED))("%s is refused", async (name, [code, message]) => {
    const { program, outcomes } = await extracted()
    expect(outcomes.find((o) => o.decl === `v:${DIR}/refused.ts#${name}`)!.codes).toEqual([code])
    expect(program.diagnostics.filter((d) => d.code === code && d.message.includes(message)), message).not.toEqual([])
  })

  it("nothing else is refused", async () => {
    const { outcomes } = await extracted()
    expect(outcomes.filter((o) => o.status === "refused").map((o) => o.decl).sort()).toEqual(Object.keys(REFUSED).map((name) => `v:${DIR}/refused.ts#${name}`).sort())
  })
})
