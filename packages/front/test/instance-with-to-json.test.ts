import { describe, expect, it } from "vitest"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-395: `JSON.stringify` of an instance writes what the `toJSON` of its class answers, and the type the value is held at need
 * not name that method. Before, such a text was equal in Lean to the text of a literal with the same fields. The programs that
 * Node and Lean run are `t395.ts` of `packages/translate/test/fixtures/unsound-programs`. */

const DIR = "packages/front/test/fixtures/instance-with-to-json"
const INPUT = `${DIR}/input.ts`
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))
const outcomeOf = async (name: string) => (await extracted()).outcomes.find((o) => o.decl === `v:${INPUT}#${name}`)

/** The class that the finding names. */
const INSTANCES: Readonly<Record<string, string>> = {
  ofCall: "Named", ofLocal: "Named", ofChoice: "Named", ofArms: "Named", ofLaterWrite: "Named", ofAlias: "Named", ofSameName: "Named", ofIndented: "Named", ofAwait: "Named", ofRecursion: "Named", ofEarlyReturn: "Named",
  ofFarCall: "Far", ofGetter: "Got", ofRefusedMethod: "Refused", ofNoConstructor: "Bare", ofStatic: "Kept",
}
/** Not exact for another reason: a value in a list or a field, a cast, a constant that is no literal, a key the type leaves out, a record of another declaration. */
const OTHER = ["ofFar", "ofField", "ofConstant", "inList", "inField", "ofCast"]
const KEPT = ["literalOnly", "copyOfCall", "copyOfNew", "keysOf", "plainInstance", "staticMethod", "declared"]

describe("JSON.stringify of an instance with a toJSON (T-P6-395)", () => {
  it.each(Object.entries(INSTANCES))("%s is refused, and the finding names %s", async (name, className) => {
    const found = (await outcomeOf(name))!
    expect(found).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    const messages = (await extracted()).program.diagnostics.filter((d) => d.span.file === INPUT && d.span.start >= found.span!.start && d.span.end <= found.span!.end).map((d) => d.message)
    expect(messages.some((message) => message.includes(`may be an instance of ${className}: `)), messages.join("\n")).toBe(true)
  })

  it.each(OTHER)("%s is refused", async (name) => {
    expect(await outcomeOf(name)).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
  })

  it.each(KEPT)("%s is extracted", async (name) => {
    expect(await outcomeOf(name)).toMatchObject({ status: "extracted" })
  })

  it("a declared exact boundary assumes that there is no toJSON", async () => {
    const assumed = (await extracted()).program.modules.flatMap((m) => m.assumptions).find((a) => a.id === "a:exact.declared.p")
    expect(assumed?.note).toContain("no value in it has a `toJSON`, own or inherited")
  })
})
