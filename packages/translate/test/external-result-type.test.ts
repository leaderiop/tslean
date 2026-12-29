import { describe, expect, it } from "vitest"
import { walkStmts } from "@ts-lean/tsir"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { collectExternalSignatures } from "../src/externals.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { expectRejected } from "./support/rejected.ts"

const recorded = recordings(import.meta.url)

/** T-P6-241: the types of a module are variables of the signature of an external. One that only the result has is not read off the arguments, so the
 * call says its type. An external has no value in Lean: what the rows ask is that the module elaborates. */

const DIR = "packages/translate/test/fixtures/external-result-type"
const OPEN = ["assigned", "besideAThrow", "count", "dropped", "entries", "inACondition", "inALambda", "inALoop", "named"]

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  return structuredClone(program.modules.find((m) => m.path === `${DIR}/input.ts`)!)
}

const textOf = (mod: TsirModule): string => moduleText(mod).join("\n")
const declarations = (text: string): Map<string, string> => new Map(text.split(/^(?=def )/m).flatMap((d) => (/^def (\S+)/.exec(d) === null ? [] : [[/^def (\S+)/.exec(d)![1]!, d] as const])))
/** The header holds the externals of the corpus; those of the module go beside them. */
function probe(mod: TsirModule, text = textOf(mod)): string {
  const header = HEADER([mod])
  const own = collectExternalSignatures([mod]).filter((s) => !header.includes(`opaque ${s.name} `))
  return [header, "namespace TsLeanCorpus.External", ...own.map((s) => s.decl), "end TsLeanCorpus.External", text, ""].join("\n")
}
/** A call that says the type of its result. */
const SAYS = /← \(TsLeanCorpus\.External\.ext_\S+ .* : TsLean\.JsResult _ (.*)\)$/gm

describe("an external whose result has a type that no argument names (T-P6-241)", () => {
  it("the module elaborates, and does not where the calls say nothing", { timeout: 600000 }, async () => {
    const mod = await fixture()
    const outcome = await lean(probe(mod), { name: "ExternalResultType" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    const silent = textOf(mod).replaceAll(SAYS, (line, type: string) => line.replace(` : TsLean.JsResult _ ${type})`, ")"))
    expectRejected(await lean(probe(mod, silent), { name: "ExternalResultTypeSilent" }), ["don't know how to synthesize", "Invalid field notation"])
  })

  it("only such a call says its type, and it is the type of the call", async () => {
    const found = declarations(textOf(await fixture()))
    const says = [...found].flatMap(([name, text]) => [...text.matchAll(SAYS)].map((m) => [name, m[1]!] as const))
    expect(says.map(([name]) => name).sort()).toEqual(OPEN)
    const typeIn = Object.fromEntries(says)
    expect(typeIn["count"]).toMatch(/^\(List \S+\.Record_B\)$/)
    expect(typeIn["entries"]).toMatch(/^\(List \(TsLean\.JsString × \S+\.Record_B\)\)$/)
    for (const name of ["argumentSays", "noType", "chained"]) expect(found.get(name), name).toContain(".External.ext_")
  })

  it("after `?.` too, where the type is that of the whole chain", { timeout: 600000 }, async () => {
    const mod = await fixture()
    // No library member gives this form today: the call of `chained` with a result that its arguments do not name.
    const call: { current?: { type: TsirType } } = {}
    const expr = (e: TsirExpr): void => void (e.k === "extCall" && (call.current = e))
    walkStmts(mod.functions.find((f) => f.name === "chained")!.body, { stmt: () => undefined, expr })
    call.current!.type = { k: "option", some: mod.functions.find((f) => f.name === "assigned")!.params[0]!.type, none: "undef" }
    const text = textOf(mod)
    expect(declarations(text).get("chained")).toMatch(/\(TsLeanCorpus\.External\.ext_\S+ .* : TsLean\.JsResult _ \(Option /)
    const outcome = await lean(probe(mod, text), { name: "ExternalResultTypeChained" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("the signature says so", async () => {
    const open = collectExternalSignatures([await fixture()]).map((s) => [s.id, s.openResult === true])
    expect(open).toContainEqual(["x:es/ObjectConstructor#values", true])
    expect(open).toContainEqual(["x:es/ObjectConstructor#values", false])
    expect(open).toContainEqual(["x:es/ReadonlyArray#prototype.reduceRight", false])
  })
})
