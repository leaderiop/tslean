import { describe, expect, it } from "vitest"
import { recordings } from "./support/recorded-tsir.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-438: an intersection that narrows a field of a record is the record with the narrower field.
 * `packages/front/test/intersection-narrows-a-field.test.ts` holds the refusals. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/intersection-narrows-a-field"
const RUN = {
  claimed: ["tagGiven", "allGiven", "tagSpread", "tagInBoth", "otherGiven", "oneGiven", "oneGivenAgain", "tagAdded", "textGiven", "textSpread", "many"],
  input: ["literal", "atMember", "narrowed", "decided", "three", "present", "required", "called", "optional"],
}

describe("an intersection that narrows a field (T-P6-438)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const modules = program.modules.filter((m) => !m.path.endsWith("/refused.ts"))
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ["trace", "claimed", "input"], RUN)
    expect(ran).toHaveLength(20)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expect(wrong.output.match(/error/g)).toHaveLength(1)
  })
})
