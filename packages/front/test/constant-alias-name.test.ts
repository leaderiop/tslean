import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"

/** T-P2-110: a module-level constant named like a type alias (`export const T = 3`
 * beside `export type T = { readonly q: number }`, legal TypeScript: a type and a
 * value may share a name) was refused TSL-E305 ("structural flow of a lit
 * expression into RecordQ-…"), and every reader of it TSL-E217. The constant's
 * type is mapped at its declaration's name, and the text of that name keyed
 * `mapType`'s alias lookup, so the number was typed as the alias's record. The
 * lookup applies only at a site that names a type (`namesAType`, T-P2-78): a type
 * reference or the name of a type alias or interface declaration, never a
 * variable's name. The translation of the same fixture is compared with Node in
 * the real Lean compiler by `packages/translate/test/constant-alias-name.test.ts`:
 * this file starts no process, so the front mutation run keeps it
 * (stryker.config.vitest.mjs). */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/constant-alias-name"
const INPUT = `${DIR}/input.ts`
const VALUES = ["T", "useT", "U", "useU", "I", "useI", "mkT", "readT", "roundT"] as const
/** The structural record `type T = { readonly q: number }` maps to, with or without the constant beside it. */
const RECORD_T = `t:${INPUT}#RecordQ-8e0b4fc0473a`

async function fixture() {
  const { program, outcomes } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const module = program.modules.find((m) => m.path === INPUT) as TsirModule
  const status = new Map(outcomes.filter((o) => o.decl.startsWith(`v:${INPUT}#`)).map((o) => [o.decl.slice(`v:${INPUT}#`.length), [o.status, o.codes] as const]))
  return { program, module, status }
}

describe("a module constant named like a type alias is typed by its value (T-P2-110)", () => {
  it("every constant and function of the fixture is extracted, with no diagnostic", async () => {
    const { program, status } = await fixture()
    for (const name of VALUES) expect(status.get(name), name).toEqual(["extracted", []])
    expect(program.diagnostics.filter((d) => d.span.file === INPUT)).toEqual([])
  })

  it("the constant's type is its value's, whichever of the pair is declared first", async () => {
    const { module } = await fixture()
    const constants = new Map(module.constants.map((c) => [c.name, c.type]))
    expect(constants.get("T")).toEqual({ k: "lit", value: 3 })
    expect(constants.get("U")).toEqual({ k: "lit", value: 2 })
    expect(constants.get("I")).toEqual({ k: "lit", value: "i" })
    const fn = (name: string) => module.functions.find((f) => f.name === name)
    expect(fn("useT")?.result).toEqual({ k: "num" })
    expect(fn("useU")?.result).toEqual({ k: "num" })
    expect(fn("useI")?.result).toEqual({ k: "str" })
  })

  it("a type reference to the shared name still maps to the alias's record", async () => {
    const { module } = await fixture()
    const fn = (name: string) => module.functions.find((f) => f.name === name)
    expect(fn("mkT")?.result).toEqual({ k: "ref", decl: RECORD_T })
    expect(fn("readT")?.params.map((p) => p.type)).toEqual([{ k: "ref", decl: RECORD_T }])
    const record = module.types.find((t) => t.id === RECORD_T)
    expect(record).toMatchObject({ k: "record", fields: [{ name: "q", type: { k: "num" }, optional: false }] })
    // The interface `I` beside the constant `I` keeps its own name.
    expect(module.types.find((t) => t.id === `t:${INPUT}#I`)).toMatchObject({ k: "record", fields: [{ name: "i", type: { k: "num" }, optional: false }] })
  })
})
