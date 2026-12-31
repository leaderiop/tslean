import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/spread-of-a-generic-record"
const ACCEPTED = ["ofText", "ofTextOrNull", "ofChainText", "overridden", "copied"]
const SPREADS = [
  "ofInterface", "ofAlias", "ofChain", "ofInstance", "ofTwoAliases", "ofBoth", "ofDefault", "ofPartial", "ofIndexed", "ofConditional", "ofPick", "ofOmit", "ofAnd", "ofEither", "ofIdentity", "ofNoInfer",
  "ofTwo", "ofSometimes",
]

const extracted = async (config: string): Promise<{ readonly codes: Record<string, readonly string[]>; readonly messages: readonly string[] }> => {
  const { outcomes, program } = await extractProgram(`${DIR}/${config}`, { repoRoot: REPO })
  const functions = outcomes.filter((o) => o.decl.startsWith("v:"))
  return { codes: Object.fromEntries(functions.map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), o.status === "extracted" ? [] : o.codes])), messages: program.diagnostics.map((d) => d.message) }
}

/** A type argument that has `undefined` makes the optional key hold it, and the declared `f?: T` does not say so (T-P6-787). */
describe("a spread of a generic record (T-P6-787)", () => {
  it("is refused where the argument brings an `undefined`, and accepted where it brings none", async () => {
    const { codes, messages } = await extracted("tsconfig.json")
    expect(codes).toEqual({
      ...Object.fromEntries(SPREADS.map((name) => [name, ["TSL-E216"]])),
      ofUnknown: ["TSL-E216"],
      ofVoid: ["TSL-E216"],
      assigned: ["TSL-E214"],
      ...Object.fromEntries(ACCEPTED.map((name) => [name, []])),
    })
    // `Object.assign` has the answer of the same rule: its `T & U` says `string`, and the value may be `undefined`.
    expect(messages.filter((message) => message.includes("the result holds the value of `f` this object gives"))).toHaveLength(1)
  })

  it("is refused without `exactOptionalPropertyTypes`, where every optional key may hold `undefined`", async () => {
    const { codes } = await extracted("tsconfig.off.json")
    expect(codes).toEqual({
      ...Object.fromEntries([...SPREADS, "ofVoid", "assigned", "ofText", "ofTextOrNull", "ofChainText"].map((name) => [name, ["TSL-E246"]])),
      ofUnknown: ["TSL-E216"],
      overridden: [],
      copied: [],
    })
  })
})
