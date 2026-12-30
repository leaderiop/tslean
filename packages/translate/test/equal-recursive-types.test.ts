import { describe, expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-458: recursive types that several modules declare alike are one Lean type, whatever they are called and whatever a module imports
 * first. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/equal-recursive-types"
/** Each after the ones it imports. */
const ORDER = ["base", "m", "o", "third", "mo", "om"]
const BOTH = ["both", "across", "lists", "records", "documents", "mutual"]
const RUN = { m: ["generic"], mo: [...BOTH, "unrolled", "nearly", "nominal", "cast"], om: BOTH }
const load = async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  return { program, outcomes, modules: program.modules.filter((m) => ORDER.some((name) => m.path === `${DIR}/${name}.ts`)) }
}
/** What each type of a module is called in Lean: the declaration that it abbreviates. */
const leanTypes = (text: string): Readonly<Record<string, string>> =>
  Object.fromEntries([...text.matchAll(/^abbrev (?:Record|Union)_(\S+) := TsLeanCorpus\.Shapes\.(\S+)/gm)].map((m) => [m[1]!, m[2]!]))

describe("equal recursive types of several modules (T-P6-458)", () => {
  it("every function agrees with Node in the real Lean compiler, in both orders of the imports, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const { modules, outcomes } = await load()
    expect(outcomes.filter((o) => o.status === "refused" && o.decl.startsWith("v:"))).toEqual([])
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ORDER, RUN)
    expect(ran).toHaveLength(17)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD, { times: 1 })
  })

  it("equal types abbreviate one declaration, under the name each module gives them; one that differs in a literal does not", async () => {
    const { modules } = await load()
    const { files, modules: placed } = translate(modules)
    const [m, o, third] = ["m", "o", "third"].map((name) => leanTypes(files[placed.get(`${DIR}/${name}.ts`)!.file]!)) as [Record<string, string>, Record<string, string>, Record<string, string>]
    expect([o["F"], third["G"]]).toEqual([m["E"], m["E"]])
    expect([o["R"], o["Twice"]]).toEqual([m["L"], m["L"]])
    expect([m["Node__num"], o["Page"], o["Left"], o["Right"]]).toEqual([m["Tree__num"], m["Doc"], m["Even"], m["Odd"]])
    const shared = ["E", "L", "Node__str", "Tree__num", "Doc", "Even", "Odd"].map((name) => m[name])
    expect(new Set(shared).size).toBe(7)
    expect(m["P"]).not.toBe(o["Q"])
  })

  it("the text does not hang on the order the modules are given in", async () => {
    const { modules } = await load()
    const shapes = (of: typeof modules): string => {
      const { files, root } = translate(of)
      return files[`${root}/Shapes.lean`]!
    }
    expect(shapes([...modules].reverse())).toBe(shapes(modules))
  })

  // (T-P6-572: a member goes to the one that its constants fit, and the claim fails in the model for a value of the other.)
  it("a claim between two types that differ in a literal is a conversion that can fail", async () => {
    const { program, outcomes } = await load()
    const id = `v:${DIR}/claimed.ts#claimed`
    expect(outcomes.find((o) => o.decl === id)?.codes).toEqual([])
    expect(translate(program.modules).declarations.get(id)).toMatchObject({ status: "emitted", operations: expect.arrayContaining([expect.objectContaining({ names: expect.arrayContaining(["TsLean.failModel"]) }), expect.objectContaining({ names: ["a:cast.1"] })]) })
  })
})
