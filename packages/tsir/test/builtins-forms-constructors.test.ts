import { describe, expect, it } from "vitest"

import "../src/builtins/es/index.ts"
import { builtinRow } from "../src/builtins/catalogue.ts"
import { builtinRef } from "../src/builtins/ref.ts"
import { constructorRefusalReason, selectForm } from "../src/builtins/forms.ts"
import type { FormCall, TypeResolver } from "../src/builtins/forms.ts"
import type { Diagnostic, TsirType } from "../src/schema.ts"

/** T-BLT-24 (C03.22, C03.23, C03.26): the constructor forms decide by data, never over a refusal diagnostic. */
const identity: TypeResolver = { resolve: (t) => t }
const num: TsirType = { k: "num" }
const str: TsirType = { k: "str" }
const lit = (value: string): TsirType => ({ k: "lit", value })
const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })
const set = (elem: TsirType): TsirType => ({ k: "set", elem })
const map = (key: TsirType, value: TsirType): TsirType => ({ k: "map", key, value })
const optional = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
const diagnostic: Diagnostic = { code: "TSL-E103", category: "error", message: "union", span: { file: "a.ts", start: 0, end: 0, line: 1, column: 1 } }

const MAP = builtinRow(builtinRef("lib:es/Map#constructor")!)
const SET = builtinRow(builtinRef("lib:es/Set#constructor")!)
const select = (row: typeof MAP, args: readonly TsirType[], result: TsirType): string => {
  const selected = selectForm(row, { receiver: null, args, result }, identity)
  return selected.k === "form" ? selected.form.id : `refused: ${selected.reason}`
}

describe("Set.new:array compares the array's element type with the constructed Set's (C03.23)", () => {
  it("accepts an array of the same element type", () => {
    expect(select(SET, [array(num)], set(num))).toBe("Set.new:array")
    expect(select(SET, [array(str)], set(str))).toBe("Set.new:array")
  })

  it("refuses number[] into Set<number | undefined> and a literal-union array into Set<string>, naming the mismatch", () => {
    expect(select(SET, [array(num)], set(optional(num)))).toBe("refused: a mismatched element type: the array's element type differs from the constructed Set's")
    expect(select(SET, [array({ k: "ref", decl: "t:a.ts#Lit" } as TsirType)], set(str))).toMatch(/^refused: a mismatched element type: the array's element type/)
    expect(select(SET, [array(lit("a"))], set(str))).toMatch(/^refused: a mismatched element type: the array's element type/)
  })

  it("the reason does not depend on the form order: Set.new:copy, tried last, names the same mismatch", () => {
    expect(select(SET, [array(num)], set(str))).toMatch(/the array's element type differs/)
  })
})

describe("a refusal diagnostic is never a type to the forms (C03.22)", () => {
  it("is a compile-time error in a FormCall's result or argument", () => {
    // @ts-expect-error a Diagnostic is not a TsirType
    const asResult: FormCall = { receiver: null, args: [], result: diagnostic }
    // @ts-expect-error a Diagnostic is not a TsirType
    const asArg: FormCall = { receiver: null, args: [diagnostic], result: set(num) }
    expect(asResult.args).toEqual([])
    expect(asArg.args).toHaveLength(1)
  })

  it("is refused at runtime in the result slot: the zero-argument forms no longer accept it", () => {
    const smuggled = diagnostic as unknown as TsirType
    expect(selectForm(MAP, { receiver: null, args: [], result: smuggled }, identity).k).toBe("unmodelled")
    expect(selectForm(SET, { receiver: null, args: [], result: smuggled }, identity).k).toBe("unmodelled")
    expect(select(SET, [array(num)], smuggled)).toMatch(/^refused: a mismatched element type/)
  })

  it("is refused at runtime as an argument, named as an argument without a TSIR mapping", () => {
    const smuggled = diagnostic as unknown as TsirType
    expect(select(SET, [smuggled], set(num))).toMatch(/^refused: an iterator or other non-array iterable argument \(its type has no TSIR mapping\)/)
    expect(select(MAP, [smuggled], map(str, num))).toMatch(/^refused: an iterator or other non-array iterable argument \(its type has no TSIR mapping\)/)
  })
})

describe("constructorRefusalReason names the argument's kind for an unmapped constructed type (C03.26)", () => {
  it("an argument of the constructor's own shape is a mismatched element type", () => {
    expect(constructorRefusalReason("Map", [map(str, num)], identity)).toMatch(/^a mismatched element type/)
    expect(constructorRefusalReason("Set", [set(num)], identity)).toMatch(/^a mismatched element type/)
    expect(constructorRefusalReason("Set", [array(num)], identity)).toMatch(/^a mismatched element type/)
  })

  it("null, undefined and a Set where a Map is expected name their kind", () => {
    expect(constructorRefusalReason("Map", [{ k: "null" }], identity)).toMatch(/^an undefined or null argument/)
    expect(constructorRefusalReason("Map", [{ k: "undef" }], identity)).toMatch(/^an undefined or null argument/)
    expect(constructorRefusalReason("Set", [{ k: "null" }], identity)).toMatch(/^an undefined or null argument/)
    expect(constructorRefusalReason("Map", [set(num)], identity)).toMatch(/^a non-array iterable argument \(a Set\)/)
  })

  it("no argument names nothing: the caller refuses with the mapper's own refusal", () => {
    expect(constructorRefusalReason("Map", [], identity)).toBeUndefined()
  })
})
