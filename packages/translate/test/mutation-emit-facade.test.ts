import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { FORM_IDS } from "@ts-lean/tsir/builtins"
import type { FormId } from "@ts-lean/tsir/builtins"
import { elementResultViolations, FACADE, facadeMonadic, facadeNames, optionResultForm, setKey } from "../src/facade.ts"
import type { FacadeCall, FacadeEmission } from "../src/facade.ts"
import { TranslatorRefusal } from "../src/refusal.ts"

/** In-process coverage of the library facade (`src/facade.ts`, D-03 §8, T-BLT-07) for the Stryker run of the `emit` area
 * (T-P2-76). Each row's comment in the facade states the Lean term the form emits; these cases pin it:
 * - the callback forms are monadic, callback(s) first and the receiver last;
 * - `slice` makes both bounds explicit (start `0`, end the receiver's length); `split` passes `Option`s;
 * - the equality forms lead with the equality function; `sort()` is pure on strings, fallible on numbers, refused otherwise;
 * - a set or a map keyed by numbers uses the fallible `M` term (two `frac` keys cannot be told apart), strings and
 *   booleans the pure one, each value wrapped in the `JsKey` of the element (or the RESULT's key) type;
 * - `Math.max`/`min` take the argument list; `Array.isArray` has no emission (it is a type test);
 * - `facadeMonadic` answers the row's `monadic` on placeholder operands, an optional-chain receiver read as its payload;
 * - `elementResultViolations` reports an option-result row with no `elementResult` and no allow entry, and every stale or
 *   reasonless allow entry. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true }) as TsirType
const set = (elem: TsirType): TsirType => ({ k: "set", elem }) as TsirType
const map = (key: TsirType, value: TsirType = NUM): TsirType => ({ k: "map", key, value }) as TsirType

const call = (form: FormId, parts: Partial<FacadeCall> = {}): FacadeCall => {
  const args = parts.args ?? []
  return { form, receiver: "xs", args, bareArgs: parts.bareArgs ?? args, receiverType: null, argTypes: [], resultType: NUM, ...parts }
}
const emit = (form: FormId, parts: Partial<FacadeCall> = {}): FacadeEmission => {
  const out = FACADE[form].emit(call(form, parts))
  if (out instanceof TranslatorRefusal) throw out
  return out
}
const refusal = (form: FormId, parts: Partial<FacadeCall> = {}): TranslatorRefusal => {
  const out = FACADE[form].emit(call(form, parts))
  if (!(out instanceof TranslatorRefusal)) throw new Error(`expected a refusal, got ${JSON.stringify(out)}`)
  return out
}

describe("callback forms: monadic, callbacks first, the receiver last", () => {
  it.each([
    ["Array.map", "TsLean.Array.mapM"],
    ["Array.map:idx", "TsLean.Array.mapIdxM"],
    ["Array.filter", "TsLean.Array.filterM"],
    ["Array.filter:idx", "TsLean.Array.filterIdxM"],
    ["Array.find", "TsLean.Array.findM"],
    ["Array.find:idx", "TsLean.Array.findIdxM"],
    ["Array.some", "TsLean.Array.someM"],
    ["Array.some:idx", "TsLean.Array.someIdxM"],
    ["Array.every", "TsLean.Array.everyM"],
    ["Array.every:idx", "TsLean.Array.everyIdxM"],
    ["Array.reduce", "TsLean.Array.reduceM"],
    ["Array.reduce:idx", "TsLean.Array.reduceIdxM"],
    ["Array.sort:cmp", "TsLean.Array.sort"],
  ] as [FormId, string][])("%s → %s", (form, fn) => {
    expect(emit(form, { args: ["f", "init"] })).toEqual({ fn, monadic: true, args: ["f", "init", "xs"] })
    expect(emit(form, { receiver: null, args: ["f"] })).toEqual({ fn, monadic: true, args: ["f"] })
    expect(FACADE[form].names).toEqual([fn])
  })
})

describe("member forms with the receiver first", () => {
  it.each([
    ["Array.at", "TsLean.Array.atIndex", true],
    ["String.at", "TsLean.JsString.atIdx", true],
    ["Math.floor", "TsLean.Math.floor", true],
    ["Math.ceil", "TsLean.Math.ceil", true],
    ["Math.trunc", "TsLean.Math.trunc", true],
    ["Math.round", "TsLean.Math.round", true],
    ["Math.abs", "TsLean.Math.abs", true],
    ["Math.sign", "TsLean.Math.sign", true],
    ["Math.pow", "TsLean.Math.pow", true],
    ["Array.flat", "TsLean.Array.flat", false],
    ["Array.concat", "TsLean.Array.concat", false],
    ["Number.isInteger", "TsLean.JsNum.isInteger", false],
    ["Number.isFinite", "TsLean.JsNum.isFinite", false],
    ["Number.isNaN", "TsLean.JsNum.isNaN", false],
    ["Map.new", "TsLean.JsMap.empty", false],
  ] as [FormId, string, boolean][])("%s → %s (monadic %s)", (form, fn, monadic) => {
    expect(emit(form, { args: ["a", "b"] })).toEqual({ fn, monadic, args: ["xs", "a", "b"] })
    expect(emit(form, { receiver: null, args: ["a"] })).toEqual({ fn, monadic, args: ["a"] })
    expect(FACADE[form].names).toEqual([fn])
  })
  it("only the element forms declare an element result", () => {
    const element = Object.entries(FACADE).filter(([, row]) => row.elementResult === true).map(([form]) => form).sort()
    expect(element).toEqual(["Array.at", "Array.find", "Array.find:idx", "Map.get"])
  })
})

describe("slice and split make the absent arguments explicit", () => {
  it("slice: start 0 and end the receiver's length when absent", () => {
    expect(emit("Array.slice")).toEqual({ fn: "TsLean.Array.slice", monadic: true, args: ["xs", "(TsLean.JsNum.int 0)", "(TsLean.Array.length xs)"] })
    expect(emit("Array.slice", { args: ["b"] })).toEqual({ fn: "TsLean.Array.slice", monadic: true, args: ["xs", "b", "(TsLean.Array.length xs)"] })
    expect(emit("Array.slice", { args: ["b", "e"] })).toEqual({ fn: "TsLean.Array.slice", monadic: true, args: ["xs", "b", "e"] })
    expect(FACADE["Array.slice"].names).toEqual(["TsLean.Array.slice", "TsLean.JsNum.int", "TsLean.Array.length"])
  })
  it("split: the separator and the limit are options", () => {
    expect(emit("String.split", { receiver: "s" })).toEqual({ fn: "TsLean.JsString.split", monadic: true, args: ["s", "none", "none"] })
    expect(emit("String.split", { receiver: "s", args: ["sep"] })).toEqual({ fn: "TsLean.JsString.split", monadic: true, args: ["s", "(some sep)", "none"] })
    expect(emit("String.split", { receiver: "s", args: ["sep", "n"] })).toEqual({ fn: "TsLean.JsString.split", monadic: true, args: ["s", "(some sep)", "(some n)"] })
  })
})

describe("equality and sort forms", () => {
  it("includes and indexOf lead with their equality", () => {
    expect(emit("Array.includes:num", { args: ["x"] })).toEqual({ fn: "TsLean.Array.includesM", monadic: true, args: ["TsLean.Array.sameValueZeroNumM", "xs", "x"] })
    expect(emit("Array.indexOf:num", { args: ["x"] })).toEqual({ fn: "TsLean.Array.indexOfM", monadic: true, args: ["TsLean.Array.strictNumM", "xs", "x"] })
    expect(FACADE["Array.includes:num"].names).toEqual(["TsLean.Array.includesM", "TsLean.Array.sameValueZeroNumM"])
    expect(FACADE["Array.indexOf:num"].names).toEqual(["TsLean.Array.indexOfM", "TsLean.Array.strictNumM"])
  })
  it("sort(): pure over strings, fallible over numbers, refused for any other element or receiver", () => {
    expect(emit("Array.sort:default", { receiverType: array(STR) })).toEqual({ fn: "TsLean.Array.sortDefaultStr", monadic: false, args: ["xs"] })
    expect(emit("Array.sort:default", { receiverType: array(NUM) })).toEqual({ fn: "TsLean.Array.sortDefault", monadic: true, args: ["xs"] })
    const why = "the library call form `Array.sort:default` has no facade row for this element type (strings and numbers only)"
    for (const receiverType of [array(BOOL), set(STR), null]) {
      const r = refusal("Array.sort:default", { receiverType })
      expect(r.code).toBe("TSL-E500")
      expect(r.detail).toBe(why)
    }
  })
  it("Array.isArray has no emission: it is a type test", () => {
    const r = refusal("Array.isArray")
    expect(r).toMatchObject({ code: "TSL-E500", detail: "the library call form `Array.isArray` is lowered to a type test, not emitted as a facade call" })
    expect(FACADE["Array.isArray"].names).toEqual([])
  })
})

describe("Math.max and Math.min take the argument list", () => {
  it.each([["Math.max"], ["Math.min"]] as [FormId][])("%s", (form) => {
    const fn = `TsLean.${form}`
    expect(emit(form, { receiver: null, args: ["(a b)", "c"], bareArgs: ["a b", "c"] })).toEqual({ fn, monadic: true, args: ["[a b, c]"] })
    expect(emit(form, { receiver: null })).toEqual({ fn, monadic: true, args: ["[]"] })
    expect(FACADE[form].names).toEqual([fn])
  })
})

describe("keys of sets and maps", () => {
  it("setKey: a number, a boolean, else a string key; a literal's is its kind's (T-P6-171)", () => {
    expect(setKey(NUM)).toBe("TsLean.JsKey.num")
    expect(setKey(BOOL)).toBe("TsLean.JsKey.bool")
    expect(setKey(STR)).toBe("TsLean.JsKey.str")
    expect(setKey({ k: "lit", value: 1 } as TsirType)).toBe("TsLean.JsKey.num")
    expect(setKey({ k: "lit", value: 0 } as TsirType)).toBe("TsLean.JsKey.num")
    expect(setKey({ k: "lit", value: true } as TsirType)).toBe("TsLean.JsKey.bool")
    expect(setKey({ k: "lit", value: false } as TsirType)).toBe("TsLean.JsKey.bool")
    expect(setKey({ k: "lit", value: "a" } as TsirType)).toBe("TsLean.JsKey.str")
  })
  it("Set.has wraps the argument in the receiver's key; numbers use the fallible hasM", () => {
    expect(emit("Set.has", { receiver: "s", args: ["x"], receiverType: set(NUM) })).toEqual({ fn: "TsLean.JsSet.hasM", monadic: true, args: ["s", "(TsLean.JsKey.num x)"] })
    expect(emit("Set.has", { receiver: "s", args: ["x"], receiverType: set(BOOL) })).toEqual({ fn: "TsLean.JsSet.has", monadic: false, args: ["s", "(TsLean.JsKey.bool x)"] })
    expect(emit("Set.has", { receiver: "s", args: ["x"], receiverType: set(STR) })).toEqual({ fn: "TsLean.JsSet.has", monadic: false, args: ["s", "(TsLean.JsKey.str x)"] })
    expect(emit("Set.has", { receiver: "s", args: ["x"], receiverType: array(NUM) })).toEqual({ fn: "TsLean.JsSet.has", monadic: false, args: ["s", "(TsLean.JsKey.str x)"] })
    expect(emit("Set.has", { receiver: "s", args: ["x"], receiverType: null })).toEqual({ fn: "TsLean.JsSet.has", monadic: false, args: ["s", "(TsLean.JsKey.str x)"] })
    expect(FACADE["Set.has"].names).toEqual(["TsLean.JsSet.has", "TsLean.JsSet.hasM", "TsLean.JsKey.num", "TsLean.JsKey.bool", "TsLean.JsKey.str"])
  })
  it("new Set wraps the elements in the result's key; numbers use the fallible ofValuesM", () => {
    expect(emit("Set.new", { receiver: null, resultType: set(NUM) })).toEqual({ fn: "TsLean.JsSet.ofValuesM", monadic: true, args: ["[]"] })
    expect(emit("Set.new", { receiver: null, resultType: set(STR) })).toEqual({ fn: "TsLean.JsSet.ofValues", monadic: false, args: ["[]"] })
    expect(emit("Set.new:array", { receiver: null, args: ["xs"], resultType: set(NUM) })).toEqual({ fn: "TsLean.JsSet.ofValuesM", monadic: true, args: ["(_root_.List.map TsLean.JsKey.num xs)"] })
    expect(emit("Set.new:array", { receiver: null, args: ["xs"], resultType: set(BOOL) })).toEqual({ fn: "TsLean.JsSet.ofValues", monadic: false, args: ["(_root_.List.map TsLean.JsKey.bool xs)"] })
    expect(emit("Set.new:array", { receiver: null, args: ["xs"], resultType: NUM })).toEqual({ fn: "TsLean.JsSet.ofValues", monadic: false, args: ["(_root_.List.map TsLean.JsKey.str xs)"] })
    expect(FACADE["Set.new"].names).toEqual(["TsLean.JsSet.ofValues", "TsLean.JsSet.ofValuesM"])
    expect(FACADE["Set.new:array"].names).toEqual(["TsLean.JsSet.ofValues", "TsLean.JsSet.ofValuesM", "TsLean.JsSet.ofTexts", "TsLean.JsSet.ofNumbersM", "_root_.List.map", "TsLean.JsKey.num", "TsLean.JsKey.bool", "TsLean.JsKey.str"])
  })
  it("new Map(entries) wraps each key in the result's key type; numbers use the fallible ofEntriesM", () => {
    const entries = (key: string): string => `(_root_.List.map (_root_.Prod.map ${key} _root_.id) es)`
    expect(emit("Map.new:entries", { receiver: null, args: ["es"], resultType: map(NUM) })).toEqual({ fn: "TsLean.JsMap.ofEntriesM", monadic: true, args: [entries("TsLean.JsKey.num")] })
    expect(emit("Map.new:entries", { receiver: null, args: ["es"], resultType: map(BOOL) })).toEqual({ fn: "TsLean.JsMap.ofEntries", monadic: false, args: [entries("TsLean.JsKey.bool")] })
    expect(emit("Map.new:entries", { receiver: null, args: ["es"], resultType: map(STR) })).toEqual({ fn: "TsLean.JsMap.ofEntries", monadic: false, args: [entries("TsLean.JsKey.str")] })
    expect(emit("Map.new:entries", { receiver: null, args: ["es"], resultType: set(NUM) })).toEqual({ fn: "TsLean.JsMap.ofEntries", monadic: false, args: [entries("TsLean.JsKey.str")] })
    expect(FACADE["Map.new:entries"].names).toEqual(["TsLean.JsMap.ofEntries", "TsLean.JsMap.ofEntriesM", "TsLean.JsMap.ofTexts", "TsLean.JsMap.ofNumbersM", "_root_.List.map", "_root_.Prod.map", "_root_.id", "TsLean.JsKey.num", "TsLean.JsKey.bool", "TsLean.JsKey.str"])
  })
  it("copying a Map or a Set is the identity copy, pure", () => {
    expect(emit("Map.new:copy", { receiver: null, args: ["m"] })).toEqual({ fn: "TsLean.JsMap.copy", monadic: false, args: ["m"] })
    expect(emit("Set.new:copy", { receiver: null, args: ["s"] })).toEqual({ fn: "TsLean.JsSet.copy", monadic: false, args: ["s"] })
    expect(FACADE["Map.new:copy"].names).toEqual(["TsLean.JsMap.copy"])
    expect(FACADE["Set.new:copy"].names).toEqual(["TsLean.JsSet.copy"])
  })
})

describe("the form table", () => {
  it("has one row per form", () => {
    expect(Object.keys(FACADE).sort()).toEqual([...FORM_IDS].sort())
  })
  it("facadeNames: every name a row may emit, once, sorted", () => {
    const names = facadeNames()
    expect(names).toEqual([...new Set(names)].sort())
    expect(names).toContain("TsLean.JsKey.num")
    expect(names).toContain("TsLean.Array.mapM")
    expect(names.filter((n) => n === "TsLean.JsKey.num")).toHaveLength(1)
    expect(names).toEqual([...new Set(Object.values(FACADE).flatMap((row) => row.names))].sort())
  })
})

describe("optionResultForm: the instance member's own result is an option", () => {
  it.each([
    ["Array.find", true],
    ["Array.find:idx", true],
    ["Array.at", true],
    ["String.at", true],
    ["Array.map", false],
    ["Array.reduce", false],
    ["Math.max", false],
    ["Map", false],
    ["Map.get", true],
  ])("%s → %s", (form, option) => {
    expect(optionResultForm(form)).toBe(option)
  })
})

describe("elementResultViolations", () => {
  const optionResult = (form: string): boolean => form.startsWith("opt")
  it("the production table has none", () => {
    expect(elementResultViolations(FACADE, { "String.at": "a string's element is a string, never an option" })).toEqual([])
  })
  it("reports an option-result row that decides neither", () => {
    expect(elementResultViolations({ optA: {}, plain: {} }, {}, optionResult)).toEqual(["optA: an option-result row decides neither elementResult nor an allow-list entry"])
    expect(elementResultViolations({ optA: { elementResult: true } }, {}, optionResult)).toEqual([])
    expect(elementResultViolations({ optA: {} }, { optA: "why" }, optionResult)).toEqual([])
  })
  it("reports an allow entry that names no option-result row, one for a row that declares elementResult, one with no reason", () => {
    expect(elementResultViolations({ plain: {} }, { plain: "why" }, optionResult)).toEqual(["plain: allow-list entry names no option-result row"])
    expect(elementResultViolations({}, { optMissing: "why" }, optionResult)).toEqual(["optMissing: allow-list entry names no option-result row"])
    expect(elementResultViolations({ optA: { elementResult: true } }, { optA: "why" }, optionResult)).toEqual(["optA: allow-list entry for a row that declares elementResult"])
    expect(elementResultViolations({ optA: {} }, { optA: "  " }, optionResult)).toEqual(["optA: allow-list entry has no reason"])
    expect(elementResultViolations({}, { plain: "" }, optionResult)).toEqual(["plain: allow-list entry names no option-result row", "plain: allow-list entry has no reason"])
  })
  it("an inherited key is not an allow entry or a row", () => {
    const allow = Object.create({ optA: "inherited" }) as Record<string, string>
    expect(elementResultViolations({ optA: {} }, allow, optionResult)).toEqual(["optA: an option-result row decides neither elementResult nor an allow-list entry"])
    const rows = Object.create({ optB: {} }) as Record<string, object>
    expect(elementResultViolations(rows, { optB: "why" }, optionResult)).toEqual(["optB: allow-list entry names no option-result row"])
  })
  it("defaults to the catalogue's option-result rule", () => {
    expect(elementResultViolations({ "Array.find": {} }, {})).toEqual(["Array.find: an option-result row decides neither elementResult nor an allow-list entry"])
    expect(elementResultViolations({ "Array.map": {} }, {})).toEqual([])
  })
})

describe("facadeMonadic: whether a call binds with ←, from its types", () => {
  const SPAN = { file: "p.ts", start: 0, end: 0, line: 1, column: 1 }
  const v = (type: TsirType): TsirExpr => ({ k: "var", ref: "l:x", type, span: SPAN }) as unknown as TsirExpr
  const lib = (form: FormId | null, receiver: TsirExpr | null, args: TsirExpr[], type: TsirType): Extract<TsirExpr, { readonly k: "libCall" }> =>
    ({ k: "libCall", model: "x:es/Set#prototype.has", form, receiver, args, type, span: SPAN }) as unknown as Extract<TsirExpr, { readonly k: "libCall" }>
  const identity = { resolve: (t: TsirType) => t }
  it("a call with no form is fallible", () => {
    expect(facadeMonadic(lib(null, null, [], NUM), identity)).toBe(true)
  })
  it("a refused form is fallible", () => {
    expect(facadeMonadic(lib("Array.isArray", null, [v(NUM)], BOOL), identity)).toBe(true)
    expect(facadeMonadic(lib("Array.sort:default", v(array(BOOL)), [], array(BOOL)), identity)).toBe(true)
  })
  it("answers the row's own monadic, read from the receiver's and the result's types", () => {
    expect(facadeMonadic(lib("Set.has", v(set(NUM)), [v(NUM)], BOOL), identity)).toBe(true)
    expect(facadeMonadic(lib("Set.has", v(set(STR)), [v(STR)], BOOL), identity)).toBe(false)
    expect(facadeMonadic(lib("Set.new", null, [], set(NUM)), identity)).toBe(true)
    expect(facadeMonadic(lib("Set.new", null, [], set(STR)), identity)).toBe(false)
    expect(facadeMonadic(lib("Number.isNaN", null, [v(NUM)], BOOL), identity)).toBe(false)
    expect(facadeMonadic(lib("Array.sort:default", v(array(STR)), [], array(STR)), identity)).toBe(false)
  })
  it("reads an optional-chain receiver as its payload", () => {
    const opt = (t: TsirType): TsirType => ({ k: "option", some: t, none: "undef" }) as TsirType
    expect(facadeMonadic(lib("Set.has", v(opt(set(STR))), [v(STR)], opt(BOOL)), identity)).toBe(false)
    expect(facadeMonadic(lib("Set.has", v(opt(set(NUM))), [v(NUM)], opt(BOOL)), identity)).toBe(true)
    expect(facadeMonadic(lib("Array.sort:default", v(opt(array(STR))), [], opt(array(STR))), identity)).toBe(false)
  })
  it("resolves the receiver, its payload and the result through the resolver", () => {
    const named = (t: TsirType): TsirType => ({ k: "ref", decl: `t:p.ts#${t.k}` }) as TsirType
    const table = new Map<string, TsirType>([["t:p.ts#set", set(STR)], ["t:p.ts#option", { k: "option", some: named(set(STR)), none: "undef" } as TsirType], ["t:p.ts#map", map(STR)]])
    const resolver = { resolve: (t: TsirType) => (t.k === "ref" ? table.get(t.decl) ?? t : t) }
    expect(facadeMonadic(lib("Set.has", v(named(set(STR))), [v(STR)], BOOL), resolver)).toBe(false)
    expect(facadeMonadic(lib("Set.has", v({ k: "ref", decl: "t:p.ts#option" } as TsirType), [v(STR)], BOOL), resolver)).toBe(false)
    const numSet = { k: "ref", decl: "t:p.ts#numset" } as TsirType
    const numResolver = { resolve: (t: TsirType) => (t.k === "ref" && t.decl === "t:p.ts#numset" ? set(NUM) : resolver.resolve(t)) }
    expect(facadeMonadic(lib("Set.new", null, [], numSet), numResolver)).toBe(true)
    expect(facadeMonadic(lib("Set.has", v(numSet), [v(NUM)], BOOL), numResolver)).toBe(true)
  })
  it("passes the argument expressions and placeholder Lean names to the row", () => {
    // JSON.stringify reads the argument's expression and spells a record through the Lean names it is given.
    expect(facadeMonadic(lib("JSON.stringify", null, [v(NUM)], STR), identity)).toBe(true)
  })
})

describe("facadeMonadic spells a record through placeholder Lean names", () => {
  it("JSON.stringify of a record value built by an object literal", () => {
    const SPAN = { file: "p.ts", start: 0, end: 0, line: 1, column: 1 }
    const R = { k: "ref", decl: "t:p.ts#R" } as TsirType
    const decl = { k: "record", id: "t:p.ts#R", name: "R", fields: [{ name: "n", type: NUM, optional: false }], exact: true }
    const obj = { k: "object", decl: "t:p.ts#R", fields: [{ name: "n", value: { k: "lit", value: 1, type: NUM, span: SPAN } }], type: R, span: SPAN } as unknown as TsirExpr
    const call = { k: "libCall", model: "x:es/JSON#stringify", form: "JSON.stringify", receiver: null, args: [obj], type: STR, span: SPAN } as unknown as Extract<TsirExpr, { readonly k: "libCall" }>
    const resolver = { resolve: (t: TsirType) => t, decl: (id: string) => (id === "t:p.ts#R" ? decl : undefined) } as never
    expect(facadeMonadic(call, resolver)).toBe(true)
  })
})
