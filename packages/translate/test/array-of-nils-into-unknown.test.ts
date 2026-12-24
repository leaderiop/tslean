import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-112: `[undefined, null]` and `[]` have no TSIR type of their own. At an `unknown` slot the front typed the literal
 * `unknown`, so no conversion applied and a `List Unit` stood where Lean expects `TsLean.Unknown`. The literal is now the
 * list of `unknown` values it builds; each nil converts by itself, so `null` and `undefined` stay distinct. */

const DIR = "packages/translate/test/fixtures/array-of-nils-into-unknown"
const REL = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

const extracted = extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
const moduleAt = async (path: string): Promise<TsirModule> => (await extracted).program.modules.find((m) => m.path === path) as TsirModule

const term = (v: unknown): string => (typeof v === "string" ? `TsLean.JsString.ofUtf16 ${JSON.stringify(v)}` : String(v))

/** The functions of one index, each called at every index up to one past the end of its list. */
const INDEXED = ["both", "swapped", "nul", "und", "empty", "bound", "returned", "spread", "chosen", "field"]
const INDICES = [0, 1, 2, 3]

describe("an array literal of nils as an `unknown` value (T-P6-112)", () => {
  it("every declaration of the fixture is extracted and translated", async () => {
    const { outcomes } = await extracted
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
    const mod = await moduleAt(REL)
    expect([...translate([mod]).declarations.values()].filter((o) => o.status === "refused")).toEqual([])
    expect(mod.functions.map((fn) => fn.name)).toEqual(expect.arrayContaining(INDEXED))
  })

  it("each one holds Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = await moduleAt(REL)
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    expect([node["BOTH_0"], node["BOTH_1"], node["SWAP_0"], node["SWAP_1"], node["EMPTY_0"]]).toEqual(["undefined", "null", "null", "undefined", "past the end"])
    const constants = mod.constants.filter(({ name }) => name in node)
    expect(constants).toHaveLength(14)
    const guards = constants.map(({ name }) => `#guard decide (${name} = ${term(node[name])})`)
    for (const name of INDEXED) {
      for (const i of INDICES) {
        const value = (node[name] as (i: number) => string)(i)
        guards.push(`#guard decide (((${name} (TsLean.JsNum.int ${i}) : TsLean.JsResult _root_.Empty TsLean.JsString)).run.bind _root_.Except.toOption = some (${term(value)}))`)
      }
    }
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
    const outcome = await lean(text, { name: "ArrayOfNilsIntoUnknown" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a list with no type or no conversion is a located refusal", async () => {
    const { outcomes } = await extracted
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${REFUSED}#`) && o.status === "refused").map((o) => [o.decl.split("#")[1], o.codes])).toEqual([["nested", ["TSL-E103"]]])
    const refused = [...translate([await moduleAt(REFUSED)]).declarations].flatMap(([id, o]) => (o.status === "refused" ? [[id.split("#")[1], o.code]] : []))
    expect(refused).toEqual([["held", "TSL-E512"]])
  })
})
