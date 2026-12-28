import { describe, expect, it } from "vitest"
import { translate } from "../src/translation.ts"
import { HEADER, lean } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-413: a type that reaches itself stays in the module that declares it, and a use of it in another module is a reference to that
 * one declaration. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/recursive-type-of-another-module"
/** Each after the ones it imports. */
const ORDER = ["matcher", "again", "same", "third", "input", "tree", "trees", "formula", "formulas"]
const RUN = {
  input: ["viaM", "viaAll", "useRead", "useStrip", "readT", "two", "useH", "other", "rule"],
  trees: ["role", "uses", "tree", "useLeft", "dflt", "ali", "useFlip", "mine", "useOpt"],
  formulas: ["useNots", "useInner", "useWide", "cls", "link", "mapped", "table", "ps", "lit", "useSw", "useGen", "thrown"],
}
const load = async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  return { program, outcomes, modules: program.modules.filter((m) => ORDER.some((name) => m.path === `${DIR}/${name}.ts`)) }
}

describe("a recursive type of another module (T-P6-413)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const { modules, outcomes } = await load()
    expect(outcomes.filter((o) => o.status === "refused" && ORDER.some((name) => o.decl.includes(`/${name}.ts#`)))).toEqual([])
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ORDER, RUN)
    expect(ran).toHaveLength(30)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD, { times: 1 })
  })

  it("a theorem about a function of one module holds for every value of the type of another, and a false one is rejected", { timeout: 600000 }, async () => {
    const { modules } = await load()
    const { files, modules: placed, declarations } = translate(modules)
    const text = [HEADER(modules), ...ORDER.map((name) => files[placed.get(`${DIR}/${name}.ts`)!.file]!).map((file) => file.slice(file.indexOf("namespace ")))].join("\n")
    const nameOf = (id: string) => (declarations.get(`v:${DIR}/${id}`) as { readonly lean: string }).lean
    const strip = nameOf("input.ts#strip")
    const union = `${nameOf("matcher.ts#depth").replace(/depth$/, "")}Union_M`
    const theorem = (result: string) => `theorem strip_not (m : ${union}) : ${strip} (ε := Empty) (.Not ⟨m⟩) = ${result} := by
  rw [${strip}]
  simp [${union}.tsTag, ${union}.tsAs_Not]`
    expect((await lean(`${text}\n${theorem(`${strip} m`)}\n`)).output).not.toContain("error")
    expect((await lean(`${text}\n${theorem("pure m")}\n`)).output).toContain("error")
  })

  it("two types of one name and one shape are two: a value of one is no value of the other", async () => {
    const { program } = await load()
    expect(translate(program.modules).declarations.get(`v:${DIR}/refused.ts#cross`)).toMatchObject({ status: "refused", code: "TSL-E512" })
  })
})
