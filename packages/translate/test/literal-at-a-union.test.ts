import { describe, expect, it } from "vitest"
import { recordings } from "./support/recorded-tsir.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-462: an object literal whose conditional spread decides which member of a union it is, is one literal in each arm of that
 * conditional. It stopped the translator, and with it the whole program. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/literal-at-a-union"
const CLAIMED = ["claimedSame", "claimedOther"]
const RUN = ["sameTag", "twoMembers", "after", "twoConditionals", "inside", "orNothing", "reads", "reply", "many", "twiceGiven", "unwritten", "untagged", "testCalls", ...CLAIMED]

describe("an object literal at a union (T-P6-462)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const modules = program.modules.filter((m) => m.path.endsWith("/input.ts"))
    // A false claim gives no value.
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ["input"], { input: RUN }, undefined, Object.fromEntries(CLAIMED.map((fn) => [`input.${fn}`, [2, 30]])))
    expect(ran).toHaveLength(RUN.length)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expect(wrong.output.match(/error/g)).toHaveLength(1)
  })
  it("a literal that cannot be written once for each side is refused at the literal", async () => {
    const { outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const refused = outcomes.filter((o) => o.status === "refused")
    expect(refused.map((o) => [o.decl, o.codes])).toEqual(["callAfter", "callBefore", "testAfterRead", "keyTooMany"].map((fn) => [`v:${DIR}/refused.ts#${fn}`, ["TSL-E214"]]))
  })
})
