import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-P6-827, EL-COMP-011 §4.2: which uses of a brand's constructor are refused, and why. What `Brand.nominal<T>()` gives is compared with Node in
 * packages/translate/test/effect-brand.test.ts. */

const DIR = "packages/front/test/fixtures/effect-brand"
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
let extracted: Promise<ExtractResult> | undefined
const program = (): Promise<ExtractResult> => (extracted ??= extractProgram(`${DIR}/tsconfig.json`, { repoRoot: ROOT }))

const PLACE = "a `Brand.nominal<T>()` is read as the value of a constant of a module"
const TYPE = "its type is a function from the base of the brand to the brand"

/** The function of refused.ts, its code and a part of the message. */
const REASONS: Readonly<Record<string, readonly [string, string]>> = {
  r01: ["TSL-E401", "Brand.option is not a row"],
  r02: ["TSL-E401", "Brand.result is not a row"],
  r03: ["TSL-E401", "Brand.is is not a row"],
  r04: ["TSL-E401", "Brand.make is not a row"],
  r05: ["TSL-E401", "Brand.check is not a row"],
  r06: ["TSL-E401", "Brand.all is not a row"],
  r07: ["TSL-E108", "intersection with a non-object member"],
  r08: ["TSL-E103", "The union is not discriminated"],
  r09: ["TSL-E401", TYPE],
  r10: ["TSL-E230", "an object type with 2 call signatures"],
  r11: ["TSL-E103", "The union is not discriminated"],
  r12: ["TSL-E303", "identity comparison"],
  r13: ["TSL-E401", PLACE],
  r14: ["TSL-E213", "what `nominal` of effect/brand gives is called"],
  r15: ["TSL-E305", "reflective operation"],
  r16: ["TSL-E214", "`.length` read as a property of a function value"],
  r17: ["TSL-E401", TYPE],
  r18: ["TSL-E401", PLACE],
  r19: ["TSL-E401", PLACE],
  r20: ["TSL-E401", TYPE],
  // A program can put a property on the constructor; these are the ways to do it in a function, and to see it.
  r21: ["TSL-E214", "toString"],
  r22: ["TSL-E313", "`ObjectConstructor.assign` mutates its first argument"],
  r23: ["TSL-E219", "the implicit ToString of a function"],
  r24: ["TSL-E313", "`CallableFunction#call` invokes a function value"],
  r25: ["TSL-E305", "the value there is a function, not an object record"],
}

describe("the constructor of a brand of effect (T-P6-827)", () => {
  it("is refused with its own reason where it is no call of `Brand.nominal<T>()`", async () => {
    const { outcomes, program: { diagnostics } } = await program()
    const lines = readFileSync(join(ROOT, DIR, "refused.ts"), "utf8").split("\n")
    const found = outcomes.filter((o) => /#r\d/.test(o.decl) && o.decl.startsWith(`v:${DIR}/refused.ts`))
    const seen = found.map((o) => {
      const name = o.decl.split("#")[1]!
      const line = lines.findIndex((text) => text.startsWith(`export const ${name}`)) + 1
      return { name, status: o.status, codes: o.codes, messages: diagnostics.filter((d) => d.span.file === `${DIR}/refused.ts` && d.span.line === line).map((d) => d.message) }
    })
    expect(seen).toEqual(Object.entries(REASONS).map(([name, [code, reason]]) => ({ name, status: "refused", codes: [code], messages: [expect.stringContaining(reason)] })))
  })

  it("is a function as an arrow function is, which code that the model does not run cannot change", async () => {
    const { outcomes } = await program()
    const outcomeOf = (name: string) => outcomes.find((o) => o.decl === `v:${DIR}/accepted.ts#${name}`)
    for (const name of ["makeRole", "asArrow", "reads", "changed", "callsChanged"]) expect(outcomeOf(name), name).toMatchObject({ status: "extracted" })
    // Control: an object that the same code has.
    expect(outcomeOf("table")).toMatchObject({ status: "refused", codes: ["TSL-E244"] })
  })

  it("is refused where the program adds a signature to it", async () => {
    const { outcomes, program: { diagnostics } } = await extractProgram(`${DIR}/tsconfig.added.json`, { repoRoot: ROOT })
    expect(outcomes.find((o) => o.decl.endsWith("#makeRole"))).toMatchObject({ status: "refused", codes: ["TSL-E230"] })
    expect(diagnostics.map((d) => d.message)).toEqual([expect.stringContaining("with 2 call signatures")])
  })
})
