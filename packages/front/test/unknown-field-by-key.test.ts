import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirType } from "@ts-lean/tsir"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-214: a field declared `unknown` is typed by one rule in every spelling of its read: `e.v`, `e["v"]`, a key the program
 * fixes, and each under `?.`. The value of each read, against Node: `packages/translate/test/unknown-field-by-key.test.ts`. */

const DIR = "packages/front/test/fixtures/unknown-field-by-key"
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))
type Extraction = Awaited<ReturnType<typeof extracted>>

const outcomes = (e: Extraction, file: string): Record<string, string> =>
  Object.fromEntries(e.outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/${file}#`)).map((o) => [o.decl.split("#")[1]!, [o.status, ...o.codes].join(" ")]))

function fn(e: Extraction, name: string): TsirFunction {
  const found = e.program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (found === undefined) throw new Error(`no function ${name}`)
  return found
}

/** The type of each read of the field `name` in `f`, in source order. */
function fieldTypes(f: TsirFunction, name: string): readonly TsirType[] {
  const found: TsirType[] = []
  JSON.stringify(f.body, (_, v: { readonly k?: unknown; readonly name?: unknown; readonly type?: TsirType } | null) => {
    if (v !== null && typeof v === "object" && v.k === "field" && v.name === name) found.push(v.type!)
    return v
  })
  return found
}

const SPELLINGS = ["Name", "Key", "Template", "Constant", "ChainName", "ChainKey", "ChainConstant"]
const LIST: TsirType = { k: "array", elem: UNKNOWN_TYPE, readonly: false }

describe("a field declared `unknown` read by a literal key (T-P6-214)", () => {
  it("every declaration of the fixture is admitted", async () => {
    expect(Object.entries(outcomes(await extracted(), "input.ts")).filter(([, status]) => status !== "extracted")).toEqual([])
  })

  it.each([
    ["notUndefined", [UNKNOWN_TYPE, UNKNOWN_TYPE]],
    ["notNull", [UNKNOWN_TYPE, UNKNOWN_TYPE]],
    ["text", [UNKNOWN_TYPE, { k: "str" }]],
    ["absent", [UNKNOWN_TYPE, { k: "undef" }]],
    ["size", [UNKNOWN_TYPE, LIST]],
    ["mapped", [UNKNOWN_TYPE, LIST]],
  ] as const)("%s: each spelling reads the field at the same type", async (form, types) => {
    const e = await extracted()
    for (const spelling of SPELLINGS) expect(fieldTypes(fn(e, `${form}${spelling}`), "v"), `${form}${spelling}`).toEqual(types)
  })

  it("a read under `?.` keeps its chain, and no other read has one", async () => {
    const e = await extracted()
    const chained = SPELLINGS.map((spelling) => (/"optionalChain":(true|false)/.exec(JSON.stringify(fn(e, `notUndefined${spelling}`).body)) ?? [])[1])
    expect(chained).toEqual(SPELLINGS.map((spelling) => String(spelling.startsWith("Chain"))))
  })

  it("a field declared at records with no tag is read at their open record in either spelling", async () => {
    const e = await extracted()
    const open = fieldTypes(fn(e, "styleByKey"), "style")[0]
    expect(open).toMatchObject({ k: "ref" })
    for (const name of ["styleRead", "stylePassed"]) expect(fieldTypes(fn(e, name), "style"), name).toEqual([open, open])
  })
})

describe("what neither spelling admits (T-P6-214)", () => {
  it.each([
    ["numbers", "TSL-E101"],
    ["union", "TSL-E101"],
    ["truthy", "TSL-E101"],
    ["optional", "TSL-E101"],
    ["optionalMapped", "TSL-E100"],
    ["optionalValues", "TSL-E100"],
    ["any", "TSL-E100"],
  ])("%s: %s", async (form, code) => {
    const refused = outcomes(await extracted(), "refused.ts")
    expect([refused[`${form}ByName`], refused[`${form}ByKey`]]).toEqual([`refused ${code}`, `refused ${code}`])
  })
})
