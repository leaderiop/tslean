import { describe, expect, it } from "vitest"
import { recordings } from "./support/recorded-tsir.ts"
import { runsAsNode } from "./support/runs-as-node.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"

/** T-P6-349: a union written with some of the variants of a named union was the named one in the module that has it, and a union of its
 * own in any other, so Lean rejected a caller. `packages/front/test/subset-of-a-named-union.test.ts` says which union a type has. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/subset-of-a-named-union"
const RUN = {
  shared: ["atHome", "tested", "kept", "filtered"],
  user: ["result", "parameter", "field", "constant", "list", "tested", "rest"],
}

describe("a union that is part of a named union (T-P6-349)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
    const { ran, agrees, wrong } = await runsAsNode(program.modules, DIR, ["shared", "user"], RUN)
    expect(ran).toHaveLength(11)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD)
    expect(wrong.output.match(/error/g)).toHaveLength(1)
  })
})
