import { describe, expect, it } from "vitest"

import "../src/builtins/es/index.ts"
import { builtinRow } from "../src/builtins/catalogue.ts"
import { builtinRef } from "../src/builtins/ref.ts"
import { formById, libCallThrows, selectForm } from "../src/builtins/forms.ts"
import type { FormCall, TypeResolver } from "../src/builtins/forms.ts"
import type { TsirExpr, TsirType } from "../src/schema.ts"

/** T-P6-46: the catalogue forms `Object.entries:record` and `Object.fromEntries:record` over a string-keyed plain object
 * (`Record<string, V>`, the TSIR `map` marked `plain`, T-P2-158). Each is selected only for its exact shape: the operand
 * or the result a plain object (never an ES `Map`, whose `entries` is an iterator, nor a record), the pairs `[string, V]`
 * of the object's own value type. Every other shape keeps the opaque external, with the form's reason. */

const identity: TypeResolver = { resolve: (t) => t }
const num: TsirType = { k: "num" }
const str: TsirType = { k: "str" }
const plain = (value: TsirType, key: TsirType = str): TsirType => ({ k: "map", key, value, plain: true })
const esMap = (value: TsirType): TsirType => ({ k: "map", key: str, value })
const pairs = (key: TsirType, value: TsirType): TsirType => ({ k: "array", elem: { k: "tuple", elems: [key, value], readonly: false }, readonly: false })

const ENTRIES = builtinRow(builtinRef("lib:es/Object#entries")!)
const FROM_ENTRIES = builtinRow(builtinRef("lib:es/Object#fromEntries")!)

const select = (row: typeof ENTRIES, call: FormCall, types: TypeResolver = identity): string => {
  const selected = selectForm(row, call, types)
  return selected.k === "form" ? selected.form.id : `unmodelled: ${selected.reason}`
}

describe("`Object.entries:record` (T-P6-46)", () => {
  it("is selected for a plain object and the list of its `[string, V]` pairs", () => {
    expect(select(ENTRIES, { receiver: null, args: [plain(num)], result: pairs(str, num) })).toBe("Object.entries:record")
    const optional: TsirType = { k: "option", some: num, none: "undef" }
    expect(select(ENTRIES, { receiver: null, args: [plain(optional)], result: pairs(str, optional) })).toBe("Object.entries:record")
    // A plain object whose key is a string literal (the marker admits one, T-P2-158) reads `string` keys.
    expect(select(ENTRIES, { receiver: null, args: [plain(num, { k: "lit", value: "a" })], result: pairs(str, num) })).toBe("Object.entries:record")
  })

  it("follows an alias to the plain object, and refuses an ES `Map`, a record and an `unknown` value", () => {
    const alias: TsirType = { k: "ref", decl: "t:m.ts#Lookup" } as TsirType
    const types: TypeResolver = { resolve: (t) => (t === alias ? plain(num) : t) }
    expect(select(ENTRIES, { receiver: null, args: [alias], result: pairs(str, num) }, types)).toBe("Object.entries:record")
    expect(select(ENTRIES, { receiver: null, args: [esMap(num)], result: pairs(str, num) })).toMatch(/^unmodelled: an `Object.entries` operand that is not a string-keyed plain object/)
    expect(select(ENTRIES, { receiver: null, args: [{ k: "ref", decl: "t:m.ts#R" } as TsirType], result: pairs(str, num) })).toMatch(/operand that is not a string-keyed plain object/)
  })

  it("refuses a result that is not the object's pairs: another value type, a key that is not a string, no pair list", () => {
    expect(select(ENTRIES, { receiver: null, args: [plain(num)], result: pairs(str, str) })).toMatch(/^unmodelled: an `Object.entries` result that is not the list/)
    expect(select(ENTRIES, { receiver: null, args: [plain(num)], result: pairs(num, num) })).toMatch(/result that is not the list/)
    expect(select(ENTRIES, { receiver: null, args: [plain(num)], result: { k: "array", elem: num, readonly: false } })).toMatch(/result that is not the list/)
    expect(select(ENTRIES, { receiver: null, args: [plain(num)], result: { k: "array", elem: { k: "tuple", elems: [str, num, num], readonly: false }, readonly: false } })).toMatch(/result that is not the list/)
  })

  it("is a static call of one argument", () => {
    expect(select(ENTRIES, { receiver: plain(num), args: [plain(num)], result: pairs(str, num) })).toMatch(/is a static call/)
    expect(select(ENTRIES, { receiver: null, args: [], result: pairs(str, num) })).toMatch(/expects 1 argument/)
  })
})

describe("`Object.fromEntries:record` (T-P6-46)", () => {
  it("is selected for an array of `[string, V]` pairs into a plain object of value `V`", () => {
    expect(select(FROM_ENTRIES, { receiver: null, args: [pairs(str, num)], result: plain(num) })).toBe("Object.fromEntries:record")
    // A string-literal key is a string (ToPropertyKey of a string is the string).
    expect(select(FROM_ENTRIES, { receiver: null, args: [pairs({ k: "lit", value: "k" }, num)], result: plain(num) })).toBe("Object.fromEntries:record")
  })

  it("keeps the opaque external for a key that is not a string, an iterable that is not an array, another value type or result", () => {
    expect(select(FROM_ENTRIES, { receiver: null, args: [pairs(num, num)], result: plain(num) })).toMatch(/^unmodelled: an `Object.fromEntries` key that is not a string/)
    expect(select(FROM_ENTRIES, { receiver: null, args: [esMap(num)], result: plain(num) })).toMatch(/argument that is not an array of `\[key, value\]` pairs/)
    expect(select(FROM_ENTRIES, { receiver: null, args: [{ k: "array", elem: num, readonly: false }], result: plain(num) })).toMatch(/argument that is not an array of `\[key, value\]` pairs/)
    expect(select(FROM_ENTRIES, { receiver: null, args: [pairs(str, str)], result: plain(num) })).toMatch(/value that is not of the result's value type/)
    expect(select(FROM_ENTRIES, { receiver: null, args: [pairs(str, num)], result: esMap(num) })).toMatch(/result that is not a string-keyed plain object/)
    expect(select(FROM_ENTRIES, { receiver: plain(num), args: [pairs(str, num)], result: plain(num) })).toMatch(/is a static call/)
  })

  it("throws nothing over the pairs it accepts, while the row keeps the conservative facts of its opaque calls", () => {
    expect(formById("Object.fromEntries:record").throws).toBeUndefined()
    expect(formById("Object.entries:record").throws).toBeUndefined()
    const call = (form: "Object.fromEntries:record" | "Object.entries:record", model: string): TsirExpr =>
      ({ k: "libCall", model, form, receiver: null, args: [], type: num, span: { file: "m.ts", start: 0, end: 0, line: 1, column: 1 } }) as unknown as TsirExpr
    expect(libCallThrows(call("Object.fromEntries:record", "lib:es/Object#fromEntries") as never)).toBeNull()
    expect(libCallThrows(call("Object.entries:record", "lib:es/Object#entries") as never)).toBeNull()
    // An iterable argument may run user code: the opaque `fromEntries` keeps throws `always` and retains its argument.
    expect(FROM_ENTRIES.facts.throws).toEqual({ k: "always" })
    expect(FROM_ENTRIES.facts.retainsArgs).toBe(true)
    expect(FROM_ENTRIES.facts.result).toEqual({ k: "fresh" })
    // `entries` is a reflective read of its operand (R-Exact reads it), non-throwing and non-retaining.
    expect(ENTRIES.facts.reflects).toEqual({ operand: "arg0", deep: false })
    expect(ENTRIES.facts.throws).toEqual({ k: "never" })
    expect(ENTRIES.facts.retainsArgs).toBe(false)
  })
})
