import { expect, describe, it } from "vitest"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-812: an exact value may be an object of a class whose methods and get accessors the type that holds it does not name. Converted
 * to a type with an optional member of that name, it lost the member: Lean gave the value of an absent one. T-P6-141 asked only where
 * the value still had the type of its class. `packages/translate/test/exact-prototype-keys.test.ts` runs the programs. */

const DIR = "packages/translate/test/fixtures/exact-prototype-keys"
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))

describe("an object of a class that is held at an interface (T-P6-812)", () => {
  it("is refused where the other type reads a member of its prototype, and the finding says so", async () => {
    const { outcomes, program } = await extracted()
    const asked = outcomes.filter((o) => /refused\.ts#(?!twice|early)[a-z]\w*$/.test(o.decl) && o.decl.startsWith("v:"))
    expect(asked.length).toBe(21)
    for (const { decl, status, codes, span } of asked) {
      expect({ decl, status, codes }).toEqual({ decl, status: "refused", codes: ["TSL-E305"] })
      const messages = program.diagnostics.filter((d) => d.span.file === span!.file && d.span.start >= span!.start && d.span.end <= span!.end).map((d) => d.message)
      const name = /#(?:getter|toLocal)$/.test(decl) ? "z" : "m"
      expect(messages, decl).toHaveLength(1)
      // The value below another, or beside an absent one, was no exact value before either.
      expect(messages[0]).toMatch(/#(?:perhaps|inField)$/.test(decl) ? /an excess own key of the value would supply it/ : new RegExp(`reads \`${name}\`, .*a method or a get accessor of the class supplies it from the prototype`))
    }
  })

  it("is extracted where the class has no such member, and so is a copy of its own keys", async () => {
    const { outcomes } = await extracted()
    const kept = outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/input.ts#`))
    expect(kept.length).toBe(10)
    expect(kept.filter((o) => o.status !== "extracted")).toEqual([])
  })
})
