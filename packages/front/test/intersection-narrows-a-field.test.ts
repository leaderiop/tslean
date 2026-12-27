import { describe, expect, it } from "vitest"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-438: where two members of an intersection have a field of different types, the narrower field holds.
 * `packages/translate/test/intersection-narrows-a-field.test.ts` runs what is admitted. */

const DIR = "packages/translate/test/fixtures/intersection-narrows-a-field"
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const REFUSED = { never: "x", overlap: "k", freer: "o", records: "r" }

describe("an intersection that narrows a field (T-P6-438)", () => {
  const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))

  it.each(Object.entries(REFUSED))("%s is refused: neither field of `%s` holds the other", async (name, field) => {
    const { program, outcomes } = await extracted()
    expect(outcomes.find((o) => o.decl === `v:${DIR}/refused.ts#${name}`)!.codes).toEqual(["TSL-E108"])
    expect(program.diagnostics.filter((d) => d.code === "TSL-E108" && d.message.endsWith(`conflicting types for property ${field}`))).not.toEqual([])
  })

  it("nothing else is refused", async () => {
    const { outcomes } = await extracted()
    expect(outcomes.filter((o) => o.status === "refused").map((o) => o.decl).sort()).toEqual(Object.keys(REFUSED).map((name) => `v:${DIR}/refused.ts#${name}`).sort())
  })
})
