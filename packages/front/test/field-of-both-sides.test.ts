import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"

/** T-P6-347: a spread is admitted when every way through the literal sets, after it, the fields its value does not declare. The fixture is
 * the translator's, whose test compares the values with Node. */

const REPO = new URL("../../..", import.meta.url).pathname.replace(/\/$/, "")
const DIR = "packages/translate/test/fixtures/field-of-both-sides"

describe("a field that both sides of a conditional spread give (T-P6-347)", () => {
  it("counts as set, as does a required field of a later value; every other one is left to the first value", { timeout: 120000 }, async () => {
    const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/input.ts#`) && o.status !== "extracted")).toEqual([])
    const lines = new Map(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/refused.ts#`)).map((o) => [o.span!.line, o.decl.split("#")[1]!] as const))
    const reasons = program.diagnostics.map((d) => [lines.get(d.span.line), d.code, /the result field `\w+` is neither|the spread is not in first position/.exec(d.message)?.[0]])
    expect(Object.fromEntries(reasons.map(([name, ...rest]) => [name, rest]))).toEqual({
      oneSide: ["TSL-E305", "the result field `ok` is neither"],
      behindATest: ["TSL-E305", "the result field `ok` is neither"],
      optionalField: ["TSL-E305", "the result field `ok` is neither"],
      optionalSide: ["TSL-E305", "the result field `ok` is neither"],
      parameter: ["TSL-E305", "the spread is not in first position"],
      message: ["TSL-E305", "the result field `message` is neither"],
      otherField: ["TSL-E305", "the result field `m` is neither"],
      claimed: ["TSL-E305", "the spread is not in first position"],
    })
  })
})
