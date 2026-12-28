import { describe, expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode, type Externals } from "./support/runs-as-node.ts"

/** T-P6-334: a literal that holds an empty list is of the type of its place, also below `&&` and in what a callback gives back. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/empty-list-below-an-operator"
const RUN = {
  input: [
    "and", "andSpread", "andList", "andFullList", "andField", "andOfList", "andArgument", "callback", "callbackBlock", "callbackSpread", "callbackLists", "callbackArms", "callbackReturns", "callbackUnderNil", "callbackArgument", "callbackLocal", "callbackDeep", "callbackNested", "callbackNilArm", "callbackAnd", "callbackVariant", "callbackKinds", "callbackFrom", "flatList", "flatRecord", "flatArms",
    "andReplaced", "andReplacedNull", "andTwice", "andInArm", "andListReplaced", "callbackChain", "callbackChainReplaced",
    "callbackNullish", "callbackReturnsNil", "callbackOwnType", "andMap", "orMap",
  ],
}
/** ECMA-262 §23.1.3.13: the elements of a list, and any other value itself; §23.1.2.1. */
const EXTERNALS: Externals = {
  from_9d2cbee3: "TsLean.Array.mapM p1 p0",
  map_1434f3b4: "TsLean.Array.mapM (fun _ => p1 ()) p0",
  flatMap_3997ee54: "do let rs ← TsLean.Array.mapM p1 p0; pure rs.flatten",
  flatMap_9d2cbee3: "TsLean.Array.mapM p1 p0",
}

describe("an empty list below `&&` and in the result of a callback (T-P6-334)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const modules = program.modules.filter((m) => m.path !== `${DIR}/refused.ts`)
    expect(outcomes.filter((o) => o.status === "refused" && !o.decl.includes("/refused.ts#"))).toEqual([])
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ["input"], RUN, EXTERNALS)
    expect(ran).toHaveLength(38)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD, { times: 1 })
  })

  it.each(["andText", "andMaybeText", "andOtherNil", "andBoth"])("%s: a falsy left side that the result holds in another carrier is refused", async (name) => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    expect(translate(program.modules).declarations.get(`v:${DIR}/refused.ts#${name}`)).toMatchObject({ status: "refused", code: "TSL-E500" })
  })
})
