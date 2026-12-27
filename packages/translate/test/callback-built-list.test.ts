import { describe, expect, it } from "vitest"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode, type Externals } from "./support/runs-as-node.ts"

/** T-P6-344: what a call of the library builds of what the program writes in its arguments has the keys that Node gives it. The front
 * end refused each of these flows into records with no tag (TSL-E305), as if the key might hold no value. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/callback-built-list"
const RUN = {
  input: [
    "map", "mapIndex", "mapAnnotated", "mapBlock", "mapOptional", "mapBelow", "mapNested", "mapSpread", "mapArm", "filter", "mapFilter", "slice", "sorted", "concat", "flat",
    "entries", "entriesMapped", "entriesCopied", "entriesInKey", "named",
  ],
  externals: ["flatMapLists", "flatMapOnes", "fromCallback", "fromList", "ofOnes", "withOne", "concatOnes", "frozenOnes", "sealedOne", "flatDepth"],
}
/** ECMA-262 §20.1.2.6, §20.1.2.22, §23.1.3.13, §23.1.2.1, §23.1.2.3, §23.1.3.39 (an index inside the list) and §23.1.3.2. */
const EXTERNALS: Externals = {
  flatMap_700f6b0e: "TsLean.Array.flatMapM p1 p0",
  flatMap_f0a9d75e: "TsLean.Array.mapM p1 p0",
  from_f0a9d75e: "TsLean.Array.mapM p1 p0",
  from_4681e52f: "pure p0",
  of_3a136383: "pure [p0, p1]",
  with_c290a91d: "pure (match p1 with | .int i => p0.set i.toNat p2 | _ => p0)",
  flat_74a0d636: "pure p0.flatten",
  freeze_4681e52f: "pure p0",
  seal_889c7a4b: "pure p0",
  concat_8984947c: "pure (p0 ++ p1 ++ [p2])",
}

describe("what a library call builds of what is written in it (T-P6-344)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const modules = program.modules.filter((m) => m.path !== `${DIR}/refused.ts`)
    expect(outcomes.filter((o) => o.status === "refused" && !o.decl.includes("/refused.ts#"))).toEqual([])
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ["shared", "input", "externals"], RUN, EXTERNALS)
    expect(ran).toHaveLength(30)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD, { times: 1 })
  })
})
