import { describe, expect, it } from "vitest"
import { answersInNode, guardedAnswers } from "./support/answers-as-node.ts"
import { lean } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

/** T-P6-347: the values of the literals whose first spread is admitted because every way through them sets the field later. The value that
 * is spread first has the field as an excess key, so a wrong admission would show. What stays refused is in the front's test. */

const DIR = "packages/translate/test/fixtures/field-of-both-sides"
const FILE = `${DIR}/input.ts`
const recorded = recordings(import.meta.url)

describe("a field that both sides of a conditional spread give (T-P6-347)", () => {
  it("has Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${FILE}#`) && o.status !== "extracted")).toEqual([])
    const answers = await answersInNode(FILE, [0, 1, 2, 3])
    expect(answers).toHaveLength(8 * 4)
    for (const fn of new Set(answers.map((a) => a.fn))) expect(new Set(answers.filter((a) => a.fn === fn).map((a) => a.text.slice(1))), fn).toEqual(new Set(["yes", "no"]))
    const outcome = await lean(guardedAnswers(program.modules, FILE, answers), { name: "FieldOfBothSides" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    const control = await lean(guardedAnswers(program.modules, FILE, answers.slice(0, 1).map((a) => ({ ...a, text: "0yes" }))), { name: "FieldOfBothSidesControl" })
    expect(control.output).toContain("did not evaluate to `true`")
  })
})
