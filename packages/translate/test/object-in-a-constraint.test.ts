import { describe, expect, it } from "vitest"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode, type Externals } from "./support/runs-as-node.ts"

/** T-P6-406: `Object.freeze` of a literal keeps the type of its operand, and so does a generic function whose constraint knows a field
 * as `object`. The call is an external; it returns its operand (ECMA-262 §20.1.2.6), and its throw needs a proxy. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/object-in-a-constraint"
const RUN = {
  input: [
    "list", "written", "map", "set", "date", "lists", "mixed", "report", "reportText", "spread", "inList",
    "kept", "keptIndexed", "keptDeep", "keptEither", "keptFrozen",
  ],
}
const EXTERNALS: Externals = { freeze_1bb2e2cb: "pure p0", freeze_889c7a4b: "pure p0" }

describe("`object` in the constraint of a type parameter (T-P6-406)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const modules = program.modules.filter((m) => m.path !== `${DIR}/refused.ts`)
    expect(outcomes.filter((o) => o.status === "refused" && !o.decl.includes("/refused.ts#"))).toEqual([])
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ["input"], RUN, EXTERNALS)
    expect(ran).toHaveLength(16)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD, { times: 1 })
  })
})
