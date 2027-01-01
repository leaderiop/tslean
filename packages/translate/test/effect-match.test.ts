import { describe, expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import { answersInNode, guardedAnswers } from "./support/answers-as-node.ts"
import { lean } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

/** T-P6-825, EL-COMP-011 §4.1: a `Match` over a tag or over literals is the `switch` that it says. */

const DIR = "packages/translate/test/fixtures/effect-match"
const FILE = `${DIR}/input.ts`
const recorded = recordings(import.meta.url)

describe("a `Match` that is a switch (T-P6-825)", () => {
  it("gives Node's value and Node's error in the real Lean compiler", { timeout: 900000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${FILE}#`) && o.status !== "extracted")).toEqual([])
    const answers = await answersInNode(FILE, [0, 1, 2, 3, 4, 5])
    const functions = [...new Set(answers.map((a) => a.fn))]
    expect(functions).toHaveLength(13)
    // Each tells two cases apart, and the one that throws does so in the value and in an arm.
    expect(functions.filter((fn) => new Set(answers.filter((a) => a.fn === fn).map((a) => a.text)).size < 2)).toEqual([])
    expect(answers.filter((a) => a.threw).map(({ k, text }) => [k, text])).toEqual([[1, "the value"], [2, "the arm of z"], [3, "the arm of one"], [4, "the arm of one"], [5, "the arm of one"]])
    const outcome = await lean(guardedAnswers(program.modules, FILE, answers), { name: "EffectMatch" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // Control: the answer of another arm.
    const wrong = answers.filter((a) => a.k === 2 && (a.fn === "atTags" || a.fn === "thatThrows")).map((a) => ({ ...a, text: a.threw ? "the arm of one" : "node" }))
    const control = await lean(guardedAnswers(program.modules, FILE, wrong), { name: "EffectMatchControl" })
    expect(control.output.match(/did not evaluate to `true`/g)).toHaveLength(2)
  })

  it("is in the TSIR the `switch` that it says", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    expect([...translate(program.modules).declarations].filter(([, d]) => d.status === "refused")).toEqual([])
    const bodyOf = (name: string): unknown => {
      const { params, result, body } = program.modules.find((m) => m.path === FILE)!.functions.find((f) => f.name === name)!
      return JSON.parse(JSON.stringify({ params, result, body }, (key, value: unknown) => (key === "span" ? undefined : value)))
    }
    expect(bodyOf("shownTree")).toEqual(bodyOf("shownTreeAsSwitch"))
  })
})
