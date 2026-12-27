import { describe, expect, it } from "vitest"
import { recordings } from "./support/recorded-tsir.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-306: `[]` at a union that holds a list is the empty list of that member. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/empty-list-at-a-union"
const RUN = {
  input: [
    "returned", "local", "argument", "arms", "textArms", "absent", "optional", "nullable", "emptyTuple", "member", "items", "named", "tuple", "tupleUnderNil",
  ],
}

describe("an empty list at a union that holds a list (T-P6-306)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
    const { ran, agrees, wrong } = await runsAsNode(program.modules, DIR, ["input"], RUN)
    expect(ran).toHaveLength(14)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expect(wrong.status).not.toBe(0)
    expect(wrong.output.match(/error/g)).toHaveLength(1)
  })
})
