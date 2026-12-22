import { beforeEach, describe, expect, it } from "vitest"
import { builtinRef, builtinRow, formById, selectForm } from "@ts-lean/tsir/builtins"
import type { TsirType } from "@ts-lean/tsir"
import { REALM_EIGHT } from "../src/ownership/realm.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-55 (D-17, ECMA-262 §21.4.1.32, §21.4.3.2): `new Date(s)` and `Date.parse(s)` of a string are the forms
 * `Date.new:parse` / `Date.parse` over the Date Time String Format of `lean/TsLean/Lib/DateParse.lean`. A date-time string
 * without an offset is local time, so each call carries a located `a:realm.8.<name>.<n>` (spec 007 §10), like a local
 * getter. Only a string argument selects a form: `Date.parse` of anything else and `new Date(v)` of a `string | number`
 * stay refused `TSL-E214`, never an opaque external. */
const TSCONFIG = "packages/front/test/fixtures/date-string-parse/tsconfig.json"
const FILE = "packages/front/test/fixtures/date-string-parse/input.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

describe("the Date Time String Format parse (T-P6-55)", () => {
  let extraction!: Extraction
  let module!: Extraction["program"]["modules"][number]
  beforeEach(async () => {
    extraction = await extractCached(TSCONFIG, repositoryRoot())
    module = extraction.program.modules.find((m) => m.path === FILE)!
  })
  const outcome = (name: string) => extraction.outcomes.find((o) => o.decl === `v:${FILE}#${name}`)
  const fn = (name: string) => module.functions.find((f) => f.name === name)
  const diagnostic = (name: string) => {
    const span = outcome(name)?.span
    return extraction.program.diagnostics.find((d) => d.span.file === FILE && span !== undefined && d.span.start >= span.start && d.span.end <= span.end)
  }
  const forms = (name: string): string[] => {
    const found: string[] = []
    const walk = (value: unknown): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return value.forEach(walk)
      const node = value as Record<string, unknown>
      if (node["k"] === "libCall") found.push(`${String(node["model"]).replace("lib:es/Date#prototype.", "")} ${String(node["form"])}`)
      for (const key of Object.keys(node)) walk(node[key])
    }
    walk(fn(name)?.body)
    return found.sort()
  }
  const eights = (name: string) => module.assumptions.filter((a) => a.id.startsWith(`${REALM_EIGHT}.${name}.`))

  it("`new Date(s)` of a string is the form Date.new:parse; `Date.parse(s)` the form Date.parse", () => {
    for (const name of ["parsed", "parsedTime", "literal", "staticParse", "twoParses", "fromIso"]) expect(outcome(name), name).toMatchObject({ status: "extracted" })
    expect(forms("parsed")).toEqual(["lib:es/Date#constructor Date.new:parse"])
    expect(forms("parsedTime")).toEqual(["getTime Date.timeValue", "lib:es/Date#constructor Date.new:parse"])
    expect(forms("literal")).toEqual(["getTime Date.timeValue", "lib:es/Date#constructor Date.new:parse"])
    expect(forms("staticParse")).toEqual(["lib:es/DateConstructor#parse Date.parse"])
    expect(forms("twoParses")).toEqual(["getTime Date.timeValue", "lib:es/Date#constructor Date.new:parse", "lib:es/DateConstructor#parse Date.parse"])
  })

  it("tempo's fromISO shape: the rebuilt string parsed, then `setTime` on the owned local", () => {
    expect(forms("fromIso")).toEqual(["getTime Date.timeValue", "lib:es/Date#constructor Date.new:parse", "setTime Date.setUTC"])
  })

  it("every parse carries a located a:realm.8 reliance, with a note naming the call", () => {
    expect(eights("parsed").map((a) => a.id)).toEqual([`${REALM_EIGHT}.parsed.1`])
    expect(eights("parsed")[0]?.note).toContain("`new Date(s)` reads local time for a date-time string without an offset")
    expect(eights("staticParse")[0]?.note).toContain("`Date.parse(s)` reads local time for a date-time string without an offset")
    expect(eights("twoParses").map((a) => a.id)).toEqual([`${REALM_EIGHT}.twoParses.1`, `${REALM_EIGHT}.twoParses.2`])
    expect(eights("literal").length).toBe(1)
    expect(eights("fromIso").length).toBe(1)
    const reliances = extraction.realmReliances.filter((r) => r.decl === `v:${FILE}#parsed`)
    expect(reliances.map((r) => r.assumption)).toEqual([REALM_EIGHT])
  })

  it("`Date.parse` / `new Date` of an argument no form takes (a string literal union) is refused TSL-E214, never an external", () => {
    expect(outcome("parseChoice")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(diagnostic("parseChoice")?.message).toContain("`Date.parse(v)`: a `Date.parse` argument that is not a string")
    expect(outcome("newChoice")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(diagnostic("newChoice")?.message).toContain("`new Date(v)`")
  })

  it("`new Date(v)` of a `string | number` selects no form: refused TSL-E214", () => {
    expect(outcome("either")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(diagnostic("either")?.message).toContain("`new Date(v)`")
  })

  it("the forms' own judgement: one string argument; the constructor's result is the modelled Date", () => {
    const str: TsirType = { k: "str" }
    const num: TsirType = { k: "num" }
    const identity = { resolve: (t: TsirType) => t }
    const parseRow = builtinRow(builtinRef("lib:es/Date#parse")!)
    expect(parseRow.forms.map((f) => f.id)).toEqual(["Date.parse"])
    expect(formById("Date.parse").args).toEqual({ min: 1, max: 1 })
    expect(selectForm(parseRow, { receiver: null, args: [str], result: num }, identity).k).toBe("form")
    expect(selectForm(parseRow, { receiver: null, args: [{ k: "lit", value: "2020" }], result: num }, identity).k).toBe("form")
    expect(selectForm(parseRow, { receiver: null, args: [num], result: num }, identity).k).not.toBe("form")
    expect(selectForm(parseRow, { receiver: str, args: [str], result: num }, identity).k).not.toBe("form")
    expect(selectForm(parseRow, { receiver: null, args: [], result: num }, identity).k).not.toBe("form")
    const ctorRow = builtinRow(builtinRef("lib:es/Date#constructor")!)
    expect(ctorRow.forms.map((f) => f.id)).toEqual(["Date.new:now", "Date.new:time", "Date.new:copy", "Date.new:parse"])
    const date = module.functions.find((f) => f.name === "parsed")!.result
    const parse = formById("Date.new:parse")
    expect(parse.accepts({ receiver: null, args: [str], result: date }, identity)).toBeUndefined()
    expect(parse.accepts({ receiver: null, args: [num], result: date }, identity)).toContain("not a string")
    expect(parse.accepts({ receiver: null, args: [str], result: num }, identity)).toContain("not the modelled `Date`")
    expect(parse.accepts({ receiver: str, args: [str], result: date }, identity)).toContain("with `new`")
  })
})
