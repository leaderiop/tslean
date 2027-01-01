import { describe, expect, it } from "vitest"

import "../src/builtins/es/index.ts"
import { builtinRow } from "../src/builtins/catalogue.ts"
import { builtinRef } from "../src/builtins/ref.ts"
import { defaultSortKind, formById, libCallThrows, selectForm } from "../src/builtins/forms.ts"
import type { FormCall, FormId, TypeResolver } from "../src/builtins/forms.ts"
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

  it("Array.at / String.at (T-BLT-14): one plain-number index over an array or a string value; a tuple, a non-number index and the wrong arity are not modelled", () => {
    const option = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
    const lit1: TsirType = { k: "lit", value: 1 }
    for (const id of ["lib:es/Array#prototype.at", "lib:es/ReadonlyArray#prototype.at"]) {
      const row = rowOf(id)
      expect(row.forms.map((f) => f.id), id).toEqual(["Array.at"])
      expect(selectForm(row, { receiver: numArray, args: [num], result: option(num) }, identity), id).toEqual({ k: "form", form: expect.objectContaining({ id: "Array.at" }) })
      expect(selectForm(row, { receiver: numArray, args: [lit1], result: option(num) }, identity).k, id).toBe("form")
      expect(selectForm(row, { receiver: numArray, args: [str], result: option(num) }, identity).k, id).toBe("unmodelled")
      expect(selectForm(row, { receiver: numArray, args: [option(num)], result: option(num) }, identity).k, id).toBe("unmodelled")
      expect(selectForm(row, { receiver: numArray, args: [], result: option(num) }, identity).k, id).toBe("unmodelled")
      expect(selectForm(row, { receiver: numArray, args: [num, num], result: option(num) }, identity).k, id).toBe("unmodelled")
      expect(selectForm(row, { receiver: { k: "tuple", elems: [num, num], readonly: false }, args: [num], result: option(num) }, identity).k, id).toBe("unmodelled")
      expect(selectForm(row, { receiver: option(numArray), args: [num], result: option(num) }, identity).k, id).toBe("unmodelled")
      // T-BLT-15, T-P6-792: an element `W | undefined`, `W | null` or both is modelled (the translator joins the row's `Option (Option W)`);
      // `undefined` itself and an option of an option are not.
      expect(selectForm(row, { receiver: { k: "array", elem: option(num), readonly: false }, args: [num], result: option(num) }, identity).k, `${id} option`).toBe("form")
      for (const none of ["null", "both"] as const) {
        expect(selectForm(row, { receiver: { k: "array", elem: { k: "option", some: str, none }, readonly: false }, args: [num], result: { k: "option", some: str, none: "both" } }, identity).k, `${id} ${none}`).toBe("form")
      }
      for (const elem of [{ k: "undef" } as TsirType, option(option(num))]) {
        expect(selectForm(row, { receiver: { k: "array", elem, readonly: false }, args: [num], result: option(elem) }, identity).k, `${id} ${elem.k}`).toBe("unmodelled")
      }
      expect(selectForm(row, { receiver: { k: "array", elem: str, readonly: false }, args: [num], result: option(str) }, identity).k, id).toBe("form")
    }
    const string = rowOf("lib:es/String#prototype.at")
    expect(string.forms.map((f) => f.id)).toEqual(["String.at"])
    expect(selectForm(string, { receiver: str, args: [num], result: option(str) }, identity)).toEqual({ k: "form", form: expect.objectContaining({ id: "String.at" }) })
    expect(selectForm(string, { receiver: { k: "lit", value: "abc" }, args: [num], result: option(str) }, identity).k).toBe("form")
    expect(selectForm(string, { receiver: numArray, args: [num], result: option(str) }, identity).k).toBe("unmodelled")
    expect(selectForm(string, { receiver: str, args: [str], result: option(str) }, identity).k).toBe("unmodelled")
    // never a JavaScript throw for an admitted operand; the element-reader fact (ownership) is the catalogue's own, unchanged
    for (const id of ["lib:es/Array#prototype.at", "lib:es/ReadonlyArray#prototype.at", "lib:es/String#prototype.at"]) {
      const call: Extract<TsirExpr, { readonly k: "libCall" }> = { k: "libCall", model: id, form: id.endsWith("String#prototype.at") ? "String.at" : "Array.at", receiver: null, args: [], type: option(num) } as never
      expect(libCallThrows(call), id).toBeNull()
      expect(rowOf(id).facts.throws, id).toEqual({ k: "never" })
    }
    expect(rowOf("lib:es/Array#prototype.at").facts.result).toEqual({ k: "part", operand: "receiver" })
    expect(rowOf("lib:es/ReadonlyArray#prototype.at").facts.result).toEqual({ k: "part", operand: "receiver" })
  })

  it("String.includes (T-P0-78): the row is modelled, so the call is a libCall of its one form, never the opaque external", () => {
    const row = rowOf("lib:es/String#prototype.includes")
    expect(row.forms.map((f) => f.id)).toEqual(["String.includes"])
    expect(row.spec).toBe("ECMA-262 §22.1.3.8")
    expect(selectForm(row, { receiver: str, args: [str], result: { k: "bool" } }, identity)).toEqual({ k: "form", form: expect.objectContaining({ id: "String.includes" }) })
    expect(selectForm(row, { receiver: str, args: [num], result: { k: "bool" } }, identity).k).toBe("unmodelled")
    const call: Extract<TsirExpr, { readonly k: "libCall" }> = { k: "libCall", model: "lib:es/String#prototype.includes", form: "String.includes", receiver: null, args: [], type: { k: "bool" } } as never
    expect(libCallThrows(call)).toBeNull()
    expect(row.facts.throws).toEqual({ k: "never" })
  })

  it("String.trim, trimStart, trimEnd (T-P6-99): each row is modelled by its one form, which never throws; the Annex B aliases have none", () => {
    for (const [member, spec] of [["trim", "§22.1.3.32"], ["trimEnd", "§22.1.3.33"], ["trimStart", "§22.1.3.34"]] as const) {
      const id = `lib:es/String#prototype.${member}`
      const row = rowOf(id)
      expect(row.forms.map((f) => f.id), member).toEqual([`String.${member}`])
      expect(row.spec, member).toBe(`ECMA-262 ${spec}`)
      expect(selectForm(row, { receiver: str, args: [], result: str }, identity), member).toEqual({ k: "form", form: expect.objectContaining({ id: `String.${member}` }) })
      const call: Extract<TsirExpr, { readonly k: "libCall" }> = { k: "libCall", model: id, form: `String.${member}`, receiver: null, args: [], type: str } as never
      expect(libCallThrows(call), member).toBeNull()
      expect(row.facts.throws, member).toEqual({ k: "never" })
    }
    for (const member of ["trimLeft", "trimRight"]) expect(rowOf(`lib:es/String#prototype.${member}`).forms, member).toEqual([])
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
    // JavaScript passes the comparator exactly (x, y): one that declares fewer parameters ignores the others (T-P6-261), and a third one is never given.
    for (const params of [[], [num], [num, num, num]]) {
      expect(selectForm(row, { receiver: numArray, args: [fn(params, num)], result: numArray }, identity).k, `${params.length} parameter(s)`).toBe(params.length > 2 ? "unmodelled" : "form")
    }
  })

  it("Array#toSorted / ReadonlyArray#toSorted (T-P2-53): the `sort` element and comparator rules, as their own forms", () => {
    for (const id of ["lib:es/Array#prototype.toSorted", "lib:es/ReadonlyArray#prototype.toSorted"]) {
      const row = rowOf(id)
      expect(row.forms.map((f) => f.id), id).toEqual(["Array.toSorted:default", "Array.toSorted:cmp"])
      const picked = (call: FormCall): string => {
        const out = selectForm(row, call, identity)
        return out.k === "form" ? out.form.id : `unmodelled: ${out.reason}`
      }
      expect(picked({ receiver: numArray, args: [], result: numArray }), id).toBe("Array.toSorted:default")
      expect(picked({ receiver: strArray, args: [], result: strArray }), id).toBe("Array.toSorted:default")
      expect(picked({ receiver: numArray, args: [fn([num, num], num)], result: numArray }), id).toBe("Array.toSorted:cmp")
      const boolArray: TsirType = { k: "array", elem: bool, readonly: false }
      expect(picked({ receiver: boolArray, args: [], result: boolArray }), id).toMatch(/^unmodelled: /)
      expect(formById("Array.toSorted:default").accepts({ receiver: boolArray, args: [], result: boolArray }, identity)).toBe("a comparator-less `toSorted` over an element type that is not string or number")
      const maybe: TsirType = { k: "array", elem: { k: "option", some: num, none: "undef" }, readonly: false }
      expect(picked({ receiver: maybe, args: [fn([num, num], num)], result: maybe }), id).toBe("unmodelled: a `toSorted` over elements that may be `undefined`")
      expect(picked({ receiver: numArray, args: [fn([num], num)], result: numArray }), id).toBe("Array.toSorted:cmp")
      expect(picked({ receiver: numArray, args: [fn([num, num, num], num)], result: numArray }), id).toMatch(/^unmodelled: /)
      expect(picked({ receiver: numArray, args: [num], result: numArray }), id).toMatch(/^unmodelled: /)
    }
  })

  it("comparator-less sorts read the element through the resolver (T-P2-53): an alias of string/number, a string-carried enum", () => {
    const alias: TsirType = { k: "ref", decl: "t:a.ts#Name" }
    const enumRef: TsirType = { k: "ref", decl: "t:a.ts#EnumAB" }
    const unknown: TsirType = { k: "ref", decl: "t:a.ts#Other" }
    const types: TypeResolver = {
      resolve: (t) => (t === alias ? str : t),
      declares: (t) => t === enumRef,
      enumerates: (t) => t === enumRef,
    }
    expect(defaultSortKind(alias, types)).toBe("str")
    expect(defaultSortKind(enumRef, types)).toBe("str")
    expect(defaultSortKind(num, types)).toBe("num")
    expect(defaultSortKind(unknown, types)).toBeUndefined()
    expect(defaultSortKind(enumRef, identity)).toBeUndefined()
    expect(defaultSortKind(bool, types)).toBeUndefined()
    expect(defaultSortKind({ k: "lit", value: "a" }, types)).toBeUndefined()
    expect(defaultSortKind({ k: "lit", value: 1 }, types)).toBeUndefined()
    for (const id of ["lib:es/Array#prototype.sort", "lib:es/ReadonlyArray#prototype.toSorted"]) {
      const row = rowOf(id)
      for (const elem of [alias, enumRef]) {
        const receiver: TsirType = { k: "array", elem, readonly: false }
        expect(selectForm(row, { receiver, args: [], result: receiver }, types).k, `${id} ${JSON.stringify(elem)}`).toBe("form")
        // Without the program's declarations the same element is unknown: never guessed to be a string.
        expect(selectForm(row, { receiver, args: [], result: receiver }, identity).k, `${id} ${JSON.stringify(elem)}`).toBe("unmodelled")
      }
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
    const libCall = (model: string, form: FormId | null, receiver: TsirExpr | null, args: readonly TsirExpr[], type: TsirType): Extract<TsirExpr, { k: "libCall" }> => ({
      k: "libCall",
      model: model as never,
      form,
      receiver,
      args,
      type,
      span: { file: "a.ts", start: 0, end: 0, line: 1, column: 1 },
    })
    const numExpr: TsirExpr = { k: "lit", value: 1, type: num, span: { file: "a.ts", start: 0, end: 0, line: 1, column: 1 } }
    const arrExpr: TsirExpr = { ...numExpr, type: numArray }
    expect(libCallThrows(libCall("lib:es/Math#floor", "Math.floor", null, [numExpr], num), identity)).toBeNull()
    expect(libCallThrows(libCall("lib:es/Array#prototype.flat", "Array.flat", arrExpr, [], numArray), identity)).toBeNull()
    expect(libCallThrows(libCall("lib:es/NotARealModel#member", null, null, [], num), identity)).toBe("unknown")
  })
})

describe("constructor forms (T-BLT-08): Map.new:copy, Map.new:entries, Set.new:copy", () => {
  const mapType = (key: TsirType, value: TsirType): TsirType => ({ k: "map", key, value })
  const setType = (elem: TsirType): TsirType => ({ k: "set", elem })
  const tuple = (elems: readonly TsirType[], readonly = false): TsirType => ({ k: "tuple", elems, readonly })
  const entriesOf = (key: TsirType, value: TsirType, readonly = false): TsirType => ({ k: "array", elem: tuple([key, value], readonly), readonly })
  const MAP = rowOf("lib:es/Map#constructor")
  const SET = rowOf("lib:es/Set#constructor")
  const formOf = (row: typeof MAP, arg: TsirType, result: TsirType): string => {
    const selected = selectForm(row, { receiver: null, args: [arg], result }, identity)
    return selected.k === "form" ? selected.form.id : `refused: ${selected.reason}`
  }

  it("Map.new:copy accepts exactly one map of the result's key and value types", () => {
    expect(formOf(MAP, mapType(str, num), mapType(str, num))).toBe("Map.new:copy")
    expect(formOf(MAP, mapType(str, mapType(str, num)), mapType(str, mapType(str, num)))).toBe("Map.new:copy")
    expect(formOf(MAP, mapType(str, num), mapType(str, bool))).toMatch(/^refused: a mismatched element type/)
    expect(formOf(MAP, mapType(num, num), mapType(str, num))).toMatch(/^refused: a mismatched element type/)
  })

  it("Map.new:entries accepts an array (or a read-only array) of two-element tuples of the result's types, with a string, number or boolean key", () => {
    expect(formOf(MAP, entriesOf(str, num), mapType(str, num))).toBe("Map.new:entries")
    expect(formOf(MAP, entriesOf(str, num, true), mapType(str, num))).toBe("Map.new:entries")
    expect(formOf(MAP, { ...(entriesOf(num, str) as object), readonly: true } as TsirType, mapType(num, str))).toBe("Map.new:entries")
    expect(formOf(MAP, entriesOf(bool, str), mapType(bool, str))).toBe("Map.new:entries")
    expect(formOf(MAP, entriesOf(str, num), mapType(str, str))).toMatch(/^refused: a mismatched element type/)
    expect(formOf(MAP, entriesOf(str, num), mapType(num, num))).toMatch(/^refused: a mismatched element type/)
    // Not pairs: an array of numbers, of triples, a bare tuple of tuples.
    expect(formOf(MAP, numArray, mapType(str, num))).toMatch(/^refused: a mismatched element type: the array's elements are not \[key, value\] tuples/)
    expect(formOf(MAP, { k: "array", elem: tuple([str, num, bool]), readonly: false }, mapType(str, num))).toMatch(/not \[key, value\] tuples/)
    expect(formOf(MAP, tuple([tuple([str, num])]), mapType(str, num))).toMatch(/^refused: a non-array iterable argument \(a tuple\)/)
    // A key kind the facade builds no JsKey for.
    expect(formOf(MAP, entriesOf({ k: "bigint" }, num), mapType({ k: "bigint" }, num))).toMatch(/^refused: a Map key type that is not string, number or boolean/)
  })

  it("Set.new:copy accepts exactly one set of the result's element type; Set.new:array is unchanged", () => {
    expect(formOf(SET, setType(num), setType(num))).toBe("Set.new:copy")
    expect(formOf(SET, setType(str), setType(str))).toBe("Set.new:copy")
    expect(formOf(SET, setType(num), setType(str))).toMatch(/^refused: a mismatched element type/)
    expect(formOf(SET, numArray, setType(num))).toBe("Set.new:array")
  })

  it("every other argument names its kind in the reason (a string, an iterator, a non-array iterable, undefined/null/optional)", () => {
    const m = mapType(str, num)
    for (const row of [MAP, SET]) {
      const result = row === MAP ? m : setType(str)
      expect(formOf(row, str, result), "string").toMatch(/^refused: a string argument/)
      expect(formOf(row, { k: "lit", value: "ab" }, result), "string literal").toMatch(/^refused: a string argument/)
      expect(formOf(row, { k: "undef" }, result)).toMatch(/^refused: an undefined or null argument/)
      expect(formOf(row, { k: "null" }, result)).toMatch(/^refused: an undefined or null argument/)
      expect(formOf(row, { k: "option", some: row === MAP ? m : setType(str), none: "undef" }, result)).toMatch(/^refused: an optional argument/)
      // An iterator's type has no TSIR mapping: the front hands the lowering diagnostic where the type would be.
      expect(formOf(row, { code: "TSL-E118" } as unknown as TsirType, result), "iterator").toMatch(/^refused: an iterator or other non-array iterable argument/)
      expect(formOf(row, { k: "lib", model: "lib:es/Iterator" as never, args: [] }, result), "lib").toMatch(/^refused: an iterator or other non-array iterable argument/)
    }
    expect(formOf(MAP, setType(tuple([str, num])), m)).toMatch(/^refused: a non-array iterable argument \(a Set\)/)
    expect(formOf(SET, m, setType(str))).toMatch(/^refused: a non-array iterable argument \(a Map\)/)
    // The reason does not depend on which sibling form is tried last.
    const siblings = (ids: readonly string[]) => ({ ...MAP, forms: ids.map((id) => MAP.forms.find((f) => f.id === id)!) }) as typeof MAP
    expect(formOf(siblings(["Map.new:copy", "Map.new:entries"]), str, m)).toBe(formOf(siblings(["Map.new:entries", "Map.new:copy"]), str, m))
    expect(formOf(siblings(["Map.new:copy", "Map.new:entries"]), numArray, m)).toBe(formOf(siblings(["Map.new:entries", "Map.new:copy"]), numArray, m))
  })

  it("a result the model does not represent is a mismatch, not a crash", () => {
    expect(formOf(MAP, mapType(str, num), { code: "TSL-E103" } as unknown as TsirType)).toMatch(/^refused: a mismatched element type/)
    expect(formOf(SET, setType(str), { code: "TSL-E103" } as unknown as TsirType)).toMatch(/^refused: a mismatched element type/)
  })

  it("one argument only: a constructor form with zero or two arguments is a count mismatch", () => {
    expect(selectForm(MAP, { receiver: null, args: [mapType(str, num), mapType(str, num)], result: mapType(str, num) }, identity).k).toBe("unmodelled")
    expect(selectForm(MAP, { receiver: null, args: [], result: mapType(str, num) }, identity)).toMatchObject({ k: "form", form: { id: "Map.new" } })
  })
})

describe("every FormId is listed by some catalogue row (T-BLT-03 review)", () => {
  it("no form is declared and unreachable", async () => {
    const { FORM_IDS } = await import("../src/builtins/forms.ts")
    const { catalogueRows } = await import("../src/builtins/catalogue.ts")
    const listed = new Set(catalogueRows().flatMap((row) => row.forms.map((f) => f.id)))
    expect(FORM_IDS.filter((id) => !listed.has(id))).toEqual([])
  })
})
