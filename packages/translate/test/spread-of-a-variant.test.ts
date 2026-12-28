import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import { REPO } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-341: the record of a variant has no field for its tag, so a spread of one into a record that has the field gave none: Lean
 * rejected the module, and with a second spread the translator threw. The spread takes the tag from the type, at each place among the
 * sources: before and after another, conditional or not, and under an optional one. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/spread-of-a-variant"

describe("the spread of a record whose type says the tag (T-P6-341)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const functions = [...readFileSync(join(REPO, DIR, "input.ts"), "utf8").matchAll(/^export function (\w+)\(/gm)].map((m) => m[1]!)
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
    const { ran, agrees, wrong } = await runsAsNode(program.modules, DIR, ["input"], { input: functions })
    expect(ran).toHaveLength(19)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD)
    expect(wrong.output.match(/error/g)).toHaveLength(1)
  })

  it("the spread of a tagged union beside another property is refused, and says to test the tag first: Lean rejected the module", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.refused.json`)
    const refused = [...translate(program.modules).declarations].flatMap(([id, d]) => (d.status === "refused" ? [[id.slice(id.indexOf("#") + 1), d.code, d.detail]] : []))
    const why = "the spread of a value of the union `X` beside other properties has no emission: test its `a` first, and spread the variant"
    expect(refused).toEqual(["added", "annotated", "replaced", "retagged"].map((fn) => [fn, "TSL-E500", why]))
  })
})
