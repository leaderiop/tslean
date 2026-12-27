import { describe, expect, it } from "vitest"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode, type Externals } from "./support/runs-as-node.ts"

/** T-P6-299: a builder that is frozen, sealed or closed to new properties as it leaves the function is the value it was. The three
 * calls are externals; each returns its operand (ECMA-262 §20.1.2.6, §20.1.2.22, §20.1.2.20), and its throw needs a proxy. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/restricted-on-return"
const RUN = {
  input: [
    "freeze", "seal", "prevent", "nested", "cast", "castInside", "castOnly", "noWrite", "early", "loop", "lambda", "map", "set", "record", "writtenByCaller", "finallyRead",
  ],
}
const EXTERNALS: Externals = {
  freeze_76c230b4: "pure p0", freeze_889c7a4b: "pure p0", preventExtensions_76c230b4: "pure p0",
  seal_76c230b4: "pure p0", seal_b8ae3aa3: "pure p0", seal_bd01ca1c: "pure p0",
}

describe("a builder restricted on return (T-P6-299)", () => {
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
