import { describe, expect, it } from "vitest"
import { translate } from "../src/index.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-438: an intersection that narrows a field of a record is the record with the narrower field.
 * `packages/front/test/intersection-narrows-a-field.test.ts` holds the refusals. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/intersection-narrows-a-field"
/** False claims whose field is read: Lean gives no value where Node goes on. */
const CHECKED = ["readBefore", "passedBefore", "readInLater", "replacedBefore", "perhaps", "perhapsAt", "inOneBranch"]
const RUN = {
  checked: [...CHECKED, "readAfter", "byUndefined", "byUndefinedField", "byTextOrUndefined"],
  claimed: ["tagGiven", "allGiven", "tagSpread", "tagInBoth", "otherGiven", "oneGiven", "oneGivenAgain", "tagAdded", "untaggedGiven", "untaggedSpread", "textGiven", "textSpread", "textOfTwo", "textOfTwoSpread", "kindKept", "kindKeptSpread", "textInBoth", "atInOne", "atPerhaps", "many", "manyElse"],
  input: ["literal", "atMember", "narrowed", "decided", "three", "present", "required", "called", "optional", "freer", "held"],
}

describe("an intersection that narrows a field (T-P6-438)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const modules = program.modules.filter((m) => !m.path.endsWith("/refused.ts") && !m.path.endsWith("/lacking.ts"))
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ["trace", "checked", "claimed", "input"], RUN, undefined, Object.fromEntries(CHECKED.map((fn) => [`checked.${fn}`, [2, 30]])))
    expect(ran).toHaveLength(43)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expect(wrong.output.match(/error/g)).toHaveLength(1)
  })
  it("a field that the stored record lacks and no source of a spread gives is refused", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const { declarations } = translate(program.modules.filter((m) => m.path.endsWith("/lacking.ts")))
    for (const [fn, field] of [["updated", "_tag"], ["merged", "_tag"], ["copied", "_tag"], ["moreUpdated", "more"], ["moreMerged", "more"], ["moreLeftOut", "more"]] as const)
      expect(declarations.get(`v:${DIR}/lacking.ts#${fn}`), fn).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringContaining(`the field \`.${field}\` has no emission here`) })
  })
})
