import { describe, expect, it } from "vitest"
import { DATE_FORM_MEMBERS, FORM_IDS, ownResultOf } from "@ts-lean/tsir/builtins"
import type { FormId } from "@ts-lean/tsir/builtins"
import { CLOCK_FORMS } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { isMonadic } from "../src/expr.ts"
import { elementResultViolations, FACADE, facadeMonadic, facadeNames, optionResultForm } from "../src/facade.ts"
import type { FacadeCall, FacadeEmission, FacadeRow } from "../src/facade.ts"
import { TranslatorRefusal } from "../src/refusal.ts"
import { pathToFileURL } from "node:url"
import { join } from "node:path"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { expectRejected } from "./support/rejected.ts"
import { translateOne } from "./support/translate-one.ts"
import { ProjectErrors, recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-BLT-07: the translator emits a library call by its recorded FORM. `FACADE` is the whole of its library
 * knowledge, keyed by the closed union `FormId` (D-03 §8). */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const FN: TsirType = { k: "fn", params: [NUM], result: BOOL, throws: null } as unknown as TsirType
const FN2: TsirType = { k: "fn", params: [NUM, NUM], result: BOOL, throws: null } as unknown as TsirType
const arrayOf = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false }) as TsirType
const setOf = (elem: TsirType): TsirType => ({ k: "set", elem }) as unknown as TsirType
const mapOf = (key: TsirType, value: TsirType): TsirType => ({ k: "map", key, value }) as unknown as TsirType

/** A synthetic call: operands named `r` (receiver) and `a`, `b`, `c` (arguments), as the emitter hands them over. */
function call(form: FormId, over: Partial<FacadeCall> & { readonly argc?: number } = {}): FacadeCall {
  const names = ["a", "b", "c"].slice(0, over.argc ?? over.args?.length ?? 0)
  const args = over.args ?? names.map((n) => `(${n})`)
  return {
    form,
    receiver: over.receiver === undefined ? null : over.receiver,
    args,
    bareArgs: over.bareArgs ?? args.map((a) => a.slice(1, -1)),
    receiverType: over.receiverType ?? null,
    inConstant: over.inConstant ?? false,
    argTypes: over.argTypes ?? args.map(() => NUM),
    resultType: over.resultType ?? NUM,
  }
}

const emit = (c: FacadeCall): FacadeEmission => {
  const out = FACADE[c.form].emit(c)
  if (out instanceof TranslatorRefusal) throw out
  return out
}

describe("FACADE is complete and keyed by form", () => {
  it("has exactly the keys of FORM_IDS (type level and runtime)", () => {
    type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
    const sameKeys: Equal<keyof typeof FACADE, FormId> = true
    expect(sameKeys).toBe(true)
    expect(Object.keys(FACADE).sort()).toEqual([...FORM_IDS].sort())
  })

  it("facadeNames is the sorted, duplicate-free union of the rows' names", () => {
    const names = facadeNames()
    expect([...names]).toEqual([...new Set(names)].sort())
    for (const row of Object.values(FACADE)) for (const name of row.names) expect(names).toContain(name)
  })

  it("every row's emission names a name it declares", () => {
    const declared = new Set(facadeNames())
    const operands = { receiver: "(r)", args: ["(a)", "(b)"], argTypes: [NUM, NUM] }
    for (const form of FORM_IDS) {
      for (const types of [{ receiverType: arrayOf(STR) }, { receiverType: arrayOf(NUM) }, { receiverType: setOf(NUM), resultType: setOf(NUM) }, { receiverType: setOf(STR), resultType: setOf(STR) }]) {
        const out = FACADE[form].emit({ form, bareArgs: ["a", "b"], resultType: NUM, ...operands, ...types })
        if (out instanceof TranslatorRefusal) continue
        expect(declared.has(out.fn), `${form}: ${out.fn}`).toBe(true)
        for (const arg of out.args) {
          const head = /^\(?([A-Za-z_][\w.]*)/.exec(arg)?.[1]
          if (head !== undefined && head.includes(".") && /^(TsLean|_root_)\./.test(head)) expect(declared.has(head), `${form}: ${head}`).toBe(true)
        }
      }
    }
  })
})

describe("rows that return an option (T-BLT-12: the optional-chain call flattens them instead of wrapping; T-BLT-31: decided by `memberResultOf`)", () => {
  // A form id is `<Owner>.<member>[:variant]`: the row it belongs to is the instance member of that owner.
  const ownResult = (form: FormId) => {
    const [owner, member] = form.split(":")[0]!.split(".") as [string, string]
    return ownResultOf({ owner, member, placement: "instance" })
  }
  it("exactly the find, at and Map.get forms are option-always rows; reduce reads its accumulator; every other row's application is wrapped in `some` under a chain", () => {
    expect(FORM_IDS.filter((form) => ownResult(form) === "option")).toEqual(["Array.find", "Array.find:idx", "Array.at", "String.at", "Map.get"])
    expect(FORM_IDS.filter((form) => ownResult(form) === "seed")).toEqual(["Array.reduce", "Array.reduce:idx"])
  })

  it("exactly the rows that read an ELEMENT of the receiver (a map's value included, T-P2-138) declare elementResult (T-BLT-15: joined over `(W | undefined)[]`); String.at does not", () => {
    const elementReaders = FORM_IDS.filter((form) => FACADE[form].elementResult === true)
    expect(elementReaders).toEqual(["Array.find", "Array.find:idx", "Array.at", "Map.get"])
    // an element row returns an option, so it is an option-always row too
    for (const form of elementReaders) expect(ownResult(form), form).toBe("option")
  })

  // T-BLT-34 (C03.42): the decision is DERIVED, not listed. Every option-result row declares `elementResult` or is named
  // here with the reason it is not an element reader; a new option-result row fails until someone decides.
  const NOT_ELEMENT_READERS: Readonly<Record<string, string>> = {
    "String.at": "a string's element is a one-unit string, never an option: there is nothing to join",
  }

  it("every option-result row of FACADE decides elementResult or is allow-listed with a reason; no allow entry is dead (T-BLT-34)", () => {
    expect(elementResultViolations(FACADE, NOT_ELEMENT_READERS)).toEqual([])
    // the predicate is the catalogue's own judgement (`ownResultOf`), the same one the pin above reads
    for (const form of FORM_IDS) expect(optionResultForm(form), form).toBe(ownResult(form) === "option")
    // the allow list names only option-result rows that do not declare elementResult (no dead entries)
    for (const form of Object.keys(NOT_ELEMENT_READERS)) {
      expect(FORM_IDS as readonly string[], form).toContain(form)
      expect(optionResultForm(form), form).toBe(true)
      expect(FACADE[form as FormId].elementResult, form).toBeUndefined()
    }
  })

  it("the checker rejects an option-result row that forgets elementResult, a dead allow entry and an entry with no reason (scratch tables, T-BLT-34)", () => {
    const optionRows = (form: string): boolean => form === "Array.find" || form === "Array.atPure" || form === "String.at"
    // T-BLT-15's mutant M13: a PURE element reader added without `elementResult`
    const atPure: FacadeRow = { names: ["TsLean.Array.atPure"], emit: () => ({ fn: "TsLean.Array.atPure", monadic: false, args: [] }) }
    const forgot: Record<string, FacadeRow> = { ...FACADE, "Array.atPure": atPure }
    expect(elementResultViolations(forgot, NOT_ELEMENT_READERS, optionRows)).toEqual(["Array.atPure: an option-result row decides neither elementResult nor an allow-list entry"])
    expect(elementResultViolations({ ...forgot, "Array.atPure": { elementResult: true } }, NOT_ELEMENT_READERS, optionRows)).toEqual([])
    // a row that is not an option result needs no decision
    expect(elementResultViolations({ "Array.map": {} }, {}, optionRows)).toEqual([])
    // a dead allow entry: a form with no row, a row that is no option result, a row that declares elementResult
    expect(elementResultViolations(FACADE, { ...NOT_ELEMENT_READERS, "Array.gone": "removed" })).toEqual(["Array.gone: allow-list entry names no option-result row"])
    expect(elementResultViolations(FACADE, { ...NOT_ELEMENT_READERS, "Array.map": "not an element" })).toEqual(["Array.map: allow-list entry names no option-result row"])
    expect(elementResultViolations(FACADE, { ...NOT_ELEMENT_READERS, "Array.at": "duplicate" })).toEqual(["Array.at: allow-list entry for a row that declares elementResult"])
    // the reason is required
    expect(elementResultViolations(FACADE, { "String.at": " " })).toEqual(["String.at: allow-list entry has no reason"])
    // and removing String.at's entry reports String.at
    expect(elementResultViolations(FACADE, {})).toEqual(["String.at: an option-result row decides neither elementResult nor an allow-list entry"])
  })

  it("facadeMonadic reads the row on the payload of an optional-chain receiver (a number set is fallible, a string set is not)", () => {
    const types = { resolve: (type: TsirType): TsirType => type }
    const chainHas = (elem: TsirType): Extract<TsirExpr, { readonly k: "libCall" }> =>
      ({ k: "libCall", model: "lib:es/Set#prototype.has", form: "Set.has", receiver: { k: "var", ref: "l:s", type: { k: "option", some: setOf(elem), none: "undef" } }, args: [{ k: "var", ref: "l:x", type: elem }], type: { k: "option", some: BOOL, none: "undef" } }) as unknown as Extract<TsirExpr, { readonly k: "libCall" }>
    expect(facadeMonadic(chainHas(STR), types)).toBe(false)
    expect(facadeMonadic(chainHas(NUM), types)).toBe(true)
  })
})

describe("the facts of a form that the emitters read from its row (T-TRK-54)", () => {
  const declaring = (has: (row: FacadeRow) => boolean): readonly FormId[] => FORM_IDS.filter((form) => has(FACADE[form]))

  it("tupleElements: Array.flat alone takes a list of lists", () => {
    expect(declaring((row) => row.tupleElements === "refused")).toEqual(["Array.flat"])
  })

  it("tupleArgument: Array.concat alone appends a list argument", () => {
    expect(declaring((row) => row.tupleArgument === "refused")).toEqual(["Array.concat"])
  })

  it("annotateResult: Map.new alone emits a term that names no type", () => {
    expect(declaring((row) => row.annotateResult === true)).toEqual(["Map.new"])
  })

  it("predicateNarrows: the two filter forms and the two find forms (T-P6-134)", () => {
    expect(declaring((row) => row.predicateNarrows === true)).toEqual(["Array.filter", "Array.filter:idx", "Array.find", "Array.find:idx"])
  })

  it("dateSetter: the two Date setter forms, and they are the forms of every `set…` member of a Date", () => {
    const setters = declaring((row) => row.dateSetter === true)
    expect(setters).toEqual(["Date.setUTC", "Date.setLocal"])
    for (const [member, { form }] of DATE_FORM_MEMBERS) expect(setters.includes(form), member).toBe(member.startsWith("set"))
  })

  it("clockRead: exactly the clock forms, each the function its row emits", () => {
    expect(new Set(declaring((row) => row.clockRead !== undefined))).toEqual(CLOCK_FORMS)
    expect(FACADE["Date.now"].clockRead).toBe("TsLean.JsDate.Clock.now")
    expect(FACADE["Date.new:now"].clockRead).toBe("TsLean.JsDate.Clock.date")
    for (const form of ["Date.now", "Date.new:now"] as const) expect(emit(call(form)), form).toEqual({ fn: FACADE[form].clockRead, monadic: false, args: [] })
  })
})

describe("per-form emission (no Lean)", () => {
  const R = "(r)"
  it("callback forms: callback first, receiver LAST, monadic", () => {
    for (const [form, fn] of [
      ["Array.map", "TsLean.Array.mapM"], ["Array.map:idx", "TsLean.Array.mapIdxM"],
      ["Array.filter", "TsLean.Array.filterM"], ["Array.filter:idx", "TsLean.Array.filterIdxM"],
      ["Array.find", "TsLean.Array.findM"], ["Array.find:idx", "TsLean.Array.findIdxM"],
      ["Array.some", "TsLean.Array.someM"], ["Array.some:idx", "TsLean.Array.someIdxM"],
      ["Array.every", "TsLean.Array.everyM"], ["Array.every:idx", "TsLean.Array.everyIdxM"],
    ] as const) {
      expect(emit(call(form, { receiver: R, args: ["(f)"], receiverType: arrayOf(NUM) })), form).toEqual({ fn, monadic: true, args: ["(f)", R] })
    }
  })

  it("reduce keeps (callback, init) before the receiver", () => {
    expect(emit(call("Array.reduce", { receiver: R, args: ["(f)", "(z)"] }))).toEqual({ fn: "TsLean.Array.reduceM", monadic: true, args: ["(f)", "(z)", R] })
    expect(emit(call("Array.reduce:idx", { receiver: R, args: ["(f)", "(z)"] }))).toEqual({ fn: "TsLean.Array.reduceIdxM", monadic: true, args: ["(f)", "(z)", R] })
  })

  it("flat and concat are pure with the receiver first", () => {
    expect(emit(call("Array.flat", { receiver: R }))).toEqual({ fn: "TsLean.Array.flat", monadic: false, args: [R] })
    expect(emit(call("Array.concat", { receiver: R, args: ["(ys)"] }))).toEqual({ fn: "TsLean.Array.concat", monadic: false, args: [R, "(ys)"] })
  })

  it("at (T-BLT-14) is fallible with the receiver first: the array form reaches atIndex, the string form atIdx, nothing else does", () => {
    expect(emit(call("Array.at", { receiver: R, args: ["(i)"], receiverType: arrayOf(NUM) }))).toEqual({ fn: "TsLean.Array.atIndex", monadic: true, args: [R, "(i)"] })
    expect(emit(call("String.at", { receiver: R, args: ["(i)"], receiverType: STR }))).toEqual({ fn: "TsLean.JsString.atIdx", monadic: true, args: [R, "(i)"] })
    const users = FORM_IDS.filter((form) => FACADE[form].names.some((n) => n === "TsLean.Array.atIndex" || n === "TsLean.JsString.atIdx"))
    expect(users).toEqual(["Array.at", "String.at"])
    const readers = FORM_IDS.filter((form) => FACADE[form].names.some((n) => n === "TsLean.Array.getIndex" || n === "TsLean.JsString.get"))
    expect(readers).toEqual([])
  })

  it("slice makes both bounds explicit: an absent start is 0 and an absent end is the receiver's length", () => {
    expect(emit(call("Array.slice", { receiver: R, args: [] }))).toEqual({ fn: "TsLean.Array.slice", monadic: true, args: [R, "(TsLean.JsNum.int 0)", "(TsLean.Array.length (r))"] })
    expect(emit(call("Array.slice", { receiver: R, args: ["(b)"] }))).toEqual({ fn: "TsLean.Array.slice", monadic: true, args: [R, "(b)", "(TsLean.Array.length (r))"] })
    expect(emit(call("Array.slice", { receiver: R, args: ["(b)", "(e)"] }))).toEqual({ fn: "TsLean.Array.slice", monadic: true, args: [R, "(b)", "(e)"] })
  })

  it("String.includes (T-P0-78) is fallible with the receiver and needle first; the position is an option, `none` when absent", () => {
    expect(emit(call("String.includes", { receiver: R, args: ["(t)"], receiverType: STR }))).toEqual({ fn: "TsLean.JsString.includes", monadic: true, args: [R, "(t)", "none"] })
    expect(emit(call("String.includes", { receiver: R, args: ["(t)", "(p)"], receiverType: STR }))).toEqual({ fn: "TsLean.JsString.includes", monadic: true, args: [R, "(t)", "(some (p))"] })
    expect(FORM_IDS.filter((form) => FACADE[form].names.includes("TsLean.JsString.includes"))).toEqual(["String.includes"])
  })

  it("String.trim, trimStart, trimEnd (T-P6-99) are pure functions of the receiver, each its own Lean name", () => {
    for (const member of ["trim", "trimStart", "trimEnd"] as const) {
      expect(emit(call(`String.${member}`, { receiver: R, args: [], receiverType: STR })), member).toEqual({ fn: `TsLean.JsString.${member}`, monadic: false, args: [R] })
      expect(FORM_IDS.filter((form) => FACADE[form].names.includes(`TsLean.JsString.${member}`)), member).toEqual([`String.${member}`])
    }
  })

  it("includes and indexOf lead with their equality function", () => {
    expect(emit(call("Array.includes:num", { receiver: R, args: ["(x)"] }))).toEqual({ fn: "TsLean.Array.includesM", monadic: true, args: ["TsLean.Array.sameValueZeroNumM", R, "(x)"] })
    expect(emit(call("Array.indexOf:num", { receiver: R, args: ["(x)"] }))).toEqual({ fn: "TsLean.Array.indexOfM", monadic: true, args: ["TsLean.Array.strictNumM", R, "(x)"] })
  })

  it("sort(cmp) puts the comparator first and the receiver last", () => {
    expect(emit(call("Array.sort:cmp", { receiver: R, args: ["(cmp)"], argTypes: [FN2] }))).toEqual({ fn: "TsLean.Array.sort", monadic: true, args: ["(cmp)", R] })
  })

  it("sort() chooses the facade by element kind: strings pure, numbers fallible, anything else refused", () => {
    expect(emit(call("Array.sort:default", { receiver: R, receiverType: arrayOf(STR) }))).toEqual({ fn: "TsLean.Array.sortDefaultStr", monadic: false, args: [R] })
    expect(emit(call("Array.sort:default", { receiver: R, receiverType: arrayOf(NUM) }))).toEqual({ fn: "TsLean.Array.sortDefault", monadic: true, args: [R] })
    const refused = FACADE["Array.sort:default"].emit(call("Array.sort:default", { receiver: R, receiverType: arrayOf(BOOL) }))
    expect(refused).toBeInstanceOf(TranslatorRefusal)
    expect((refused as TranslatorRefusal).code).toBe("TSL-E500")
  })

  it("split passes its separator and limit as options", () => {
    expect(emit(call("String.split", { receiver: R, args: [] }))).toEqual({ fn: "TsLean.JsString.split", monadic: true, args: [R, "none", "none"] })
    expect(emit(call("String.split", { receiver: R, args: ["(sep)"] }))).toEqual({ fn: "TsLean.JsString.split", monadic: true, args: [R, "(some (sep))", "none"] })
    expect(emit(call("String.split", { receiver: R, args: ["(sep)", "(n)"] }))).toEqual({ fn: "TsLean.JsString.split", monadic: true, args: [R, "(some (sep))", "(some (n))"] })
  })

  it("Math.max and Math.min take the argument list; the other members take their arguments", () => {
    expect(emit(call("Math.max", { args: ["(x)", "(y + 1)"], bareArgs: ["x", "y + 1"] }))).toEqual({ fn: "TsLean.Math.max", monadic: true, args: ["[x, y + 1]"] })
    expect(emit(call("Math.min", { args: [], bareArgs: [] }))).toEqual({ fn: "TsLean.Math.min", monadic: true, args: ["[]"] })
    for (const member of ["floor", "ceil", "trunc", "round", "abs", "sign"] as const) {
      expect(emit(call(`Math.${member}`, { args: ["(x)"] })), member).toEqual({ fn: `TsLean.Math.${member}`, monadic: true, args: ["(x)"] })
    }
    expect(emit(call("Math.pow", { args: ["(x)", "(y)"] }))).toEqual({ fn: "TsLean.Math.pow", monadic: true, args: ["(x)", "(y)"] })
  })

  it("Map.get wraps the argument in the map's key; a number-keyed map uses the fallible getM (T-P2-138)", () => {
    const mapOf = (key: TsirType): TsirType => ({ k: "map", key, value: NUM }) as TsirType
    expect(emit(call("Map.get", { receiver: R, args: ["(x)"], receiverType: mapOf(STR) }))).toEqual({ fn: "TsLean.JsMap.get", monadic: false, args: [R, "(TsLean.JsKey.str (x))"] })
    expect(emit(call("Map.get", { receiver: R, args: ["(x)"], receiverType: mapOf(BOOL) }))).toEqual({ fn: "TsLean.JsMap.get", monadic: false, args: [R, "(TsLean.JsKey.bool (x))"] })
    expect(emit(call("Map.get", { receiver: R, args: ["(x)"], receiverType: mapOf(NUM) }))).toEqual({ fn: "TsLean.JsMap.getM", monadic: true, args: [R, "(TsLean.JsKey.num (x))"] })
    expect(emit(call("Map.get", { receiver: R, args: ["(x)"], receiverType: null })).fn).toBe("TsLean.JsMap.get")
  })

  it("Set.has wraps the argument in the element's key; a number set uses the fallible hasM", () => {
    expect(emit(call("Set.has", { receiver: R, args: ["(x)"], receiverType: setOf(STR) }))).toEqual({ fn: "TsLean.JsSet.has", monadic: false, args: [R, "(TsLean.JsKey.str (x))"] })
    expect(emit(call("Set.has", { receiver: R, args: ["(x)"], receiverType: setOf(BOOL) }))).toEqual({ fn: "TsLean.JsSet.has", monadic: false, args: [R, "(TsLean.JsKey.bool (x))"] })
    expect(emit(call("Set.has", { receiver: R, args: ["(x)"], receiverType: setOf(NUM) }))).toEqual({ fn: "TsLean.JsSet.hasM", monadic: true, args: [R, "(TsLean.JsKey.num (x))"] })
  })

  it("new Map() is the pure empty map; new Set() keeps ofValues [] (ofValuesM over numbers)", () => {
    expect(emit(call("Map.new", { args: [] }))).toEqual({ fn: "TsLean.JsMap.empty", monadic: false, args: [] })
    expect(emit(call("Set.new", { args: [], resultType: setOf(STR) }))).toEqual({ fn: "TsLean.JsSet.ofValues", monadic: false, args: ["[]"] })
    expect(emit(call("Set.new", { args: [], resultType: setOf(NUM) }))).toEqual({ fn: "TsLean.JsSet.ofValuesM", monadic: true, args: ["[]"] })
  })

  it("new Map(m) and new Set(s) are the identity copies, pure", () => {
    expect(emit(call("Map.new:copy", { args: ["(m)"], resultType: mapOf(STR, NUM) }))).toEqual({ fn: "TsLean.JsMap.copy", monadic: false, args: ["(m)"] })
    expect(emit(call("Set.new:copy", { args: ["(s)"], resultType: setOf(STR) }))).toEqual({ fn: "TsLean.JsSet.copy", monadic: false, args: ["(s)"] })
    expect(emit(call("Set.new:copy", { args: ["(s)"], resultType: setOf(NUM) }))).toEqual({ fn: "TsLean.JsSet.copy", monadic: false, args: ["(s)"] })
  })

  it("new Map(entries) maps the key over the pairs by the result's key kind; number keys use the fallible ofEntriesM, and in the text of a constant strings use ofTexts, numbers ofNumbersM", () => {
    const pairs = (key: string): string => `(_root_.List.map (_root_.Prod.map ${key} _root_.id) (xs))`
    expect(emit(call("Map.new:entries", { args: ["(xs)"], resultType: mapOf(STR, NUM) }))).toEqual({ fn: "TsLean.JsMap.ofEntries", monadic: false, args: [pairs("TsLean.JsKey.str")] })
    expect(emit(call("Map.new:entries", { args: ["(xs)"], resultType: mapOf(STR, NUM), inConstant: true }))).toEqual({ fn: "TsLean.JsMap.ofTexts", monadic: false, args: ["(xs)"] })
    expect(emit(call("Map.new:entries", { args: ["(xs)"], resultType: mapOf(NUM, NUM), inConstant: true }))).toEqual({ fn: "TsLean.JsMap.ofNumbersM", monadic: true, args: ["(xs)"] })
    expect(emit(call("Map.new:entries", { args: ["(xs)"], resultType: mapOf(BOOL, NUM), inConstant: true }))).toEqual(emit(call("Map.new:entries", { args: ["(xs)"], resultType: mapOf(BOOL, NUM) })))
    expect(emit(call("Map.new:entries", { args: ["(xs)"], resultType: mapOf(BOOL, STR) }))).toEqual({ fn: "TsLean.JsMap.ofEntries", monadic: false, args: [pairs("TsLean.JsKey.bool")] })
    expect(emit(call("Map.new:entries", { args: ["(xs)"], resultType: mapOf(NUM, STR) }))).toEqual({ fn: "TsLean.JsMap.ofEntriesM", monadic: true, args: [pairs("TsLean.JsKey.num")] })
  })

  it("Object.fromEntries takes the pairs as they are, and in the text of a constant fromTexts does", () => {
    expect(emit(call("Object.fromEntries:record", { args: ["(xs)"] }))).toEqual({ fn: "TsLean.JsMap.fromEntries", monadic: false, args: ["(xs)"] })
    expect(emit(call("Object.fromEntries:record", { args: ["(xs)"], inConstant: true }))).toEqual({ fn: "TsLean.JsMap.fromTexts", monadic: false, args: ["(xs)"] })
  })

  it("new Set(xs) maps the key over the list, by the result's element kind", () => {
    expect(emit(call("Set.new:array", { args: ["(xs)"], resultType: setOf(STR) }))).toEqual({ fn: "TsLean.JsSet.ofValues", monadic: false, args: ["(_root_.List.map TsLean.JsKey.str (xs))"] })
    expect(emit(call("Set.new:array", { args: ["(xs)"], resultType: setOf(STR), inConstant: true }))).toEqual({ fn: "TsLean.JsSet.ofTexts", monadic: false, args: ["(xs)"] })
    expect(emit(call("Set.new:array", { args: ["(xs)"], resultType: setOf(NUM), inConstant: true }))).toEqual({ fn: "TsLean.JsSet.ofNumbersM", monadic: true, args: ["(xs)"] })
    expect(emit(call("Set.new:array", { args: ["(xs)"], resultType: setOf(BOOL), inConstant: true }))).toEqual(emit(call("Set.new:array", { args: ["(xs)"], resultType: setOf(BOOL) })))
    expect(emit(call("Set.new", { args: [], resultType: setOf(STR), inConstant: true }))).toEqual({ fn: "TsLean.JsSet.ofValues", monadic: false, args: ["[]"] })
    expect(emit(call("Set.new:array", { args: ["(xs)"], resultType: setOf(BOOL) }))).toEqual({ fn: "TsLean.JsSet.ofValues", monadic: false, args: ["(_root_.List.map TsLean.JsKey.bool (xs))"] })
    expect(emit(call("Set.new:array", { args: ["(xs)"], resultType: setOf(NUM) }))).toEqual({ fn: "TsLean.JsSet.ofValuesM", monadic: true, args: ["(_root_.List.map TsLean.JsKey.num (xs))"] })
  })

  it("Array.isArray (a type test) is the one form with no emission: it refuses with TSL-E500", () => {
    const out = FACADE["Array.isArray"].emit(call("Array.isArray", { args: ["(x)"] }))
    expect(out).toBeInstanceOf(TranslatorRefusal)
    expect((out as TranslatorRefusal).code).toBe("TSL-E500")
    expect(FACADE["Array.isArray"].names).toEqual([])
    // Every other form emits: no row is a placeholder (T-BLT-08 replaced the three "not modelled yet" rows).
    for (const form of FORM_IDS.filter((f) => f !== "Array.isArray")) expect(FACADE[form].names.length, form).toBeGreaterThan(0)
  })
})

describe("emitExpr reads the recorded form", () => {
  const SPAN = { file: "probe.ts", start: 0, end: 0, line: 1, column: 1 }
  const xs = { k: "var", ref: "l:xs", type: arrayOf(NUM), span: SPAN } as unknown as TsirExpr
  const f = { k: "var", ref: "l:f", type: FN, span: SPAN } as unknown as TsirExpr
  const libCall = (model: string, form: FormId | null, extra: Partial<Record<string, unknown>> = {}): TsirExpr =>
    ({ k: "libCall", model, form, receiver: xs, args: [f], type: arrayOf(BOOL), span: SPAN, ...extra }) as unknown as TsirExpr
  const params = { xs: arrayOf(NUM), f: FN }

  it("emits the recorded form's row, not the one the call's types would derive", () => {
    // The callback has one parameter, so a derivation would pick `Array.map`; the recorded `Array.map:idx` wins.
    const recorded = translateOne({ expr: libCall("lib:es/Array#prototype.map", "Array.map:idx") }, { params })
    expect(recorded.bodyLines.join("\n")).toContain("TsLean.Array.mapIdxM")
    const derived = translateOne({ expr: libCall("lib:es/Array#prototype.map", "Array.map") }, { params })
    expect(derived.bodyLines.join("\n")).toContain("TsLean.Array.mapM ")
    expect(derived.bodyLines.join("\n")).not.toContain("mapIdxM")
  })

  it("a call with no form (a `pkg:` adapter model) is refused TSL-E500", () => {
    const refused = translateOne({ expr: libCall("pkg:effect#map", null) }, { params })
    expect(refused.outcome.status).toBe("refused")
    expect(refused.declarationText).toContain("TSL-E500")
    expect(refused.declarationText).toContain("has no facade row")
  })

  it("a form with no emission (Array.isArray, a type test) is refused TSL-E500", () => {
    const refused = translateOne({ expr: libCall("lib:es/Array#isArray", "Array.isArray", { receiver: null, args: [xs], type: BOOL }) }, { params })
    expect(refused.outcome.status).toBe("refused")
    expect(refused.declarationText).toContain("TSL-E500")
    expect(refused.declarationText).toContain("type test")
  })

  it("the constructor copies emit their rows through emitExpr: pure terms, the entries by the key kind", () => {
    const m = { k: "var", ref: "l:m", type: mapOf(STR, NUM), span: SPAN } as unknown as TsirExpr
    const s = { k: "var", ref: "l:s", type: setOf(NUM), span: SPAN } as unknown as TsirExpr
    const entries = { k: "var", ref: "l:es", type: arrayOf({ k: "tuple", elems: [NUM, STR], readonly: false } as unknown as TsirType), span: SPAN } as unknown as TsirExpr
    const copyMap = translateOne({ expr: libCall("lib:es/Map#constructor", "Map.new:copy", { receiver: null, args: [m], type: mapOf(STR, NUM) }) }, { params: { m: mapOf(STR, NUM) } })
    expect(copyMap.bodyLines).toEqual(["return (TsLean.JsMap.copy m)"])
    const copySet = translateOne({ expr: libCall("lib:es/Set#constructor", "Set.new:copy", { receiver: null, args: [s], type: setOf(NUM) }) }, { params: { s: setOf(NUM) } })
    expect(copySet.bodyLines).toEqual(["return (TsLean.JsSet.copy s)"])
    const numeric = translateOne({ expr: libCall("lib:es/Map#constructor", "Map.new:entries", { receiver: null, args: [entries], type: mapOf(NUM, STR) }) }, { params: { es: entries.type } })
    expect(numeric.bodyLines[0]).toMatch(/^let ofEntriesM(_\d+)? ← TsLean\.JsMap\.ofEntriesM \(_root_\.List\.map \(_root_\.Prod\.map TsLean\.JsKey\.num _root_\.id\) es\)$/)
  })

  it("binds a fallible row and keeps a pure row a term", () => {
    const nested = arrayOf(arrayOf(NUM))
    expect(translateOne({ expr: libCall("lib:es/Array#prototype.flat", "Array.flat", { receiver: { ...xs, type: nested }, args: [], type: arrayOf(NUM) }) }, { params: { xs: nested } }).bodyLines).toEqual(["return (TsLean.Array.flat xs)"])
    const bound = translateOne({ expr: libCall("lib:es/Array#prototype.map", "Array.map") }, { params })
    expect(bound.bodyLines[0]).toMatch(/^let mapM(_\d+)? ← TsLean\.Array\.mapM /)
  })
})

describe("a form the lists-only rows cannot take is refused before emission (T-CHK-06 audit)", () => {
  const SPAN = { file: "probe.ts", start: 0, end: 0, line: 1, column: 1 }
  const TUPLE = { k: "tuple", elems: [NUM, NUM], readonly: false } as unknown as TsirType
  const v = (name: string, type: TsirType): TsirExpr => ({ k: "var", ref: `l:${name}`, type, span: SPAN }) as unknown as TsirExpr
  const libCall = (model: string, form: FormId, receiver: TsirExpr, args: TsirExpr[], type: TsirType): TsirExpr => ({ k: "libCall", model, form, receiver, args, type, span: SPAN }) as unknown as TsirExpr

  it("concat with a tuple argument has no emission (JavaScript spreads a tuple's members; the row appends a list)", () => {
    const xs = arrayOf(NUM)
    const out = translateOne({ expr: libCall("lib:es/Array#prototype.concat", "Array.concat", v("xs", xs), [v("t", TUPLE)], xs) }, { params: { xs, t: TUPLE } })
    expect(out.outcome.status).toBe("refused")
    expect(out.declarationText).toContain("TSL-E500")
    expect(out.declarationText).toContain("with a tuple argument has no emission")
  })

  it("a tuple argument of any other row is emitted: JSON.stringify encodes the product (T-TRK-54)", () => {
    const expr = { k: "libCall", model: "lib:es/JSON#stringify", form: "JSON.stringify", receiver: null, args: [v("t", TUPLE)], type: STR, span: SPAN } as unknown as TsirExpr
    const out = translateOne({ expr }, { params: { t: TUPLE } })
    expect(out.outcome.status).toBe("emitted")
    expect(out.declarationText).toContain("TsLean.Json.stringify")
  })

  it("flat over tuple elements has no emission (the row takes a list of lists)", () => {
    const xs = arrayOf(TUPLE)
    const out = translateOne({ expr: libCall("lib:es/Array#prototype.flat", "Array.flat", v("xs", xs), [], arrayOf(NUM)) }, { params: { xs } })
    expect(out.outcome.status).toBe("refused")
    expect(out.declarationText).toContain("over tuple elements has no emission")
  })

  it("a call on a tuple receiver has no emission", () => {
    const out = translateOne({ expr: libCall("lib:es/Array#prototype.flat", "Array.flat", v("t", TUPLE), [], arrayOf(NUM)) }, { params: { t: TUPLE } })
    expect(out.outcome.status).toBe("refused")
    expect(out.declarationText).toContain("on a tuple receiver has no emission")
  })

  it("`.at()` on a tuple receiver has no emission either (a hand-built libCall; the front never records one, the form accepts arrays only)", () => {
    const out = translateOne({ expr: libCall("lib:es/Array#prototype.at", "Array.at", v("t", TUPLE), [v("i", NUM)], { k: "option", some: NUM, none: "undef" } as unknown as TsirType) }, { params: { t: TUPLE, i: NUM } })
    expect(out.outcome.status).toBe("refused")
    expect(out.declarationText).toContain("on a tuple receiver has no emission")
  })
})

describe("isMonadic reads the form's row", () => {
  const SPAN = { file: "probe.ts", start: 0, end: 0, line: 1, column: 1 }
  const v = (type: TsirType): TsirExpr => ({ k: "var", ref: "l:x", type, span: SPAN }) as unknown as TsirExpr
  const call = (form: FormId | null, model: string, receiver: TsirType | null, args: TsirType[], type: TsirType): TsirExpr =>
    ({ k: "libCall", model, form, receiver: receiver === null ? null : v(receiver), args: args.map(v), type, span: SPAN }) as unknown as TsirExpr

  it("pure rows are terms; fallible rows, a number-keyed set and a call with no form bind", () => {
    expect(isMonadic(call("Array.flat", "lib:es/Array#prototype.flat", arrayOf(arrayOf(NUM)), [], arrayOf(NUM)))).toBe(false)
    expect(isMonadic(call("Array.concat", "lib:es/Array#prototype.concat", arrayOf(NUM), [arrayOf(NUM)], arrayOf(NUM)))).toBe(false)
    expect(isMonadic(call("Map.new", "lib:es/Map#constructor", null, [], { k: "map", key: STR, value: NUM } as unknown as TsirType))).toBe(false)
    expect(isMonadic(call("Set.has", "lib:es/Set#prototype.has", setOf(STR), [STR], BOOL))).toBe(false)
    expect(isMonadic(call("Set.has", "lib:es/Set#prototype.has", setOf(NUM), [NUM], BOOL))).toBe(true)
    expect(isMonadic(call("Array.sort:default", "lib:es/Array#prototype.sort", arrayOf(STR), [], arrayOf(STR)))).toBe(false)
    expect(isMonadic(call("Array.sort:default", "lib:es/Array#prototype.sort", arrayOf(NUM), [], arrayOf(NUM)))).toBe(true)
    expect(isMonadic(call("Math.floor", "lib:es/Math#floor", null, [NUM], NUM))).toBe(true)
    // `atIndex` / `atIdx` are `JsResult`: a fractional index fails the model.
    expect(isMonadic(call("Array.at", "lib:es/Array#prototype.at", arrayOf(NUM), [NUM], { k: "option", some: NUM, none: "undef" } as unknown as TsirType))).toBe(true)
    expect(isMonadic(call("String.at", "lib:es/String#prototype.at", STR, [NUM], { k: "option", some: STR, none: "undef" } as unknown as TsirType))).toBe(true)
    expect(isMonadic(call(null, "pkg:effect#map", arrayOf(NUM), [], NUM))).toBe(true)
  })
})

describe("the facade's names exist in TsLean (real Lean)", () => {
  it("every facadeNames() entry type-checks", { timeout: 400000 }, async () => {
    const checks = facadeNames().map((name) => `#check @${name}`).join("\n")
    const result = await lean(`import TsLean\n${checks}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a name the facade does not have is rejected by the same probe", { timeout: 400000 }, async () => {
    const result = await lean("import TsLean\n#check @TsLean.es_Array_prototype.concat\n")
    expectRejected(result, "Unknown identifier `TsLean.es_Array_prototype.concat`")
  })
})

/** `String.split` on a string-literal-typed receiver (`s: "a,b,c"`, a `const` of literal type) is the same form as on a
 * `string`: the emitted Lean evaluates to what Node computes (the fixture is shared with the front's lowering test). */
describe("split on a string-literal receiver agrees with Node (real Lean)", () => {
  const REL = "packages/translate/test/fixtures/string-literal-receiver/input.ts"
  const lit = (text: string): string => `s ${JSON.stringify(text)}`
  const list = (xs: readonly string[]): string => `[${xs.map(lit).join(", ")}]`

  it("emits the String.split row and type-checks and evaluates to the Node results", { timeout: 400000 }, async () => {
    // The fixture holds `literalNoSep`, `s.split()` with no separator: valid JavaScript (the whole string, in a one-element
    // array) that the TypeScript declaration rejects (TS2554 "Expected 1-2 arguments"), so no type-valid project holds it
    // and this is the one fixture extracted by the untyped door (T-PIPE-07, owner decision (2) of
    // `scripts/check-extract-callers.mjs`). The next test pins that the type-valid door refuses exactly that.
    const { program } = await recorded("packages/translate/test/fixtures/string-literal-receiver/tsconfig.json", { illTyped: true })
    const mod = program.modules.find((m) => m.path === REL) as TsirModule
    const body = moduleText(mod).join("\n")
    expect(body).toContain("TsLean.JsString.split s (some sep) none")
    expect(body).toContain('TsLean.JsString.split s (some (TsLean.JsString.ofUtf16 "-")) none')
    expect(body).toMatch(/TsLean\.JsString\.split s \(some \(TsLean\.JsString\.ofUtf16 ","\)\) \(some \(TsLean\.JsNum\.int 2\)\)/)
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: string[]) => string[]>
    const guards = [
      `#guard (literalParam (ε := Empty) (${lit("a,b,c")}) (${lit(",")})).run = some (.ok ${list(node["literalParam"]!("a,b,c", ","))})`,
      `#guard (literalParam (ε := Empty) (${lit("a,b,c")}) (${lit("")})).run = some (.ok ${list(node["literalParam"]!("a,b,c", ""))})`,
      `#guard (literalConst (ε := Empty)).run = some (.ok ${list(node["literalConst"]!())})`,
      `#guard (literalLimit (ε := Empty) (${lit("a,b,c")})).run = some (.ok ${list(node["literalLimit"]!("a,b,c"))})`,
      `#guard (literalNoSep (ε := Empty) (${lit("abc")})).run = some (.ok ${list(node["literalNoSep"]!("abc"))})`,
      `#guard (plainParam (ε := Empty) (${lit("p,q")})).run = some (.ok ${list(node["plainParam"]!("p,q"))})`,
    ]
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\ndef s (x : String) : JsString := JsString.ofUtf16 x\n${guards.join("\n")}\n`
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("the fixture is extracted by the untyped door because TypeScript rejects `s.split()` (TS2554), and for no other reason", async () => {
    const error = await recorded("packages/translate/test/fixtures/string-literal-receiver/tsconfig.json").then(
      () => undefined,
      (e: unknown) => e,
    )
    expect(error).toBeInstanceOf(ProjectErrors)
    expect((error as ProjectErrors).errors.map((e) => [e.code, e.span.file, e.span.line, e.message.match(/TS\d+/)?.[0]])).toEqual([
      ["TSL-E001", "packages/translate/test/fixtures/string-literal-receiver/input.ts", 10, "TS2554"],
    ])
  })
})

describe("a function that declares fewer parameters than the row passes (T-P6-261)", () => {
  const NUM: TsirType = { k: "num" }
  const fn = (count: number): TsirType => ({ k: "fn", params: Array.from({ length: count }, () => NUM), result: NUM, throws: null })
  const ALIAS = { k: "ref", decl: "t:a.ts#Give" } as TsirType
  const argsOf = (form: FormId, args: readonly string[], argTypes: readonly TsirType[]): readonly string[] => {
    const out = FACADE[form].emit({ form, receiver: "xs", args, bareArgs: args, receiverType: { k: "array", elem: NUM, readonly: true }, argTypes, resultType: NUM, types: { resolve: (type) => (type === ALIAS ? fn(0) : type) }, lean: { type: () => "", field: () => "", fresh: (base) => base } })
    if (!("args" in out)) throw new Error("refused")
    return out.args
  }

  it("the arguments past its own are dropped, also where its type is a name", () => {
    expect(argsOf("Array.map", ["f"], [fn(0)])).toEqual(["(fun _ => f ())", "xs"])
    expect(argsOf("Array.map", ["f"], [ALIAS])).toEqual(["(fun _ => f ())", "xs"])
    expect(argsOf("Array.sort:cmp", ["f"], [fn(1)])).toEqual(["(fun p _ => f p)", "xs"])
  })

  it("one that takes them all is passed as it is, and so is a start that is a function", () => {
    expect(argsOf("Array.map", ["f"], [fn(1)])).toEqual(["f", "xs"])
    expect(argsOf("Array.reduce:idx", ["f", "z"], [fn(3), NUM])).toEqual(["f", "z", "xs"])
    expect(argsOf("Array.reduce", ["f", "g"], [fn(0), fn(0)])).toEqual(["(fun _ _ => f ())", "g", "xs"])
  })
})
