import { describe, expect, it } from "vitest"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode, type Externals } from "./support/runs-as-node.ts"

/** T-P6-386: a literal that holds an empty list, as the argument of a built-in. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/empty-list-as-an-argument"
const RUN = {
  input: [
    "push", "pushTwo", "pushSpread", "unshift", "mapSet", "pushList", "nested", "either", "variant", "map", "parenthesized", "fill", "concat", "concatList", "newMap", "newMapWritten", "callback", "callbackSpread", "flatCallback", "flatCallbackLists", "flatCallbackReturns", "concatVariant", "newMapOfMaps", "concatRows", "flatCallbackEveryWay",
  ],
}
/** ECMA-262 §23.1.3.7: each element of the list is the value; §23.1.3.2 and §23.1.3.13: the elements of a list, and any other
 * value itself. */
const EXTERNALS: Externals = {
  fill_c2fa8204: "pure (p0.map (fun _ => p1))",
  concat_c2fa8204: "pure (p0 ++ [p1])",
  concat_8984947c: "pure (p0 ++ p1 ++ [p2])",
  flatMap_1999a35f: "do let rs ← TsLean.Array.mapM p1 p0; pure rs.flatten",
  flatMap_6d701116: "TsLean.Array.mapM p1 p0",
}

describe("a literal with an empty list as an argument (T-P6-386)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const modules = program.modules.filter((m) => m.path !== `${DIR}/refused.ts`)
    expect(outcomes.filter((o) => o.status === "refused" && !o.decl.includes("/refused.ts#"))).toEqual([])
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ["input"], RUN, EXTERNALS)
    expect(ran).toHaveLength(25)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD, { times: 1 })
  })
})
