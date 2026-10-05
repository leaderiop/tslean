import { describe, expect, it } from "vitest"
import { extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-FLOW-05 review F2 (R-Exact, T-FLOW-04): a choice (`? :`, `??`, `||`, the spread of a conditional) is exact at the
 * type it is RECORDED at, not at the types of its arms. `n > 0 ? a : b` with `a: Rule` and `b: NotedRule` is typed
 * `Rule`; `b` carries a `note` that type does not name, so widening the choice to `NotedRule` reads `note` as absent
 * where JavaScript reads "n". Before the fix each arm was judged exact at its OWN type and the widening was accepted at
 * every site below (the translator then dropped `note` from `b`: Node "bn", Lean "b-"; the Node-vs-Lean rows of the
 * accepted same-width cases are in the translator's `flow-conversions.test.ts`). */

const DIR = "packages/front/test/fixtures/choice-width"
const REL = `${DIR}/input.ts`
const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

let result: Promise<ExtractResult> | undefined
const extracted = (): Promise<ExtractResult> => (result ??= extractProgram(`${DIR}/tsconfig.json`, { repoRoot: root }))

const outcome = async (name: string) => {
  const o = (await extracted()).outcomes.find((x) => x.decl === `v:${REL}#${name}`)
  return { status: o?.status, codes: o?.status === "refused" ? o.codes : [] }
}

const WIDE_SITES: readonly (readonly [string, string])[] = [
  ["wideLet", "a `let` initialiser"],
  ["wideArgument", "an argument"],
  ["wideReturn", "a `return`"],
  ["wideAssign", "a whole-local assignment"],
  ["wideArrayItem", "an array item"],
  ["wideSlot", "an object slot"],
  ["wideLogicOperand", "the left operand of `??`"],
  ["wideOr", "an operand of `||`"],
  ["wideSpread", "the spread of a conditional"],
  ["wideThroughFunction", "a conditional of calls"],
  ["wideKeys", "a reflective read (`Object.keys`) of a conditional"],
]

describe("a choice is exact at the type it is recorded at (R-Exact)", () => {
  it.each(WIDE_SITES)("%s: the wider arm at %s is refused TSL-E305", async (name) => {
    expect(await outcome(name)).toEqual({ status: "refused", codes: ["TSL-E305"] })
  })

  it.each(["sameWidthLet", "sameWidthArgument", "sameWidthAssign", "bothWide", "sameWidthKeys"])("%s: arms of the recorded type are extracted", async (name) => {
    expect(await outcome(name)).toEqual({ status: "extracted", codes: [] })
  })

  it("the refusal names the widening and the field it would read", async () => {
    const messages = (await extracted()).exactnessFindings.filter((f) => f.decl === `v:${REL}#wideArgument`).map((f) => f.message)
    expect(messages).toEqual(["widening of a cond expression to NotedRule reads `note`, which the value's declared type does not have: an excess own key of the value would supply it (spec 007 R-Exact)"])
  })
})
