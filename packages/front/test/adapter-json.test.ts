import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirType } from "@ts-lean/tsir"
import { walkStmts } from "@ts-lean/tsir"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import { builtinRow, builtinRefOfOrigin, declResolver, formById, jsonParseShape, jsonStringifyRejection, jsonStringifyShape } from "@ts-lean/tsir/builtins"
import type { JsonParseShape, JsonShape, JsonWitness } from "@ts-lean/tsir/builtins"
import { extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-P5-06 (ADR-EL-016): the JSON adapter. `JSON.stringify(v)` of a value built from numbers, strings, booleans, `null`,
 * arrays and tuples (and, as an element, `undefined`) is the catalogue's `JSON.stringify` form, which the translator
 * emits as `TsLean.Json.stringify <encoder> v` (`lean/TsLean/Lib/Json.lean`). Every other shape (a record, whose JSON
 * follows a runtime key order the model does not carry; a replacer or indent) stays the opaque external, unless its result
 * may be `undefined` (`TSL-E214`, T-P6-94: `json-stringify-absent.test.ts`) or the value is not exact (T-P3-04, `TSL-E305`). `JSON.parse` (T-P5-09)
 * is the catalogue's `JSON.parse` form where its call site types the `any` result: `unknown` where the context takes an
 * `unknown` value (verified guards inspect it, T-P0-45), the target of the ASSUMED cast `JSON.parse(s) as T` (decoded by
 * the model). Everywhere else its result stays `any` (`TSL-E100`). Tested at `extractProgram`. */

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

  it("the catalogue rows of JSON.stringify and JSON.parse carry their forms; only the parse throws (a SyntaxError)", () => {
    const stringify = builtinRefOfOrigin({ k: "lib", name: "es/JSON#stringify" })
    const parse = builtinRefOfOrigin({ k: "lib", name: "es/JSON#parse" })
    expect(stringify).toBeDefined()
    expect(parse).toBeDefined()
    expect(builtinRow(stringify!).forms.map((f) => f.id)).toEqual(["JSON.stringify"])
    expect(builtinRow(parse!).forms.map((f) => f.id)).toEqual(["JSON.parse"])
    expect(formById("JSON.stringify").throws).toBeUndefined()
    expect(formById("JSON.parse").throws).toBe("SyntaxError")
  })
})

describe("a shape the form does not model stays the opaque external", () => {
  it.each(["opaqueIndent", "opaqueRecordOrders"])("%s is extracted with the opaque JSON.stringify external", async (name) => {
    const result = await extracted()
    expect(outcomeOf(result, name).status).toBe("extracted")
    const calls = stringifyCalls(fn(result, name))
    expect(calls.map((c) => c.k)).toEqual(["extCall"])
  })

  it("a record whose key order neither the call nor the run has is refused TSL-E214 (T-P6-293)", async () => {
    expect(outcomeOf(await extracted(), "opaqueRecordLocal")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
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

describe("a value that may be `undefined`, and one that is not exact, are refused", () => {
  it.each([
    ["refusedMaybeUndefined", "TSL-E214"],
    ["refusedParamRecord", "TSL-E305"],
    ["refusedParamArray", "TSL-E305"],
    ["refusedMap", "TSL-E305"],
    ["refusedRecordFieldLocal", "TSL-E305"],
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

/** T-P5-09: the `JSON.parse` boundary. */
describe("JSON.parse typed at its call site", () => {
  /** The `JSON.parse` calls of a function: the libCall form, or the opaque external. */
  function parseCalls(f: TsirFunction): TsirExpr[] {
    const out: TsirExpr[] = []
    walkStmts(f.body, {
      expr: (e) => {
        if ((e.k === "libCall" && e.model === "lib:es/JSON#parse") || (e.k === "extCall" && e.ext === "x:es/JSON#parse")) out.push(e)
      },
    })
    return out
  }
  /** The cast nodes (`assumeCast`) of a function whose operand is a `JSON.parse` call. */
  function parseCasts(f: TsirFunction): Extract<TsirExpr, { readonly k: "assumeCast" }>[] {
    const out: Extract<TsirExpr, { readonly k: "assumeCast" }>[] = []
    walkStmts(f.body, { expr: (e) => (e.k === "assumeCast" && e.arg.k === "libCall" && e.arg.model === "lib:es/JSON#parse" ? out.push(e) : undefined) })
    return out
  }
  const SYNTAX_ERROR: TsirType = { k: "opaque", origin: { k: "lib", name: "es/SyntaxError" } }

  it.each(["parseGuarded", "parseReturned", "parseBlockReturned", "parseArgument", "parseParenthesized"])(
    "%s: a result taken as `unknown` is the form, typed `unknown`, and the function throws a SyntaxError",
    async (name) => {
      const result = await extracted()
      expect(outcomeOf(result, name)).toEqual({ status: "extracted", codes: [] })
      const f = fn(result, name)
      const calls = parseCalls(f)
      expect(calls).toHaveLength(1)
      const call = calls[0]!
      if (call.k !== "libCall") throw new Error(`${name}: not the form`)
      expect(call.form).toBe("JSON.parse")
      expect(call.type).toEqual(UNKNOWN_TYPE)
      expect(call.args.map((a) => a.type)).toEqual([STR])
      expect(f.throws).toEqual(SYNTAX_ERROR)
      expect(parseCasts(f)).toEqual([])
    },
  )

  const CAST_TARGETS: Readonly<Record<string, TsirType>> = {
    castPoint: { k: "ref", decl: "t:packages/front/test/fixtures/adapter-json/input.ts#Point" },
    castTagged: { k: "ref", decl: "t:packages/front/test/fixtures/adapter-json/input.ts#Tagged" },
    castNumbers: { k: "array", elem: NUM, readonly: true },
    castNullable: { k: "option", some: STR, none: "null" },
    castBool: { k: "bool" },
    castNull: { k: "null" },
    castAngle: NUM,
    castParenthesized: NUM,
  }

  it.each(Object.keys(CAST_TARGETS))("%s: the cast is an assumeCast over the form typed at the target, with a located `cast` assumption", async (name) => {
    const result = await extracted()
    expect(outcomeOf(result, name)).toEqual({ status: "extracted", codes: [] })
    const f = fn(result, name)
    const casts = parseCasts(f)
    expect(casts).toHaveLength(1)
    const cast = casts[0]!
    const target = CAST_TARGETS[name]!
    expect(cast.to).toEqual(target)
    expect(cast.arg.type).toEqual(target)
    if (cast.arg.k !== "libCall") throw new Error("unreachable")
    expect(cast.arg.form).toBe("JSON.parse")
    const module = result.program.modules.find((m) => m.functions.includes(f))!
    const assumption = module.assumptions.find((a) => a.id === cast.assumption)
    expect(assumption?.k).toBe("cast")
    expect(assumption?.span.line).toBe(cast.span.line)
    expect(f.throws).toEqual(SYNTAX_ERROR)
  })

  it.each([
    // the result stays `any` where the position does not take an `unknown` value or a cast
    ["refusedParse", "TSL-E100"],
    ["refusedParseTyped", "TSL-E100"],
    ["refusedParseAssigned", "TSL-E100"],
    // a callee has no contextual type: the call is not typed, and calling its `any` result is refused by the call lowering
    ["refusedParseCallee", "TSL-E213"],
    // a reviver calls user code: no form (the reviver itself is typed, no `any` of its own)
    ["refusedParseReviver", "TSL-E100"],
    // `String(…)` takes `any`: the result stays `any`, and the global call has no form for it
    ["refusedParseAnyArgument", "TSL-E214"],
    // a cast target the type mapper refuses has no decoder: the `any` stays
    ["refusedParseCastSymbol", "TSL-E100"],
    ["refusedParseCastSymbolField", "TSL-E100"],
    // a cast target with no decoder
    ["refusedParseCastMap", "TSL-E100"],
    ["refusedParseCastTuple", "TSL-E100"],
    ["refusedParseCastLiteral", "TSL-E100"],
    ["refusedParseCastEnum", "TSL-E100"],
    ["refusedParseCastUnion", "TSL-E100"],
    ["refusedParseCastUndefined", "TSL-E100"],
    ["refusedParseCastRecursive", "TSL-E100"],
    // an `unknown` result is inspected only: a later cast or an unnarrowed read is no inspection
    ["refusedParseCastUnknown", "TSL-E101"],
    ["refusedParseFieldRead", "TSL-E101"],
  ])("%s is refused %s", async (name, code) => {
    const result = await extracted()
    expect(outcomeOf(result, name)).toEqual({ status: "refused", codes: [code] })
  })

  it("the cast targets that have a decoder, shape by shape", () => {
    const point = { k: "ref", decl: "t:a.ts#Point" } as const
    const types = declResolver(
      new Map([
        ["t:a.ts#Point", { k: "record", id: "t:a.ts#Point", name: "Point", exact: true, fields: [{ name: "x", type: NUM, optional: false }, { name: "y", type: { k: "option", some: STR, none: "undef" }, optional: false }, { name: "z", type: { k: "bool" }, optional: true }] }],
        ["t:a.ts#Loop", { k: "record", id: "t:a.ts#Loop", name: "Loop", exact: true, fields: [{ name: "next", type: { k: "option", some: { k: "ref", decl: "t:a.ts#Loop" }, none: "null" }, optional: false }] }],
        ["t:a.ts#Both", { k: "record", id: "t:a.ts#Both", name: "Both", exact: true, fields: [{ name: "a", type: { k: "option", some: NUM, none: "null" }, optional: true }] }],
        ["t:a.ts#Never", { k: "record", id: "t:a.ts#Never", name: "Never", exact: true, fields: [{ name: "u", type: { k: "undef" }, optional: false }] }],
      ] as never),
    )
    const shape = (t: TsirType): JsonParseShape | string => jsonParseShape(t, types)
    expect(shape(NUM)).toEqual({ k: "num" })
    expect(shape({ k: "null" })).toEqual({ k: "nil" })
    expect(shape({ k: "option", some: { k: "array", elem: STR, readonly: false }, none: "null" })).toEqual({ k: "nullable", some: { k: "array", elem: { k: "str" } } })
    expect(shape(point)).toEqual({
      k: "object",
      record: point,
      fields: [
        { key: "x", value: { k: "num" }, optional: false },
        { key: "y", value: { k: "str" }, optional: true },
        { key: "z", value: { k: "bool" }, optional: true },
      ],
    })
    const rejected: TsirType[] = [
      { k: "undef" },
      { k: "option", some: NUM, none: "undef" },
      { k: "option", some: { k: "option", some: NUM, none: "null" }, none: "null" },
      { k: "lit", value: 1 },
      { k: "tuple", elems: [NUM], readonly: false },
      { k: "map", key: STR, value: NUM },
      { k: "set", elem: NUM },
      { k: "bigint" },
      UNKNOWN_TYPE,
      { k: "ref", decl: "t:a.ts#Loop" },
      { k: "ref", decl: "t:a.ts#Both" },
      { k: "ref", decl: "t:a.ts#Never" },
      { k: "ref", decl: "t:a.ts#Missing" },
    ]
    for (const type of rejected) expect(shape(type), JSON.stringify(type)).toBeTypeOf("string")
  })

  it("the form's judgement: one string argument, a result `unknown` or a decodable target", () => {
    const form = formById("JSON.parse")
    const types = { resolve: (t: TsirType) => t }
    const call = (args: readonly TsirType[], result: TsirType, receiver: TsirType | null = null) => form.accepts({ receiver, args, result }, types)
    expect(call([STR], UNKNOWN_TYPE)).toBeUndefined()
    expect(call([{ k: "lit", value: "1" }], NUM)).toBeUndefined()
    expect(call([STR], { k: "array", elem: STR, readonly: true })).toBeUndefined()
    expect(call([NUM], UNKNOWN_TYPE)).toBeTypeOf("string")
    expect(call([{ k: "option", some: STR, none: "null" }], UNKNOWN_TYPE)).toBeTypeOf("string")
    expect(call([STR], { k: "map", key: STR, value: NUM })).toBeTypeOf("string")
    expect(call([STR], UNKNOWN_TYPE, STR)).toBeTypeOf("string")
    expect(form.args).toEqual({ min: 1, max: 1 })
  })
})
