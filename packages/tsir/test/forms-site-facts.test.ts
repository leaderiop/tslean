import { describe, expect, it } from "vitest"
import { FORM_IDS, builtinRef, builtinRow, formById, type FormId } from "../src/builtins/index.ts"

/* T-TRK-51 (C03.1, D-03): what the front end's `lowerCall` does with a form besides building its `libCall` is a fact of the
 * form row: the flow site of its operand, the type test it is lowered to, and whether its member may stay an external. */

const SITES = [
  ["Object.hasOwn:unknown", "unknown-own-keys"],
  ["Object.keys:unknown", "unknown-own-keys"],
  ["Object.values:unknown", "unknown-own-keys"],
  ["Object.entries:record", "record-object"],
  ["Object.fromEntries:record", "record-object"],
  ["String.replace:regexp", "regexp-protocol"],
  ["String.split:regexp", "regexp-protocol"],
  ["String.match:regexp", "regexp-protocol"],
  ["String.search:regexp", "regexp-protocol"],
  ["String.replaceAll:regexp", "regexp-protocol"],
] as const satisfies readonly (readonly [FormId, string])[]

const having = (fact: "site" | "typeTest" | "neverExternal"): readonly FormId[] => FORM_IDS.filter((id) => formById(id)[fact] !== undefined)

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
