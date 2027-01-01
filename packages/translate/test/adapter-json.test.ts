import { describe, expect, it } from "vitest"
import type { TsirConst, TsirExpr, TsirType } from "@ts-lean/tsir"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import { declResolver, jsonParseShape, jsonStringifyShape } from "@ts-lean/tsir/builtins"
import { decoderOf, encoderOf, JSON_PARSE_NAMES, JSON_PARSE_ROW, JSON_STRINGIFY_ROW } from "../src/adapters/json.ts"
import { FACADE } from "../src/facade.ts"
import { runConstant, show } from "../src/model-run.ts"
import { TranslatorRefusal } from "../src/refusal.ts"
import { indexProgram } from "../src/program.ts"
import { moduleOf } from "./support/translate-one.ts"
import { facadeLeanFor } from "./support/probe-scope.ts"

/** T-P5-06: the JSON adapter's translator half. The `JSON.stringify` facade row spells the encoder of the argument's type
 * from the `TsLean.Json` combinators (`lean/TsLean/Lib/Json.lean`, whose `#guard`s pin it to Node), and the reference
 * run of a module constant (`model-run.ts`) computes what Lean computes: Node's own `JSON.stringify` on every value the
 * form admits. The corpus module `fixtures/apps/json-keys.ts` runs the same rows through real Lean and the DRT gate. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const arr = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
const opt = (some: TsirType, none: "null" | "undef"): TsirType => ({ k: "option", some, none })

/** The encoder of a value of `type` whose construction is not visible (no record is admitted then). */
function encoderFor(type: TsirType, element: boolean): string {
  const shape = jsonStringifyShape(type, element, "unknown", { resolve: (t) => t })
  if (typeof shape === "string") throw new TranslatorRefusal("TSL-E500", shape)
  return encoderOf(shape, LEAN)
}

const LEAN = facadeLeanFor((t) => (t.k === "ref" ? t.decl.slice(t.decl.indexOf("#") + 1) : "?"))

describe("the encoder of each admitted type", () => {
  it("primitives, literals and null", () => {
    expect(encoderFor(NUM, false)).toBe("TsLean.Json.num")
    expect(encoderFor(STR, false)).toBe("TsLean.Json.str")
    expect(encoderFor(BOOL, false)).toBe("TsLean.Json.bool")
    expect(encoderFor({ k: "lit", value: "x" }, false)).toBe("TsLean.Json.str")
    expect(encoderFor({ k: "lit", value: 2 }, false)).toBe("TsLean.Json.num")
    expect(encoderFor({ k: "lit", value: false }, false)).toBe("TsLean.Json.bool")
    expect(encoderFor({ k: "null" }, false)).toBe("TsLean.Json.nil")
    expect(encoderFor(opt(NUM, "null"), false)).toBe("(TsLean.Json.nullable TsLean.Json.num)")
  })

  it("arrays, elements that may be undefined, and right-nested tuples", () => {
    expect(encoderFor(arr(arr(STR)), false)).toBe("(TsLean.Json.array (TsLean.Json.array TsLean.Json.str))")
    expect(encoderFor(arr(opt(STR, "undef")), false)).toBe("(TsLean.Json.array (TsLean.Json.nullable TsLean.Json.str))")
    expect(encoderFor({ k: "tuple", elems: [], readonly: false }, false)).toBe("TsLean.Json.tupleEmpty")
    expect(encoderFor({ k: "tuple", elems: [BOOL], readonly: false }, false)).toBe("(TsLean.Json.tuple (TsLean.Json.tupleLast TsLean.Json.bool))")
    expect(encoderFor({ k: "tuple", elems: [STR, NUM, opt(STR, "null")], readonly: false }, false)).toBe(
      "(TsLean.Json.tuple (TsLean.Json.tupleCons TsLean.Json.str (TsLean.Json.tupleCons TsLean.Json.num (TsLean.Json.tupleLast (TsLean.Json.nullable TsLean.Json.str)))))",
    )
  })

  it("a type the form does not admit is a translator refusal, never a guess", () => {
    for (const type of [{ k: "ref", decl: "t:a.ts#P" }, { k: "undef" }, opt(STR, "undef"), { k: "bigint" }, { k: "lit", value: { bigint: "1" } }, arr({ k: "map", key: STR, value: NUM })] as TsirType[]) {
      expect(() => encoderFor(type, false), JSON.stringify(type)).toThrow(TranslatorRefusal)
    }
  })

  it("the row is the facade's, fallible, applied to the encoder and the value", () => {
    expect(FACADE["JSON.stringify"]).toBe(JSON_STRINGIFY_ROW)
    const call = { form: "JSON.stringify" as const, receiver: null, args: ["x"], bareArgs: ["x"], receiverType: null, argTypes: [arr(NUM)], resultType: STR }
    expect(JSON_STRINGIFY_ROW.emit(call)).toEqual({ fn: "TsLean.Json.stringify", monadic: true, args: ["(TsLean.Json.array TsLean.Json.num)", "x"] })
    expect(JSON_STRINGIFY_ROW.emit({ ...call, argTypes: [{ k: "ref", decl: "t:a.ts#P" }] })).toBeInstanceOf(TranslatorRefusal)
    const union = { resolve: (type: TsirType) => type, members: (type: TsirType) => (type.k === "ref" ? [STR, NUM] : undefined) }
    expect(JSON_STRINGIFY_ROW.emit({ ...call, argTypes: [{ k: "ref", decl: "t:a.ts#U" }], types: union })).toMatchObject({ detail: "`JSON.stringify` of a record or a union has no emission without its Lean names" })
    // Each kind under the constructor of its `typeof`, also one that the front end refuses today (a list is no exact value there).
    const names = { type: () => "U", field: (name: string) => name, fresh: (base: string) => base }
    expect(encoderOf({ k: "union", union: { k: "ref", decl: "t:a.ts#U" }, members: [{ k: "bool" }, { k: "array", elem: { k: "str" } }] }, names)).toBe("(fun (x : U) => match x with | .boolean v => TsLean.Json.bool v | .object v => (TsLean.Json.array TsLean.Json.str) v)")
  })
})

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const at = (e: Record<string, unknown>, type: TsirType): TsirExpr => ({ type, span: SPAN, ...e }) as unknown as TsirExpr
const lit = (value: number | string | boolean | null): TsirExpr =>
  at({ k: "lit", value }, value === null ? { k: "null" } : typeof value === "string" ? STR : typeof value === "boolean" ? BOOL : NUM)
const array = (elem: TsirType, ...items: readonly TsirExpr[]): TsirExpr => at({ k: "array", items: items.map((value) => ({ k: "item", value })) }, arr(elem))
const stringify = (value: TsirExpr): TsirExpr => at({ k: "libCall", model: "lib:es/JSON#stringify", form: "JSON.stringify", receiver: null, args: [value] }, STR)

function run(value: TsirExpr) {
  const target = { id: "v:input.ts#C", name: "C", exported: true, type: STR, value, span: SPAN } as unknown as TsirConst
  return runConstant(target, indexProgram([moduleOf("input.ts", { functions: [], constants: [target] })]))
}

describe("the reference run of JSON.stringify is Node's", () => {
  const cases: readonly [TsirExpr, unknown][] = [
    [lit(-0), -0],
    [lit(NaN), NaN],
    [lit(Infinity), Infinity],
    [lit(42), 42],
    [lit("a\"b\\c\n\u0001\u001f"), "a\"b\\c\n\u0001\u001f"],
    [lit("\ud800x\udfff😀"), "\ud800x\udfff😀"],
    [lit(true), true],
    [lit(null), null],
    [array(opt(NUM, "null"), lit(1), lit(null), lit(-Infinity)), [1, null, -Infinity]],
    [array(arr(STR), array(STR, lit("a")), array(STR)), [["a"], []]],
  ]
  it.each(cases.map(([e, v], i) => [i, e, v] as const))("case %i", (_i, expr, value) => {
    const result = run(stringify(expr))
    expect(result.verdict.k).toBe("completes")
    expect(show(result.value)).toBe(show(JSON.stringify(value)))
  })

  it("a number outside the model fails, as Lean's `num` does", () => {
    expect(run(stringify(lit(2 ** 60))).verdict.k).toBe("fails")
    expect(run(stringify(lit(0.5))).verdict.k).toBe("fails")
    expect(run(stringify(array(NUM, lit(1), lit(0.5)))).verdict.k).toBe("fails")
  })
})

/** T-P5-10: a record argument. The row re-derives the front's shape from the argument's expression and the declaration
 * table, and spells one member per key in the object literal's runtime order, each reading its field by projection. */
describe("the encoder of a record built by an object literal", () => {
  const P = "t:a.ts#P"
  const PT: TsirType = { k: "ref", decl: P }
  const types = declResolver(
    new Map([[P, { k: "record" as const, id: P, name: "P", exact: true, fields: [{ name: "x", type: NUM, optional: false }, { name: "note", type: STR, optional: true }, { name: "y", type: opt(NUM, "null"), optional: false }] }]]),
  )
  const object = (...names: readonly string[]): TsirExpr => at({ k: "object", decl: P, fields: names.map((name) => ({ name, value: lit(1) })) }, PT)
  const call = (value: TsirExpr) => ({ form: "JSON.stringify" as const, receiver: null, args: ["p"], bareArgs: ["p"], receiverType: null, argTypes: [value.type], resultType: STR, argExprs: [value], types, lean: LEAN })
  const get = (field: string): string => `(fun (r_1 : P) => r_1.${field})`

  it("the members follow the literal's spelling, an optional field omits its none, a nullable one keeps it", () => {
    expect(JSON_STRINGIFY_ROW.emit(call(object("y", "note", "x")))).toEqual({
      fn: "TsLean.Json.stringify",
      monadic: true,
      args: [`(TsLean.Json.object [(TsLean.Json.member "y" (TsLean.Json.nullable TsLean.Json.num) ${get("y")}), (TsLean.Json.optMember "note" TsLean.Json.str ${get("note")}), (TsLean.Json.member "x" TsLean.Json.num ${get("x")})])`, "p"],
    })
  })

  it("a record value whose construction the row cannot see, or a row call without the declarations, is a refusal", () => {
    expect(JSON_STRINGIFY_ROW.emit(call(at({ k: "var", ref: "l:p" }, PT)))).toBeInstanceOf(TranslatorRefusal)
    const { types: _types, ...bare } = call(object("x", "y"))
    expect(JSON_STRINGIFY_ROW.emit(bare)).toBeInstanceOf(TranslatorRefusal)
    const { lean: _lean, ...nameless } = call(object("x", "y"))
    expect(JSON_STRINGIFY_ROW.emit(nameless)).toBeInstanceOf(TranslatorRefusal)
  })
})

/** T-P5-09: the `JSON.parse` row. The front end typed the call at its site: `unknown` (the parse into the carrier) or the
 * target of the ASSUMED cast (the parse, then the target's decoder: a value that is no `T` is a model failure). The corpus
 * module `fixtures/apps/json-parse.ts` runs both through real Lean and the DRT gate; `lean/TsLean/Lib/Json.lean`'s
 * `#guard`s pin the parser to Node. */
describe("the JSON.parse row", () => {
  const POINT: TsirType = { k: "ref", decl: "t:a.ts#Point" }
  const types = { ...declResolver(
    new Map([
      ["t:a.ts#Point", { k: "record", id: "t:a.ts#Point", name: "Point", exact: true, fields: [{ name: "x", type: NUM, optional: false }, { name: "tags", type: arr(STR), optional: false }, { name: "note", type: STR, optional: true }] }],
    ] as never),
  ), tags: () => new Map<string, string>() }
  const call = (resultType: TsirType) => ({ form: "JSON.parse" as const, receiver: null, args: ["s"], bareArgs: ["s"], receiverType: null, argTypes: [STR], resultType, types, lean: LEAN })
  const decoderFor = (type: TsirType): string => {
    const shape = jsonParseShape(type, types)
    if (typeof shape === "string") throw new TranslatorRefusal("TSL-E500", shape)
    return decoderOf(shape, LEAN)
  }

  it.each<[string, (next: TsirType) => TsirType]>([
    ["itself", (next) => next],
    ["or `null`", (next) => ({ k: "option", some: next, none: "null" })],
    ["in a list", arr],
  ])("reads a chain of 10,000 records, each with the next one %s, without a stack as deep (T-P6-476)", (_, hold) => {
    const at = (i: number): TsirType => ({ k: "ref", decl: `t:c.ts#C${i}` })
    const fields = (type: TsirType) => {
      const i = type.k === "ref" ? Number(type.decl.slice("t:c.ts#C".length)) : NaN
      return [{ name: "n", type: i === 9999 ? STR : hold(at(i + 1)), optional: false }]
    }
    let shape = jsonParseShape(at(0), { resolve: (type) => type, fields })
    let records = 0
    while (typeof shape !== "string" && shape.k !== "str") {
      if (shape.k === "object") records++
      shape = shape.k === "object" ? shape.fields[0]!.value : shape.k === "array" ? shape.elem : shape.k === "nullable" ? shape.some : "an end that is none"
    }
    expect([shape, records]).toEqual([{ k: "str" }, 10_000])
  })

  it("takes a record that two fields hold, and refuses one that holds itself", () => {
    const leaf: TsirType = { k: "ref", decl: "t:c.ts#Leaf" }
    const pair = (second: TsirType) => jsonParseShape({ k: "ref", decl: "t:c.ts#Pair" }, { resolve: (type) => type, fields: (type) => (type.k === "ref" && type.decl === leaf.decl ? [{ name: "n", type: STR, optional: false }] : [{ name: "a", type: leaf, optional: false }, { name: "b", type: second, optional: false }]) })
    expect(pair(leaf)).toMatchObject({ k: "object", fields: [{ key: "a" }, { key: "b" }] })
    expect(pair({ k: "ref", decl: "t:c.ts#Pair" })).toBe("a recursive record target")
  })

  it("is the facade's row, and every name it emits is listed", () => {
    expect(FACADE["JSON.parse"]).toBe(JSON_PARSE_ROW)
    expect(JSON_PARSE_ROW.names).toBe(JSON_PARSE_NAMES)
    const emitted = [JSON_PARSE_ROW.emit(call(UNKNOWN_TYPE)), JSON_PARSE_ROW.emit(call(POINT)), JSON_PARSE_ROW.emit(call({ k: "option", some: arr(BOOL), none: "null" }))]
    for (const e of emitted) {
      if (e instanceof TranslatorRefusal) throw e
      for (const name of [e.fn, ...e.args].join(" ").match(/TsLean\.Json\.[A-Za-z]+/g) ?? []) expect(JSON_PARSE_NAMES).toContain(name)
    }
  })

  it("an `unknown` result is the parse into the carrier, fallible, the SyntaxError value first", () => {
    expect(JSON_PARSE_ROW.emit(call(UNKNOWN_TYPE))).toEqual({ fn: "TsLean.Json.parse", monadic: true, args: ["TsLean.Json.syntaxError", "s"] })
  })

  it("a cast target is the parse and its decoder", () => {
    expect(JSON_PARSE_ROW.emit(call(arr(NUM)))).toEqual({ fn: "TsLean.Json.parseAs", monadic: true, args: ["(TsLean.Json.dArray TsLean.Json.dNum)", "TsLean.Json.syntaxError", "s"] })
  })

  it("the decoder of each admitted target", () => {
    expect(decoderFor(NUM)).toBe("TsLean.Json.dNum")
    expect(decoderFor(STR)).toBe("TsLean.Json.dStr")
    expect(decoderFor(BOOL)).toBe("TsLean.Json.dBool")
    expect(decoderFor({ k: "null" })).toBe("TsLean.Json.dNil")
    expect(decoderFor(opt(arr(STR), "null"))).toBe("(TsLean.Json.dNullable (TsLean.Json.dArray TsLean.Json.dStr))")
    // a record: its declared fields in declaration order (an optional one through `dOptField`), the structure built from them
    expect(decoderFor(POINT)).toBe(
      "(TsLean.Json.dObject (fun fs_1 => (TsLean.Json.dField fs_1 \"x\" TsLean.Json.dNum).bind (fun v_1 => (TsLean.Json.dField fs_1 \"tags\" (TsLean.Json.dArray TsLean.Json.dStr)).bind (fun v_1 => (TsLean.Json.dOptField fs_1 \"note\" TsLean.Json.dStr).bind (fun v_1 => some ({ x := v_1, tags := v_1, note := v_1 } : Point))))))",
    )
  })

  it("a target with no decoder is a translator refusal, never a guess", () => {
    for (const type of [{ k: "map", key: STR, value: NUM }, { k: "tuple", elems: [NUM], readonly: false }, opt(NUM, "undef"), { k: "lit", value: 1 }, { k: "undef" }] as TsirType[]) {
      expect(JSON_PARSE_ROW.emit(call(type)), JSON.stringify(type)).toBeInstanceOf(TranslatorRefusal)
    }
    // a record target needs its Lean names
    const { lean: _lean, ...withoutLean } = call(POINT)
    expect(JSON_PARSE_ROW.emit(withoutLean)).toBeInstanceOf(TranslatorRefusal)
    expect(JSON_PARSE_ROW.emit({ ...call(UNKNOWN_TYPE), args: [] })).toBeInstanceOf(TranslatorRefusal)
  })
})
