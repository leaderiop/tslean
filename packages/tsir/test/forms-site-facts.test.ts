import { describe, expect, it } from "vitest"
import { FORM_IDS, builtinRef, builtinRow, formById, formOfValue, type CallForm, type FormId } from "../src/builtins/index.ts"

/* T-TRK-51, T-TRK-52 (C03.1, D-03): what the front end's `lowerCall` does with a form besides building its `libCall` is a fact of the
 * form row: the flow site of its operand, the type test it is lowered to, and whether its member may stay an external. What the passes after it
 * (the unknown uses, exactness, the realm reliances, the clock) and the translator ask of a form is one too. */

const SITES = [
  ["Object.hasOwn:unknown", "unknown-own-keys"],
  ["Object.keys:unknown", "unknown-own-keys"],
  ["Object.values:unknown", "unknown-own-keys"],
  ["Object.entries:record", "record-object"],
  ["Object.keys:record", "record-object"],
  ["Object.values:record", "record-object"],
  ["Object.hasOwn:record", "record-object"],
  ["Object.fromEntries:record", "record-object"],
  ["String.replace:regexp", "regexp-protocol"],
  ["String.split:regexp", "regexp-protocol"],
  ["String.match:regexp", "regexp-protocol"],
  ["String.search:regexp", "regexp-protocol"],
  ["String.replaceAll:regexp", "regexp-protocol"],
] as const satisfies readonly (readonly [FormId, string])[]

const UNKNOWN_OPERANDS = {
  inspected: ["Array.every", "Array.includes:unknown", "Array.some", "Object.hasOwn:unknown", "Object.keys:unknown", "Object.values:unknown", "Reflect.has:unknown"],
  moved: ["Array.map", "Object.entries:record", "Object.fromEntries:record", "Object.hasOwn:record", "Object.keys:record", "Object.values:record"],
  kept: ["Array.filter"],
} as const satisfies Record<NonNullable<CallForm["unknownOperands"]>, readonly FormId[]>

const LOCAL_TIME = {
  always: ["Date.getLocal", "Date.setLocal"],
  "without-offset": ["Date.new:parse", "Date.parse"],
} as const satisfies Record<NonNullable<CallForm["readsLocalTime"]>, readonly FormId[]>

const having = (fact: "site" | "typeTest" | "neverExternal" | "reflectsCarrierKeys" | "seesHiddenKeys" | "makesPlainObject" | "readsClock"): readonly FormId[] => FORM_IDS.filter((id) => formById(id)[fact] !== undefined)

describe("the lowering facts of a form row (T-TRK-51)", () => {
  it.each(SITES)("%s lands its operand at the `%s` site", (id, site) => {
    expect(formById(id).site).toBe(site)
  })

  it("every other form keeps the call as its site", () => {
    expect([...having("site")].sort()).toEqual(SITES.map(([id]) => id).sort())
  })

  it("`Array.isArray`, and no other form, is a type test", () => {
    expect(formById("Array.isArray").typeTest).toBe("isArray")
    expect(having("typeTest")).toEqual(["Array.isArray"])
  })

  it.each([["Date.now", "lib:es/DateConstructor#now"], ["Date.parse", "lib:es/DateConstructor#parse"]])("`%s` is never an opaque external, read through its member row", (_, model) => {
    expect(builtinRow(builtinRef(model)!).forms.map((form) => formById(form.id as FormId).neverExternal)).toEqual([true])
  })

  it("no other form refuses the external: `Date.UTC` reads no host state", () => {
    expect([...having("neverExternal")].sort()).toEqual(["Date.now", "Date.parse"])
  })
})

describe("the facts the passes after lowering read (T-TRK-52)", () => {
  it.each(Object.entries(UNKNOWN_OPERANDS))("exactly these forms have their `unknown` operands %s", (use, ids) => {
    expect(FORM_IDS.filter((id) => formById(id).unknownOperands === use).sort()).toEqual([...ids])
  })

  it.each(Object.entries(LOCAL_TIME))("exactly these forms read local time %s", (reads, ids) => {
    expect(FORM_IDS.filter((id) => formById(id).readsLocalTime === reads).sort()).toEqual([...ids])
  })

  it("`Object.entries`, `keys` and `values` of a plain object, and no other form, reflect its carrier's keys; `hasOwn` sees one that the carrier does not hold", () => {
    expect([...having("reflectsCarrierKeys")].sort()).toEqual(["Object.entries:record", "Object.keys:record", "Object.values:record"])
    expect(having("seesHiddenKeys")).toEqual(["Object.hasOwn:record"])
    expect(having("makesPlainObject")).toEqual(["Object.fromEntries:record"])
  })

  it("`Date.now()` and `new Date()`, and no other form, read the clock", () => {
    expect([...having("readsClock")].sort()).toEqual(["Date.new:now", "Date.now"])
  })

  it("an untyped node's form is found by its id, and nothing else is a form", () => {
    for (const id of FORM_IDS) expect(formOfValue(id)).toBe(formById(id))
    for (const value of [null, undefined, "", "Date", "constructor", "toString", 1, ["Date.now"]]) expect(formOfValue(value)).toBeUndefined()
  })
})
