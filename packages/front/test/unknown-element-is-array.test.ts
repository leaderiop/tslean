import { describe, expect, it } from "vitest"
import type { TsirExpr } from "@ts-lean/tsir"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import type { ExtractResult } from "../src/extract.ts"

/** T-P6-173: an element of `unknown[]`, and a tuple member of type `unknown` at a literal index or at its text (T-P6-235), read in place where
 * `Array.isArray` narrowed it (`Array.isArray(xs[0]) ? xs[0].length : 0`): the checker types the read `any[]`, and it lowers as a
 * list of `unknown` values, as a local and a record field do. An element declared `any` stays refused. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/unknown-element-is-array"
const LIST = { k: "array", elem: UNKNOWN_TYPE, readonly: false }

const extract = (config: string): Promise<ExtractResult> => extractTypeValid(`${DIR}/${config}`, { repoRoot: REPO })
let cached: Promise<ExtractResult> | undefined
const strict = (): Promise<ExtractResult> => (cached ??= extract("tsconfig.json"))

const outcome = (result: ExtractResult, file: string, name: string): string => {
  const found = result.outcomes.find((o) => o.decl.endsWith(`${file}#${name}`))
  return found === undefined ? "none" : [found.status, ...found.codes].join(" ")
}

/** The types of the index reads of the function `name` that are lists, in source order. */
function listReads(result: ExtractResult, name: string): unknown[] {
  const fn = result.program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (fn === undefined) throw new Error(`no function ${name}`)
  const out: unknown[] = []
  JSON.stringify(fn.body, (_, node: unknown) => {
    const e = node as TsirExpr | null
    if (e?.k === "index" && !("code" in e.type) && e.type.k === "array") out.push(e.type)
    return node
  })
  return out
}

const NAMES = ["inPlaceTuple", "inPlaceArray", "secondMember", "readonlyArray", "aliased", "variableIndex", "branch", "loop", "callback", "callbackParen", "stringKey", "returned"]

describe("an `unknown` element narrowed by `Array.isArray` where it is read (T-P6-173)", () => {
  it.each(NAMES)("%s reads a list of `unknown` values", async (name) => {
    const result = await strict()
    expect(outcome(result, "/input.ts", name)).toBe("extracted")
    expect(listReads(result, name)).toEqual([LIST])
  })

  it("nested reads a list of `unknown` values of such a list", async () => {
    expect(outcome(await strict(), "/input.ts", "nested")).toBe("extracted")
    expect(listReads(await strict(), "nested")).toEqual([LIST, LIST, LIST])
  })

  it.each([
    ["anyElement", "TSL-E100", 3],
    ["anyMember", "TSL-E100", 4],
    ["anyBesideUnknown", "TSL-E100", 5],
    ["anyListElement", "TSL-E100", 6],
    ["computedMember", "TSL-E100", 9],
    ["objectElement", "TSL-E100", 12],
    ["typedKey", "TSL-E214", 15],
    ["mapElement", "TSL-E101", 17],
    ["typedElements", "TSL-E101", 21],
  ])("%s stays refused %s", async (name, code, line) => {
    const result = await strict()
    expect(outcome(result, "/refused.ts", name)).toMatch(new RegExp(`^refused .*${code}`))
    expect(result.program.diagnostics.filter((d) => d.span.file.endsWith("/refused.ts") && d.span.line === line).map((d) => d.code)).toContain(code)
  })

  it("with `noUncheckedIndexedAccess` off, a tuple member and an element are read alike: `unknown` says that the element may be `undefined`", async () => {
    const result = await extract("tsconfig.unchecked.json")
    expect(outcome(result, "/unchecked.ts", "tupleMember")).toBe("extracted")
    expect(listReads(result, "tupleMember")).toEqual([LIST])
    expect([outcome(result, "/unchecked.ts", "arrayElement"), outcome(result, "/unchecked.ts", "stringElement")]).toEqual(["extracted", "extracted"])
    expect(listReads(result, "arrayElement")).toEqual([LIST])
  })
})
