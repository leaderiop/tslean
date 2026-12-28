import { describe, expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-426: what a spread gives, at the place of what it spreads into: a list, the arguments of a call, a collection. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/operand-of-a-spread"
const RUN = {
  input: [
    "ofMap", "ofCond", "ofLiteral", "ofNullish", "ofNullishMap", "ofNullishMaps", "atOption", "atUnion", "atNullable", "atOptionalList", "inReturn", "inField", "objectBelow", "ofText", "ofSet", "tuplesStay", "ofEntries", "numberKeys", "sameType", "mapCopy", "mapMore", "mapOver", "mapUnder", "mapTwo", "mapWritten", "mapKinds", "mapOfLists", "setCopy", "argMap", "argLiteral", "argVariant", "argSet", "argText", "argEntries", "argItems", "argOptions", "object", "objectCond", "constant",
  ],
}

describe("the operand of a spread (T-P6-426)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const modules = program.modules.filter((m) => m.path !== `${DIR}/refused.ts`)
    expect(outcomes.filter((o) => o.status === "refused" && !o.decl.includes("/refused.ts#"))).toEqual([])
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ["input"], RUN)
    expect(ran).toHaveLength(39)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD, { times: 1 })
  })

  it("a tuple is no list: the spread of one has no conversion", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const { declarations } = translate(program.modules)
    for (const [name, detail] of [["tupleOperand", "[num, num] → num[]"], ["asConst", "[num, 2] → num[]"]] as const)
      expect(declarations.get(`v:${DIR}/refused.ts#${name}`), name).toMatchObject({ status: "refused", code: "TSL-E512", detail: expect.stringContaining(detail) })
  })
})
