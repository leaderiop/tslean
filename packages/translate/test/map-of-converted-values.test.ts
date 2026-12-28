import { describe, expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-396: what `new Map` is given lands at the entries of the map it builds, and is converted there. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/map-of-converted-values"
const RUN = {
  input: [
    "entries", "copy", "numberKeys", "booleanKeys", "present", "wider", "variant", "variantCopy", "nil", "nilCopy", "lists", "written", "literalValues", "literalKeys", "literalUnion", "sameKeys", "apart",
  ],
}

describe("`new Map` of values of another type (T-P6-396)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const modules = program.modules.filter((m) => m.path !== `${DIR}/refused.ts`)
    expect(outcomes.filter((o) => o.status === "refused" && !o.decl.includes("/refused.ts#"))).toEqual([])
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ["input"], RUN)
    expect(ran).toHaveLength(17)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD, { times: 1 })
  })

  it("a map whose records may have a key that the new value type would read has no conversion", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    expect(translate(program.modules).declarations.get(`v:${DIR}/refused.ts#excessCopy`)).toMatchObject({ status: "refused", code: "TSL-E512" })
  })
})
