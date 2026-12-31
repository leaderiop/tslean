import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-659: the record of a class says that `new` runs no code that gives a field a value (`noConstruction`). */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/class-no-construction"
const extraction = memoInTests(() => extractTypeValid(`${REPO}/${DIR}/tsconfig.json`, { repoRoot: REPO }))

describe("the mark of a class that `new` gives no values (T-P6-659)", () => {
  it("is on each class without a constructor and an initialiser, in it and in what it extends, and on nothing else", async () => {
    const { program, outcomes } = await extraction()
    const records = program.modules.flatMap((m) => m.types).filter((decl) => decl.k === "record")
    // The record of the alias has a name that the front end makes.
    const marked = (value: true | undefined) => records.filter((decl) => decl.noConstruction === value && !decl.name.includes("-")).map((decl) => decl.name).sort()
    expect(marked(true)).toEqual(["Again", "Entity", "Made", "Named", "OfEmpty", "Optional", "Point", "Shape", "Tag"])
    expect(marked(undefined)).toEqual(["Built", "Declared", "Empty", "Half", "Merged", "Numbered", "OfMerged", "OfNumbered", "OfOfMerged", "OfRefused", "Plain", "Reads", "Refused", "Together", "Twice"])
    const made = program.modules.flatMap((m) => m.functions).filter((fn) => fn.name.endsWith(".constructor")).map((fn) => fn.name).sort()
    expect(made).toEqual(["Built.constructor", "Empty.constructor", "Reads.constructor"])
    expect(outcomes.filter((o) => o.decl.endsWith(".constructor") && o.status === "refused").map((o) => o.decl.split("#")[1]).sort()).toEqual(["Numbered.constructor", "Refused.constructor"])
  })

  it("the fields of the base come first", async () => {
    const { program } = await extraction()
    const again = program.modules.flatMap((m) => m.types).find((decl) => decl.name === "Again")
    expect(again).toMatchObject({ k: "record", fields: [{ name: "id" }, { name: "name" }], noConstruction: true })
  })

  it("no member of such a class shows the order of the keys of its object: what reads them all is refused", async () => {
    const { outcomes } = await extraction()
    expect(outcomes.find((o) => o.decl.endsWith("#Named.written"))).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
  })

  it("a member that uses an abstract one is refused, so nothing calls it on an object that has none", async () => {
    const { outcomes } = await extraction()
    expect(outcomes.filter((o) => /#Shape/.test(o.decl)).map((o) => [o.decl.split("#")[1], o.status, ...o.codes])).toEqual([
      ["Shape", "extracted"], ["Shape.area", "refused", "TSL-E230"], ["Shape.double", "refused", "TSL-E213"], ["Shape.angles", "refused", "TSL-E217"], ["Shape.half", "extracted"],
      ["Shape.corners", "refused", "TSL-E230"],
    ])
  })
})
