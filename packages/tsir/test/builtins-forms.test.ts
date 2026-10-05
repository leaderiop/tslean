import { describe, expect, it } from "vitest"

import "../src/builtins/es/index.ts"
import { builtinRow } from "../src/builtins/catalogue.ts"
import { builtinRef } from "../src/builtins/ref.ts"
import { libCallThrows, selectForm } from "../src/builtins/forms.ts"
import type { FormCall, TypeResolver } from "../src/builtins/forms.ts"
import type { TsirExpr, TsirType } from "../src/schema.ts"

const identity: TypeResolver = { resolve: (t) => t }
const num: TsirType = { k: "num" }
const str: TsirType = { k: "str" }
const bool: TsirType = { k: "bool" }
const numArray: TsirType = { k: "array", elem: num, readonly: false }
const strArray: TsirType = { k: "array", elem: str, readonly: false }
const fn = (params: readonly TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null })

const rowOf = (id: string) => builtinRow(builtinRef(id)!)

describe("builtins/forms — spec 014 §6.3 / 015 §2-4 call shapes", () => {
  it("Array.map: a (value) => boolean callback is modelled; a 2-arg callback picks the :idx form", () => {
    const row = rowOf("lib:es/Array#prototype.map")
    const call1: FormCall = { receiver: numArray, args: [fn([num], bool)], result: { k: "array", elem: bool, readonly: false } }
    expect(selectForm(row, call1, identity)).toEqual({ k: "form", form: expect.objectContaining({ id: "Array.map" }) })
    const call2: FormCall = { receiver: numArray, args: [fn([num, num], bool)], result: { k: "array", elem: bool, readonly: false } }
    const result2 = selectForm(row, call2, identity)
    expect(result2.k).toBe("form")
    if (result2.k === "form") expect(result2.form.id).toBe("Array.map:idx")
  })

  it("Array.flat: no arguments is modelled", () => {
    const row = rowOf("lib:es/Array#prototype.flat")
    expect(selectForm(row, { receiver: numArray, args: [], result: numArray }, identity)).toEqual({ k: "form", form: expect.objectContaining({ id: "Array.flat" }) })
  })

  it("Array.flat with a depth argument is not modelled", () => {
    const row = rowOf("lib:es/Array#prototype.flat")
    const result = selectForm(row, { receiver: numArray, args: [num], result: numArray }, identity)
    expect(result.k).toBe("unmodelled")
  })

  it("Array.slice with up to two number bounds is modelled, a non-number bound is not", () => {
    const row = rowOf("lib:es/Array#prototype.slice")
    expect(selectForm(row, { receiver: numArray, args: [num, num], result: numArray }, identity).k).toBe("form")
    const result = selectForm(row, { receiver: numArray, args: [str], result: numArray }, identity)
    expect(result.k).toBe("unmodelled")
  })

  it("Array.concat is modelled only for exactly one array argument of the same element type", () => {
    const row = rowOf("lib:es/Array#prototype.concat")
    expect(selectForm(row, { receiver: numArray, args: [numArray], result: numArray }, identity).k).toBe("form")
    expect(selectForm(row, { receiver: numArray, args: [strArray], result: numArray }, identity).k).toBe("unmodelled")
  })

  it("Array.includes/indexOf are modelled only over number elements and a number argument", () => {
    const includes = rowOf("lib:es/Array#prototype.includes")
    expect(selectForm(includes, { receiver: numArray, args: [num], result: bool }, identity).k).toBe("form")
    expect(selectForm(includes, { receiver: strArray, args: [str], result: bool }, identity).k).toBe("unmodelled")
  })

  it("Array.includes / indexOf over numbers accept a numeric literal argument, as the front's call-shape check does (T-BLT-02)", () => {
    const lit3: TsirType = { k: "lit", value: 3 }
    for (const id of ["lib:es/Array#prototype.includes", "lib:es/Array#prototype.indexOf"]) {
      expect(selectForm(rowOf(id), { receiver: numArray, args: [lit3], result: id.endsWith("includes") ? bool : num }, identity).k, id).toBe("form")
      expect(selectForm(rowOf(id), { receiver: numArray, args: [str], result: bool }, identity).k, id).toBe("unmodelled")
    }
  })

  it("Array.sort: comparator-less is modelled for string/number elements that may not be undefined", () => {
    const row = rowOf("lib:es/Array#prototype.sort")
    expect(selectForm(row, { receiver: numArray, args: [], result: numArray }, identity).k).toBe("form")
    expect(selectForm(row, { receiver: strArray, args: [], result: strArray }, identity).k).toBe("form")
    const boolArray: TsirType = { k: "array", elem: bool, readonly: false }
    expect(selectForm(row, { receiver: boolArray, args: [], result: boolArray }, identity).k).toBe("unmodelled")
  })

  it("Array.sort(cmp) over a record element is modelled when the resolver says the ref is a declaration, and refused when it is unknown", () => {
    const row = rowOf("lib:es/Array#prototype.sort")
    const record: TsirType = { k: "ref", decl: "t:a.ts#R" }
    const recordArray: TsirType = { k: "array", elem: record, readonly: false }
    const call: FormCall = { receiver: recordArray, args: [fn([record, record], num)], result: recordArray }
    expect(selectForm(row, call, { resolve: (t) => t, declares: () => true }).k).toBe("form")
    expect(selectForm(row, call, identity).k).toBe("unmodelled")
    // An alias of `number | undefined` may hold undefined, a declaration never does.
    const alias: TsirType = { k: "ref", decl: "t:a.ts#MaybeN" }
    const maybe: TsirType = { k: "option", some: num, none: "undef" }
    const aliased: FormCall = { receiver: { k: "array", elem: alias, readonly: false }, args: [], result: numArray }
    expect(selectForm(row, aliased, { resolve: (t) => (t === alias ? maybe : t), declares: () => false }).k).toBe("unmodelled")
  })

  it("Array.sort: a comparator function is modelled, a non-function is not", () => {
    const row = rowOf("lib:es/Array#prototype.sort")
    expect(selectForm(row, { receiver: numArray, args: [fn([num, num], num)], result: numArray }, identity).k).toBe("form")
    expect(selectForm(row, { receiver: numArray, args: [num], result: numArray }, identity).k).toBe("unmodelled")
    // JavaScript passes the comparator exactly (x, y): a comparator declaring fewer parameters is not the facade form (T-BLT-03).
    for (const params of [[], [num], [num, num, num]]) {
      expect(selectForm(row, { receiver: numArray, args: [fn(params, num)], result: numArray }, identity).k, `${params.length} parameter(s)`).toBe("unmodelled")
    }
  })

  it("Set.has: string/number/boolean element and matching argument kind is modelled", () => {
    const row = rowOf("lib:es/Set#prototype.has")
    const numSet: TsirType = { k: "set", elem: num }
    expect(selectForm(row, { receiver: numSet, args: [num], result: bool }, identity).k).toBe("form")
    expect(selectForm(row, { receiver: numSet, args: [str], result: bool }, identity).k).toBe("unmodelled")
    const recordSet: TsirType = { k: "set", elem: { k: "ref", decl: "t:a.ts#R" } }
    expect(selectForm(row, { receiver: recordSet, args: [num], result: bool }, identity).k).toBe("unmodelled")
  })

  it("String.split, the Math forms", () => {
    expect(selectForm(rowOf("lib:es/String#prototype.split"), { receiver: str, args: [], result: strArray }, identity).k).toBe("form")
    expect(selectForm(rowOf("lib:es/Math#floor"), { receiver: null, args: [num], result: num }, identity).k).toBe("form")
    expect(selectForm(rowOf("lib:es/Math#floor"), { receiver: null, args: [str], result: num }, identity).k).toBe("unmodelled")
    expect(selectForm(rowOf("lib:es/Math#max"), { receiver: null, args: [num, num, num], result: num }, identity).k).toBe("form")
  })

  it("String.split treats a string-literal receiver as a string; a number or non-literal receiver is not (T-BLT-07)", () => {
    const row = rowOf("lib:es/String#prototype.split")
    const accepted = (receiver: TsirType) => selectForm(row, { receiver, args: [str], result: strArray }, identity).k
    expect(accepted({ k: "lit", value: "a,b" } as TsirType)).toBe("form")
    expect(accepted({ k: "lit", value: 1 } as TsirType)).toBe("unmodelled")
    expect(accepted({ k: "lit", value: true } as TsirType)).toBe("unmodelled")
    expect(accepted(num)).toBe("unmodelled")
    expect(accepted({ k: "array", elem: str, readonly: false })).toBe("unmodelled")
  })

  it("Map.new (no args) and Set.new:array (an array arg) are modelled; the copy/entries forms are not yet", () => {
    expect(selectForm(rowOf("lib:es/Map#constructor"), { receiver: null, args: [], result: { k: "map", key: str, value: num } }, identity).k).toBe("form")
    expect(selectForm(rowOf("lib:es/Set#constructor"), { receiver: null, args: [], result: { k: "set", elem: num } }, identity).k).toBe("form")
    expect(selectForm(rowOf("lib:es/Set#constructor"), { receiver: null, args: [numArray], result: { k: "set", elem: num } }, identity).k).toBe("form")
  })

  it("every member of a row with no facade form is unmodelled", () => {
    const row = rowOf("x:es/Date#prototype.setFullYear")
    expect(selectForm(row, { receiver: null, args: [num], result: num }, identity).k).toBe("unmodelled")
  })

  it("libCallThrows returns null for every current (modelled) form", () => {
    const libCall = (model: string, receiver: TsirExpr | null, args: readonly TsirExpr[], type: TsirType): Extract<TsirExpr, { k: "libCall" }> => ({
      k: "libCall",
      model: model as never,
      receiver,
      args,
      type,
      span: { file: "a.ts", start: 0, end: 0, line: 1, column: 1 },
    })
    const numExpr: TsirExpr = { k: "lit", value: 1, type: num, span: { file: "a.ts", start: 0, end: 0, line: 1, column: 1 } }
    const arrExpr: TsirExpr = { ...numExpr, type: numArray }
    expect(libCallThrows(libCall("lib:es/Math#floor", null, [numExpr], num), identity)).toBeNull()
    expect(libCallThrows(libCall("lib:es/Array#prototype.flat", arrExpr, [], numArray), identity)).toBeNull()
    expect(libCallThrows(libCall("lib:es/NotARealModel#member", null, [], num), identity)).toBe("unknown")
  })
})
