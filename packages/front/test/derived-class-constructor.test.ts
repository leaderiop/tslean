import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-657: a class that extends one of the program and writes no constructor has the function `Class.constructor`, which calls that of its base and
 * then runs its own initialisers. What it gives is compared with Node in `packages/cli/test/derived-class-constructor.test.ts`. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/derived-class-constructor"
const extraction = memoInTests(() => extractTypeValid(`${REPO}/${DIR}/tsconfig.json`, { repoRoot: REPO }))

describe("the constructor of a derived class that writes none", () => {
  it("is there, or is refused with its reason", async () => {
    const { outcomes, program } = await extraction()
    const rows = Object.fromEntries(outcomes.filter((o) => o.decl.endsWith(".constructor")).map((o) => [o.decl.split("#")[1]!.split(".")[0]!, [o.status, ...o.codes].join(" ")]))
    expect(rows).toEqual({
      Range: "extracted", Named: "extracted", Again: "extracted", Checked: "extracted", Counted: "extracted", Steps: "extracted", Fixed: "extracted", Wide: "extracted", Shadowed: "extracted", Taking: "extracted", OfTaking: "extracted",
      Under: "refused TSL-E121", Over: "refused TSL-E217", Calls: "refused TSL-E121", Tall: "refused TSL-E121", Later: "refused TSL-E121",
      Default: "refused TSL-E230", OfDefault: "refused TSL-E121", Pattern: "refused TSL-E230", OfPattern: "refused TSL-E121", Pair: "refused TSL-E230", OfPair: "refused TSL-E230",
    })
    for (const name of ["Open", "Bare", "Below"]) expect(outcomes.find((o) => o.decl.endsWith(`#${name}`))?.status, name).toBe("extracted")
    const said = program.diagnostics.map((d) => d.message).join("\n")
    for (const [name, field] of [["Calls", "w"], ["Tall", "t"], ["Later", "two"]]) expect(said).toContain(`class ${name} constructor reads \`this\` in the initialiser of ${field} in another way than as a field of Range`)
  })

  it("takes the parameters of the first constructor, calls that of the next class, and has the fields in order", async () => {
    const { program } = await extraction()
    const of = (name: string) => program.modules.flatMap((m) => m.functions).find((fn) => fn.name === `${name}.constructor`)!
    expect(of("Again").params).toMatchObject([{ name: "a", type: { k: "num" } }, { name: "b", type: { k: "num" } }])
    expect(of("Steps").params).toMatchObject([{ name: "first" }, { name: "more", rest: true }])
    expect(of("Again").body[0]).toMatchObject({ k: "let", init: { k: "call", callee: `v:${DIR}/input.ts#Named.constructor` } })
    expect(of("Steps").body[0]).toMatchObject({ k: "let", init: { k: "call", callee: `v:${DIR}/other.ts#Counted.constructor`, args: [{ k: "var" }, { k: "array", items: [{ k: "spread", value: { k: "var" } }] }] } })
    expect(of("Named").body.at(-1)).toMatchObject({ k: "return", value: { k: "object", fields: ["low", "high", "label", "size"].map((name) => ({ name })) } })
    expect(of("Checked").throws).not.toBeNull()
  })

  it("is not there where the base is no class of the program: the whole class is refused", async () => {
    const { outcomes } = await extraction()
    expect(outcomes.filter((o) => /#Lost(\.|$)/.test(o.decl)).map((o) => [o.decl.split("#")[1], o.status, ...o.codes])).toEqual([["Lost", "refused", "TSL-E121"]])
  })

  it("does not admit `new` of such a class", async () => {
    const { outcomes } = await extraction()
    expect(outcomes.find((o) => o.decl.endsWith("#made"))).toMatchObject({ status: "refused", codes: ["TSL-E205"] })
  })
})
