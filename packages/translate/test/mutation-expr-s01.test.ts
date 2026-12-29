import { describe, expect, it } from "vitest"

import type { TsirConst, TsirExpr, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { allNumOpsCovered, indentBlock, isMonadic, NUM_OPS } from "../src/expr.ts"
import { translateOne } from "./support/translate-one.ts"

/** In-process coverage of the head of the expression emitter (`src/expr.ts`, from the imports to the line before
 * `emitExprInner`: Stryker slice s01, T-P2-83). Each case states an emitter rule, not a mutant's text:
 * - every TSIR `NumOp` has a `TsLean.JsNum` row (`allNumOpsCovered` is false as soon as one op has none);
 * - the fallibility table (`isMonadic`): an index read binds through either operand, or when it narrows its `Option` to
 *   a non-optional type; a tuple read is a projection that binds only through its operands;
 * - `indentBlock` indents every non-empty line of a multi-line block and leaves empty lines empty;
 * - a record literal with no field is `({ } : T)`; a structure update lists every field in one `with` when no value but
 *   the last spans lines;
 * - a local or constant of a union of primitive members (`typeofUnion`, T-P6-08), or of an `Option` of one, read at one
 *   of its kinds is unwrapped and narrowed to that kind, a wrong narrowing a model failure (`getDM`);
 * - a module constant whose declared type holds a function type (directly, or in an option, array, set, map key or
 *   value, or tuple) is ascribed its type where its `Option` is unwrapped, so Lean can infer its error type (T-FLOW-17);
 *   a constant whose type holds no function stays the plain reference;
 * - a comparison of a local declared optional with a nil constant tests the Lean option itself, even where the checker
 *   narrowed the local's type (it is never unwrapped first);
 * - `null`/`undefined` cast to an option type is `none` ascribed with the cast's option type (T-BLT-34), except when the
 *   payload is `opaque`. */

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const NULL = { k: "null" } as TsirType
const FAIL = "(TsLean.failModel TsLean.ModelError.unsupported)"
const id = (name: string): string => `t:input.ts#${name}`
const R = (name: string): TsirType => ({ k: "ref", decl: id(name) }) as TsirType
const option = (some: TsirType, none: "undef" | "null" = "undef"): TsirType => ({ k: "option", some, none }) as TsirType
const fn = (params: TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null }) as TsirType
const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false }) as TsirType
const tuple = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false }) as TsirType
const rec = (name: string, fields: ReadonlyArray<readonly [string, TsirType]>): TsirTypeDecl =>
  ({ k: "record", id: id(name), name, fields: fields.map(([n, type]) => ({ name: n, type, optional: false })), exact: false }) as unknown as TsirTypeDecl
const typeofUnion = (name: string, members: TsirType[]): TsirTypeDecl => ({ k: "typeofUnion", id: id(name), name, members }) as unknown as TsirTypeDecl
const expr = (fields: object): TsirExpr => ({ span: SPAN, ...fields }) as unknown as TsirExpr
const v = (ref: string, type: TsirType): TsirExpr => expr({ k: "var", ref, type })
const num = (n: number): TsirExpr => expr({ k: "lit", value: n, type: NUM })
const nul = expr({ k: "lit", value: null, type: NULL })
const call = (type: TsirType): TsirExpr => expr({ k: "call", callee: "v:input.ts#f", args: [], type })
const index = (arr: TsirExpr, at: TsirExpr, type: TsirType): TsirExpr => expr({ k: "index", arr, index: at, type })
const constant = (name: string, type: TsirType): TsirConst => ({ id: `v:input.ts#${name}`, name, exported: true, type, value: nul, span: SPAN }) as unknown as TsirConst
const body = (...args: Parameters<typeof translateOne>): string => translateOne(...args).bodyLines.join("\n")

describe("every NumOp has a JsNum row", () => {
  it("holds for the table's own ops and fails for an op without a row", () => {
    expect(allNumOpsCovered(NUM_OPS)).toBe(true)
    expect(allNumOpsCovered(["add", "pow"])).toBe(false)
    expect(allNumOpsCovered(["pow", "add"])).toBe(false)
  })
})

describe("isMonadic: index reads", () => {
  const ARR = array(NUM)
  const pureArr = v("l:xs", ARR)
  const pureAt = num(0)

  it("an array read binds through a fallible array operand, even at an optional type", () => {
    expect(isMonadic(index(call(ARR), pureAt, option(NUM)))).toBe(true)
  })

  it("an array read binds through a fallible index operand alone", () => {
    expect(isMonadic(index(pureArr, call(NUM), option(NUM)))).toBe(true)
  })

  it("an array read of pure operands is pure at an optional or nil type and binds when narrowed", () => {
    expect(isMonadic(index(pureArr, pureAt, option(NUM)))).toBe(false)
    expect(isMonadic(index(pureArr, pureAt, { k: "undef" } as TsirType))).toBe(false)
    expect(isMonadic(index(pureArr, pureAt, NUM))).toBe(true)
  })

  it("a tuple read is a projection: it binds through a fallible operand only", () => {
    const TUP = tuple(NUM, STR)
    expect(isMonadic(index(call(TUP), pureAt, NUM))).toBe(true)
    expect(isMonadic(index(v("l:t", TUP), call(NUM), NUM))).toBe(true)
    expect(isMonadic(index(v("l:t", TUP), pureAt, NUM))).toBe(false)
  })
})

describe("indentBlock", () => {
  it("indents every non-empty line of a multi-line block and keeps empty lines empty", () => {
    expect(indentBlock(["a\n\nb", "c"], 2)).toEqual(["  a", "", "  b", "  c"])
  })
})

describe("record terms", () => {
  it("a record literal with no field is the empty structure instance", () => {
    expect(body({ expr: expr({ k: "object", decl: id("E"), fields: [], type: R("E") }) }, { types: [rec("E", [])] })).toBe("return ({ } : TsLeanCorpus.Input.Record_E)")
  })

  it("a structure update with single-line values lists every field in one `with`", () => {
    const update = expr({ k: "spreadUpdate", base: v("l:q", R("Q")), fields: [{ name: "a", value: num(1) }, { name: "b", value: num(2) }], type: R("Q") })
    expect(body({ expr: update }, { types: [rec("Q", [["a", NUM], ["b", NUM]])], params: { q: R("Q") } })).toBe(
      "return ({ q with a := (TsLean.JsNum.int 1), b := (TsLean.JsNum.int 2) } : TsLeanCorpus.Input.Record_Q)",
    )
  })
})

describe("a union of primitive members read at one of its kinds", () => {
  const types = [typeofUnion("SN", [STR, NUM])]

  it("a local of the union is narrowed to the kind", () => {
    expect(body({ expr: v("l:x", STR) }, { types, params: { x: R("SN") } })).toBe(
      [`let x_kind_1 ← (TsLeanCorpus.Input.Sum_SN.tsAs_string x).getDM ${FAIL}`, "return x_kind_1"].join("\n"),
    )
  })

  it.each([
    ["string", STR],
    ["number", NUM],
  ] as const)("a local of an Option of the union is unwrapped, then narrowed to the kind (%s)", (kind, type) => {
    expect(body({ expr: v("l:x", type) }, { types, params: { x: option(R("SN")) } })).toBe(
      [`let x_some_1 ← x.getDM ${FAIL}`, `let x_kind_2 ← (TsLeanCorpus.Input.Sum_SN.tsAs_${kind} x_some_1).getDM ${FAIL}`, "return x_kind_2"].join("\n"),
    )
  })

  it("a local of an Option of a primitive is only unwrapped", () => {
    expect(body({ expr: v("l:x", NUM) }, { params: { x: option(NUM) } })).toBe([`let x_some_1 ← x.getDM ${FAIL}`, "return x_some_1"].join("\n"))
  })
})

describe("an optional module constant is ascribed its type when that type holds a function", () => {
  const F = fn([NUM], NUM)
  const read = (type: TsirType): string => body({ expr: v("v:input.ts#C", type) }, { constants: [constant("C", option(type))] })
  const ascribed = (leanType: string): string => [`let C_some_1 ← (TsLeanCorpus.Input.C : (Option ${leanType})).getDM ${FAIL}`, "return C_some_1"].join("\n")
  const plain = [`let C_some_1 ← TsLeanCorpus.Input.C.getDM ${FAIL}`, "return C_some_1"].join("\n")

  it.each([
    ["a function", F, "(TsLean.JsNum → TsLean.JsResult ε TsLean.JsNum)"],
    ["an array of functions", array(F), "(List (TsLean.JsNum → TsLean.JsResult ε TsLean.JsNum))"],
    ["a set of functions", { k: "set", elem: F } as TsirType, "TsLean.JsSet"],
    ["a map to functions", { k: "map", key: STR, value: F } as TsirType, "(TsLean.JsMap (TsLean.JsNum → TsLean.JsResult ε TsLean.JsNum))"],
    ["a map keyed by functions", { k: "map", key: F, value: STR } as TsirType, "(TsLean.JsMap TsLean.JsString)"],
    ["a tuple with a function", tuple(NUM, F), "(TsLean.JsNum × (TsLean.JsNum → TsLean.JsResult ε TsLean.JsNum))"],
  ] as const)("%s", (_name, type, leanType) => {
    expect(read(type)).toBe(ascribed(leanType))
  })

  it.each([
    ["a number", NUM],
    ["an array of numbers", array(NUM)],
    ["a set of numbers", { k: "set", elem: NUM } as TsirType],
    ["a map of strings to numbers", { k: "map", key: STR, value: NUM } as TsirType],
    ["a tuple without a function", tuple(NUM, STR)],
  ] as const)("but not when it holds none: %s", (_name, type) => {
    expect(read(type)).toBe(plain)
  })
})

describe("comparing an optional local with a nil constant tests the option itself", () => {
  const ON = option(NUM, "null")
  const isNull = (l: TsirExpr): TsirExpr => expr({ k: "eq", strict: true, negate: false, l, r: nul, type: BOOL })

  it("at its declared option type", () => {
    expect(body({ expr: isNull(v("l:x", ON)) }, { params: { x: ON } })).toBe("return (x).isNone")
  })

  it("and at a type the checker narrowed (never unwrapped first)", () => {
    expect(body({ expr: isNull(v("l:x", NUM)) }, { params: { x: ON } })).toBe("return (x).isNone")
  })
})

describe("null cast to an option type", () => {
  const types = [rec("P", [["n", NUM]])]
  const cast = (to: TsirType): TsirExpr => expr({ k: "assumeCast", arg: nul, to, assumption: "a:cast.1", type: to })

  it.each([
    ["a record", option(R("P"), "null"), "(none : (Option TsLeanCorpus.Input.Record_P))"],
    ["a number", option(NUM, "null"), "(none : (Option TsLean.JsNum))"],
  ] as const)("is `none` ascribed with the cast's option type (payload %s)", (_name, to, term) => {
    expect(body({ expr: cast(to) }, { types })).toBe(["-- assumeCast a:cast.1", `return ${term}`].join("\n"))
  })

  it("stays the bare `none` for an opaque payload", () => {
    expect(body({ expr: cast(option({ k: "opaque", origin: { k: "lib", name: "es/Error" } } as unknown as TsirType, "null")) }, { types })).toBe(["-- assumeCast a:cast.1", "return none"].join("\n"))
  })

  it("a non-null assertion of a local unwraps it and adds no ascription", () => {
    const ON = option(NUM, "null")
    const assert = expr({ k: "assumeCast", arg: v("l:x", ON), to: NUM, assumption: "a:nonNull.1", type: NUM })
    expect(body({ expr: assert }, { params: { x: ON } })).toBe([`let nonNull_1 ← x.getDM ${FAIL}`, "-- assumeCast a:nonNull.1", "return nonNull_1"].join("\n"))
  })
})
