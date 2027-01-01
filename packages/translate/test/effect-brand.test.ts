import { describe, expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import { answersInNode, guardedAnswers } from "./support/answers-as-node.ts"
import { lean } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

/** T-P6-827, EL-COMP-011 §4.2: `Brand.nominal<T>()` is the function that gives its argument back. */

const DIR = "packages/translate/test/fixtures/effect-brand"
const FILE = `${DIR}/input.ts`
const recorded = recordings(import.meta.url)

describe("`Brand.nominal` (T-P6-827)", () => {
  it("gives Node's value and Node's error in the real Lean compiler", { timeout: 900000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${FILE}#`) && o.status !== "extracted")).toEqual([])
    const answers = await answersInNode(FILE, [0, 1, 2, 3, 4, 5])
    const functions = [...new Set(answers.map((a) => a.fn))]
    expect(functions).toHaveLength(10)
    expect(functions.filter((fn) => new Set(answers.filter((a) => a.fn === fn).map((a) => a.text)).size < 2)).toEqual([])
    expect(answers.filter((a) => a.threw).map(({ k, text }) => [k, text])).toEqual([[3, "text 3"], [4, "text 4"], [5, "text 5"]])
    const outcome = await lean(guardedAnswers(program.modules, FILE, answers), { name: "EffectBrand" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // Control: a brand that changes the letter.
    const wrong = answers.filter((a) => a.k === 1 && (a.fn === "called" || a.fn === "asArgument")).map((a) => ({ ...a, text: a.text.toUpperCase() }))
    const control = await lean(guardedAnswers(program.modules, FILE, wrong), { name: "EffectBrandControl" })
    expect(control.output.match(/did not evaluate to `true`/g)).toHaveLength(2)
  })

  it("is in the TSIR the arrow function that is written by hand", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    expect([...translate(program.modules).declarations].filter(([, d]) => d.status === "refused")).toEqual([])
    const functionOf = (name: string): unknown => {
      const { params, result, body } = program.modules.find((m) => m.path === FILE)!.functions.find((f) => f.name === name)!
      return JSON.parse(JSON.stringify({ params, result, body }, (key, value: unknown) => (key === "span" ? undefined : value)))
    }
    for (const name of ["makeRole", "makeAction", "makeBoth", "annotated"]) expect(functionOf(name), name).toEqual(functionOf("makeRoleAsArrow"))
  })
})
