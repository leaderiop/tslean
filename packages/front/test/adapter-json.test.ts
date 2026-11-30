import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirType } from "@ts-lean/tsir"
import { walkStmts } from "@ts-lean/tsir"
import { builtinRow, builtinRefOfOrigin, jsonStringifyRejection } from "@ts-lean/tsir/builtins"
import { extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-P5-06 (ADR-EL-016): the JSON adapter. `JSON.stringify(v)` of a value built from numbers, strings, booleans, `null`,
 * arrays and tuples (and, as an element, `undefined`) is the catalogue's `JSON.stringify` form, which the translator
 * emits as `TsLean.Json.stringify <encoder> v` (`lean/TsLean/Lib/Json.lean`). Every other shape (a record, whose JSON
 * follows a runtime key order the model does not carry; a replacer or indent; a top-level value that may be `undefined`)
 * stays the opaque external, and a value that is not exact is refused first (T-P3-04, `TSL-E305`). `JSON.parse` stays a
 * refused boundary: its result is `any`, and `unknown` is not modelled in v0 (`TSL-E100` / `TSL-E101`). Tested at
 * `extractProgram`. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/adapter-json/tsconfig.json"

let cached: Promise<ExtractResult> | undefined
const extracted = (): Promise<ExtractResult> => (cached ??= extractProgram(TSCONFIG, { repoRoot: repositoryRoot() }))

function outcomeOf(result: ExtractResult, name: string): { readonly status: string; readonly codes: readonly string[] } {
  const found = result.outcomes.find((o) => o.decl.endsWith(`#${name}`))
  if (found === undefined) throw new Error(`no outcome for ${name}`)
  return { status: found.status, codes: found.codes.map(String) }
}

function fn(result: ExtractResult, name: string): TsirFunction {
  const found = result.program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (found === undefined) throw new Error(`no function ${name}`)
  return found
}

/** The `JSON.stringify` calls of a function: the libCall form, or the opaque external. */
function stringifyCalls(f: TsirFunction): TsirExpr[] {
  const out: TsirExpr[] = []
  walkStmts(f.body, {
    expr: (e) => {
      if ((e.k === "libCall" && e.model === "lib:es/JSON#stringify") || (e.k === "extCall" && e.ext === "x:es/JSON#stringify")) out.push(e)
    },
  })
  return out
}

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }

const ADMITTED: Readonly<Record<string, TsirType>> = {
  okNum: NUM,
  okStr: STR,
  okBool: { k: "bool" },
  okLit: { k: "lit", value: "a\u0001" },
  okNullable: { k: "option", some: NUM, none: "null" },
  okArray: { k: "array", elem: NUM, readonly: false },
  okNested: { k: "array", elem: { k: "array", elem: STR, readonly: false }, readonly: false },
  okUndefinedElement: { k: "array", elem: { k: "option", some: STR, none: "undef" }, readonly: false },
  okTuple: { k: "tuple", elems: [{ k: "bool" }, NUM], readonly: false },
  okNarrowedAlias: { k: "lit", value: "low" },
}

describe("JSON.stringify of a modelled value is the JSON.stringify form", () => {
  it.each(Object.keys(ADMITTED))("%s is extracted and lowers to the form, typed by its argument", async (name) => {
    const result = await extracted()
    expect(outcomeOf(result, name)).toEqual({ status: "extracted", codes: [] })
    const calls = stringifyCalls(fn(result, name))
    expect(calls).toHaveLength(1)
    const call = calls[0]!
    expect(call.k).toBe("libCall")
    if (call.k !== "libCall") throw new Error("unreachable")
    expect(call.form).toBe("JSON.stringify")
    expect(call.receiver).toBeNull()
    expect(call.args.map((a) => a.type)).toEqual([ADMITTED[name]])
    expect(call.type).toEqual(STR)
  })

  it("the catalogue row of JSON.stringify carries the form, and JSON.parse none", () => {
    const stringify = builtinRefOfOrigin({ k: "lib", name: "es/JSON#stringify" })
    const parse = builtinRefOfOrigin({ k: "lib", name: "es/JSON#parse" })
    expect(stringify).toBeDefined()
    expect(parse).toBeDefined()
    expect(builtinRow(stringify!).forms.map((f) => f.id)).toEqual(["JSON.stringify"])
    expect(builtinRow(parse!).forms).toEqual([])
  })
})

describe("a shape the form does not model stays the opaque external", () => {
  it.each(["opaqueRecord", "opaqueIndent", "opaqueMaybeUndefined"])("%s is extracted with the opaque JSON.stringify external", async (name) => {
    const result = await extracted()
    expect(outcomeOf(result, name).status).toBe("extracted")
    const calls = stringifyCalls(fn(result, name))
    expect(calls.map((c) => c.k)).toEqual(["extCall"])
  })

  it("the form's admission, type by type", () => {
    const admitted: TsirType[] = [NUM, STR, { k: "bool" }, { k: "null" }, { k: "lit", value: 1 }, { k: "lit", value: true }, { k: "tuple", elems: [], readonly: true }, { k: "array", elem: { k: "undef" }, readonly: true }]
    for (const type of admitted) expect(jsonStringifyRejection(type, false), JSON.stringify(type)).toBeUndefined()
    const rejected: TsirType[] = [
      { k: "undef" },
      { k: "void" },
      { k: "bigint" },
      { k: "option", some: NUM, none: "undef" },
      { k: "ref", decl: "t:a.ts#Point" },
      { k: "array", elem: { k: "ref", decl: "t:a.ts#Point" }, readonly: false },
      { k: "tuple", elems: [NUM, { k: "bigint" }], readonly: false },
      { k: "map", key: STR, value: NUM },
      { k: "set", elem: NUM },
      { k: "fn", params: [], result: NUM, throws: null },
    ]
    for (const type of rejected) expect(jsonStringifyRejection(type, false), JSON.stringify(type)).toBeTypeOf("string")
    // As an array or tuple element, `undefined` and `T | undefined` serialize as `null`.
    expect(jsonStringifyRejection({ k: "undef" }, true)).toBeUndefined()
    expect(jsonStringifyRejection({ k: "option", some: NUM, none: "undef" }, true)).toBeUndefined()
  })
})

describe("the exactness rule and the JSON.parse boundary refuse first", () => {
  it.each([
    ["refusedParamRecord", "TSL-E305"],
    ["refusedParamArray", "TSL-E305"],
    ["refusedMap", "TSL-E305"],
    ["refusedParse", "TSL-E101"],
    ["refusedParseCast", "TSL-E100"],
  ])("%s is refused %s", async (name, code) => {
    const result = await extracted()
    expect(outcomeOf(result, name)).toEqual({ status: "refused", codes: [code] })
  })
})
