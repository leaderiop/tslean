import { describe, expect, it } from "vitest"
import type { TsirConst, TsirExpr, TsirType } from "@ts-lean/tsir"
import { encoderOf, JSON_STRINGIFY_ROW } from "../src/adapters/json.ts"
import { FACADE } from "../src/facade.ts"
import { runConstant, show } from "../src/model-run.ts"
import { TranslatorRefusal } from "../src/refusal.ts"
import { indexProgram } from "../src/program.ts"
import { moduleOf } from "./support/translate-one.ts"

/** T-P5-06: the JSON adapter's translator half. The `JSON.stringify` facade row spells the encoder of the argument's type
 * from the `TsLean.Json` combinators (`lean/TsLean/Lib/Json.lean`, whose `#guard`s pin it to Node), and the reference
 * run of a module constant (`model-run.ts`) computes what Lean computes: Node's own `JSON.stringify` on every value the
 * form admits. The corpus module `fixtures/apps/json-keys.ts` runs the same rows through real Lean and the DRT gate. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const arr = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
const opt = (some: TsirType, none: "null" | "undef"): TsirType => ({ k: "option", some, none })

describe("the encoder of each admitted type", () => {
  it("primitives, literals and null", () => {
    expect(encoderOf(NUM, false)).toBe("TsLean.Json.num")
    expect(encoderOf(STR, false)).toBe("TsLean.Json.str")
    expect(encoderOf(BOOL, false)).toBe("TsLean.Json.bool")
    expect(encoderOf({ k: "lit", value: "x" }, false)).toBe("TsLean.Json.str")
    expect(encoderOf({ k: "lit", value: 2 }, false)).toBe("TsLean.Json.num")
    expect(encoderOf({ k: "lit", value: false }, false)).toBe("TsLean.Json.bool")
    expect(encoderOf({ k: "null" }, false)).toBe("TsLean.Json.nil")
    expect(encoderOf(opt(NUM, "null"), false)).toBe("(TsLean.Json.nullable TsLean.Json.num)")
  })

  it("arrays, elements that may be undefined, and right-nested tuples", () => {
    expect(encoderOf(arr(arr(STR)), false)).toBe("(TsLean.Json.array (TsLean.Json.array TsLean.Json.str))")
    expect(encoderOf(arr(opt(STR, "undef")), false)).toBe("(TsLean.Json.array (TsLean.Json.nullable TsLean.Json.str))")
    expect(encoderOf({ k: "tuple", elems: [], readonly: false }, false)).toBe("TsLean.Json.tupleEmpty")
    expect(encoderOf({ k: "tuple", elems: [BOOL], readonly: false }, false)).toBe("(TsLean.Json.tuple (TsLean.Json.tupleLast TsLean.Json.bool))")
    expect(encoderOf({ k: "tuple", elems: [STR, NUM, opt(STR, "null")], readonly: false }, false)).toBe(
      "(TsLean.Json.tuple (TsLean.Json.tupleCons TsLean.Json.str (TsLean.Json.tupleCons TsLean.Json.num (TsLean.Json.tupleLast (TsLean.Json.nullable TsLean.Json.str)))))",
    )
  })

  it("a type the form does not admit is a translator refusal, never a guess", () => {
    for (const type of [{ k: "ref", decl: "t:a.ts#P" }, { k: "undef" }, opt(STR, "undef"), { k: "bigint" }, arr({ k: "map", key: STR, value: NUM })] as TsirType[]) {
      expect(() => encoderOf(type, false), JSON.stringify(type)).toThrow(TranslatorRefusal)
    }
  })

  it("the row is the facade's, fallible, applied to the encoder and the value", () => {
    expect(FACADE["JSON.stringify"]).toBe(JSON_STRINGIFY_ROW)
    const call = { form: "JSON.stringify" as const, receiver: null, args: ["x"], bareArgs: ["x"], receiverType: null, argTypes: [arr(NUM)], resultType: STR }
    expect(JSON_STRINGIFY_ROW.emit(call)).toEqual({ fn: "TsLean.Json.stringify", monadic: true, args: ["(TsLean.Json.array TsLean.Json.num)", "x"] })
    expect(JSON_STRINGIFY_ROW.emit({ ...call, argTypes: [{ k: "ref", decl: "t:a.ts#P" }] })).toBeInstanceOf(TranslatorRefusal)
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
