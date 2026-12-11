import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirType } from "@ts-lean/tsir"
import { walkStmts } from "@ts-lean/tsir"
import { builtinRow, builtinRefOfOrigin, declResolver, jsonStringifyRejection, jsonStringifyShape } from "@ts-lean/tsir/builtins"
import type { JsonShape, JsonWitness } from "@ts-lean/tsir/builtins"
import { extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-P5-06 (ADR-EL-016): the JSON adapter. `JSON.stringify(v)` of a value built from numbers, strings, booleans, `null`,
 * arrays and tuples (and, as an element, `undefined`) is the catalogue's `JSON.stringify` form, which the translator
 * emits as `TsLean.Json.stringify <encoder> v` (`lean/TsLean/Lib/Json.lean`). Every other shape (a record, whose JSON
 * follows a runtime key order the model does not carry; a replacer or indent; a top-level value that may be `undefined`)
 * stays the opaque external, and a value that is not exact is refused first (T-P3-04, `TSL-E305`). `JSON.parse` stays a
 * refused boundary: its result is `any` (`TSL-E100`), even where it lands in an `unknown` local (T-P0-45). Tested at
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
  it.each(["opaqueIndent", "opaqueMaybeUndefined", "opaqueRecordLocal", "opaqueRecordOrders"])("%s is extracted with the opaque JSON.stringify external", async (name) => {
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
    // `JSON.parse` returns `any` (ADR-EL-006): the `unknown` local is inspected (T-P0-45), its `any` initializer is not.
    ["refusedParse", "TSL-E100"],
    ["refusedRecordFieldLocal", "TSL-E305"],
    ["refusedParseCast", "TSL-E100"],
  ])("%s is refused %s", async (name, code) => {
    const result = await extracted()
    expect(outcomeOf(result, name)).toEqual({ status: "refused", codes: [code] })
  })
})

/** T-P5-10: a record's JSON follows the RUNTIME key order of the object. It is modelled where that order is known: the
 * value is an object literal (at every nesting level), whose keys serialize in spelling order, array index keys first in
 * ascending numeric order (`OrdinaryOwnPropertyKeys`). Everywhere else the call stays the opaque external. */
describe("JSON.stringify of a record built by an object literal", () => {
  /** The keys of every object node of a shape, in order. */
  function keysOf(shape: JsonShape): unknown {
    switch (shape.k) {
      case "object":
        return shape.members.map((m) => [m.key, m.omitNone ? "omit" : "keep", keysOf(m.value)])
      case "array":
        return [keysOf(shape.elem)]
      case "nullable":
        return keysOf(shape.some)
      case "tuple":
        return shape.elems.map(keysOf)
      default:
        return shape.k
    }
  }

  function shapeOf(result: ExtractResult, name: string): JsonShape | string {
    const call = stringifyCalls(fn(result, name))[0]
    if (call === undefined || call.k !== "libCall") throw new Error(`${name}: no JSON.stringify form`)
    const types = declResolver(new Map(result.program.modules.flatMap((m) => m.types).map((d) => [d.id, d])))
    return jsonStringifyShape(call.args[0]!.type, false, call.args[0]!, types)
  }

  it.each([
    ["okRecord", [["a", "keep", "num"]]],
    ["okRecordOutOfOrder", [["y", "keep", "str"], ["x", "keep", "num"]]],
    ["okRecordNested", [["name", "keep", "str"], ["at", "keep", [["y", "keep", "num"], ["x", "keep", "num"]]], ["tags", "keep", ["str"]]]],
    ["okRecordArray", [[["b", "keep", "num"], ["a", "keep", "str"]]]],
    ["okRecordIndexKeys", [["2", "keep", "num"], ["10", "keep", "num"], ["b", "keep", "num"], ["a", "keep", "num"]]],
    ["okRecordAbsent", [["a", "omit", "num"], ["b", "keep", "nil"]]],
    ["okEnumField", [["level", "keep", "str"]]],
    ["okEnum", "str"],
    ["okEnumArray", ["str"]],
  ] as const)("%s is the form, its keys in the literal's runtime order", async (name, keys) => {
    const result = await extracted()
    expect(outcomeOf(result, name)).toEqual({ status: "extracted", codes: [] })
    const shape = shapeOf(result, name)
    if (typeof shape === "string") throw new Error(shape)
    expect(keysOf(shape)).toEqual(keys)
  })

  const P = "t:a.ts#P" as const
  const Q = "t:a.ts#Q" as const
  const NUM_T: TsirType = { k: "num" }
  const decls = new Map([
    [P, { k: "record" as const, id: P, name: "P", exact: true, fields: [{ name: "x", type: NUM_T, optional: false }, { name: "y", type: NUM_T, optional: false }] }],
    [Q, { k: "record" as const, id: Q, name: "Q", exact: true, fields: [{ name: "q", type: { k: "option" as const, some: NUM_T, none: "null" as const }, optional: true }, { name: "self", type: { k: "array" as const, elem: { k: "ref" as const, decl: Q }, readonly: false }, optional: false }] }],
  ])
  const types = declResolver(decls)
  const span = { file: "a.ts", start: 0, end: 0, line: 1, column: 1 }
  const num: TsirExpr = { k: "lit", value: 1, type: NUM_T, span }
  const obj = (decl: typeof P | typeof Q, ...names: string[]): TsirExpr => ({ k: "object", decl, fields: names.map((name) => ({ name, value: num })), type: { k: "ref", decl }, span })
  const arrayOf = (elem: TsirType, ...items: TsirExpr[]): TsirExpr => ({ k: "array", items: items.map((value) => ({ k: "item", value })), type: { k: "array", elem, readonly: false }, span })
  const PT: TsirType = { k: "ref", decl: P }
  const QT: TsirType = { k: "ref", decl: Q }
  const shape = (type: TsirType, witness: JsonWitness): unknown => {
    const s = jsonStringifyShape(type, false, witness, types)
    return typeof s === "string" ? s : keysOf(s)
  }

  it("the literal's spelling is the order, whatever the declaration's", () => {
    expect(shape(PT, obj(P, "y", "x"))).toEqual([["y", "keep", "num"], ["x", "keep", "num"]])
    expect(shape(PT, obj(P, "x", "y"))).toEqual([["x", "keep", "num"], ["y", "keep", "num"]])
  })

  it("a record whose construction is not an object literal is not modelled", () => {
    expect(shape(PT, "unknown")).toMatch(/key ORDER/)
    expect(shape(PT, { k: "var", ref: "l:p", type: PT, span })).toMatch(/key ORDER/)
    expect(shape({ k: "array", elem: PT, readonly: false }, { k: "var", ref: "l:ps", type: { k: "array", elem: PT, readonly: false }, span })).toMatch(/key ORDER/)
    // no resolver or no witness: the T-P5-06 admission (a named type is never modelled)
    expect(jsonStringifyRejection(PT, false)).toBeTypeOf("string")
    expect(jsonStringifyRejection(PT, false, obj(P, "x", "y"))).toBeTypeOf("string")
  })

  it("an array of literals is modelled only when every literal lists its keys in one order", () => {
    const ps: TsirType = { k: "array", elem: PT, readonly: false }
    expect(shape(ps, arrayOf(PT, obj(P, "y", "x"), obj(P, "y", "x")))).toEqual([[["y", "keep", "num"], ["x", "keep", "num"]]])
    expect(shape(ps, arrayOf(PT, obj(P, "x", "y"), obj(P, "y", "x")))).toMatch(/different orders/)
    // an empty array literal is never serialized element-wise: the declaration order
    expect(shape(ps, arrayOf(PT))).toEqual([[["x", "keep", "num"], ["y", "keep", "num"]]])
  })

  it("a key spelled twice, a key the record does not declare, an optional nullable field and an unwitnessed recursion are not modelled", () => {
    expect(shape(PT, obj(P, "x", "y", "x"))).toMatch(/twice/)
    expect(shape(PT, obj(P, "x", "y", "z"))).toMatch(/not a field/)
    expect(shape(QT, obj(Q, "q"))).toMatch(/optional field "q"/)
    expect(shape(QT, "absent")).toMatch(/optional field "q"|recursive/)
  })

  it("a null value of a record type is never serialized: its encoder is the declaration order", () => {
    const nullable: TsirType = { k: "option", some: PT, none: "null" }
    expect(shape(nullable, { k: "lit", value: null, type: { k: "null" }, span })).toEqual([["x", "keep", "num"], ["y", "keep", "num"]])
    expect(shape(nullable, "unknown")).toMatch(/key ORDER/)
  })
})
