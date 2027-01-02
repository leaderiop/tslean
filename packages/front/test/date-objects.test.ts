import { beforeEach, describe, expect, it } from "vitest"
import { builtinRef, builtinRow, DATE_VALUE_TYPE, ERROR_VALUE_TYPE, formById, selectForm } from "@ts-lean/tsir/builtins"
import type { TsirType } from "@ts-lean/tsir"
import { REALM_ASSUMPTIONS } from "../src/ownership/realm.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-52 (H-17 / D-17, spec 007 §10 realm.7): a value typed `Date` (by origin, the ES-lib `Date`) is the modelled
 * time-value cell. `new Date(t)` of a number, `new Date(d)` of a `Date`, `getTime` / `valueOf`, the number-hint
 * coercions (`+d`, `-d`, `<`), the UTC getters and the `setTime` / `setUTC*` setters on a fresh receiver are call forms;
 * the default- and string-hint coercions, identity, the string conversions, the clock and string parsing
 * stay refused, and so does a setter on any receiver that is not a fresh `new Date(…)` (`TSL-E313`, spec 007 §4a) and a
 * flow into `Date` from a value that is not one. Every module states the realm assumptions, and every place that asks a
 * `Date` which the program did not make carries a located `a:realm.7.<name>.<n>` (T-P6-846). */
const TSCONFIG = "packages/front/test/fixtures/date-objects/tsconfig.json"
const FILE = "packages/front/test/fixtures/date-objects/input.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

describe("Date objects under realm.7 (T-P6-52)", () => {
  let extraction!: Extraction
  let module!: Extraction["program"]["modules"][number]
  beforeEach(async () => {
    extraction = await extractCached(TSCONFIG, repositoryRoot())
    module = extraction.program.modules.find((m) => m.path === FILE)!
  })
  const outcome = (name: string) => extraction.outcomes.find((o) => o.decl === `v:${FILE}#${name}`)
  const typeOutcome = (name: string) => extraction.outcomes.find((o) => o.decl.endsWith(`${FILE}#${name}`) && !o.decl.startsWith("v:"))
  const fn = (name: string) => module.functions.find((f) => f.name === name)
  const diagnostic = (name: string) => {
    const span = outcome(name)?.span
    return extraction.program.diagnostics.find((d) => d.span.file === FILE && span !== undefined && d.span.start >= span.start && d.span.end <= span.end)
  }
  const calls = (name: string): unknown[][] => {
    const found: unknown[][] = []
    const walk = (value: unknown): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return value.forEach(walk)
      const node = value as Record<string, unknown>
      if (node["k"] === "libCall") found.push(["libCall", node["model"], node["form"]])
      if (node["k"] === "extCall") found.push(["extCall", node["ext"]])
      for (const key of Object.keys(node)) walk(node[key])
    }
    walk(fn(name)?.body)
    return found
  }
  const relying = (name: string): string[] => module.assumptions.filter((a) => a.id.startsWith(`a:realm.7.${name}.`)).map((a) => a.id)

  it("a `Date` parameter is the modelled cell, by the lib interface's origin", () => {
    expect(fn("timeOf")?.params[0]?.type).toEqual(DATE_VALUE_TYPE)
    expect(fn("copyOf")?.result).toEqual(DATE_VALUE_TYPE)
    expect(fn("maybeTime")?.params[0]?.type).toEqual({ k: "option", some: DATE_VALUE_TYPE, none: "undef" })
  })

  it("a module's own type named `Date` is no `Date`: realm.7 speaks of the ES-lib interface by origin", () => {
    const shadowed = extraction.program.modules.find((m) => m.path === "packages/front/test/fixtures/date-objects/shadowed.ts")!
    const local = shadowed.functions.find((f) => f.name === "localDate")!
    expect(local.params[0]?.type).not.toEqual(DATE_VALUE_TYPE)
    expect(local.params[0]?.type).toMatchObject({ k: "ref" })
    expect(shadowed.assumptions.filter((a) => a.id.startsWith("a:realm.7."))).toEqual([])
  })

  it("a program that augments the global `Date` interface has no `Date` cell: the type is not the ES-lib one alone", async () => {
    const augmented = await extractCached("packages/front/test/fixtures/date-objects/augmented/tsconfig.json", repositoryRoot())
    const timeOf = augmented.outcomes.find((o) => o.decl === "v:packages/front/test/fixtures/date-objects/augmented/input.ts#timeOf")
    expect(timeOf?.status).toBe("refused")
    expect(JSON.stringify(augmented.program)).not.toContain('"es/Date"')
  })

  it("the admitted members and coercions are call forms, never externals", () => {
    const ctor = "lib:es/Date#constructor"
    const member = (m: string) => `lib:es/Date#prototype.${m}`
    const expected: Record<string, unknown[][]> = {
      fromTime: [["libCall", member("getTime"), "Date.timeValue"], ["libCall", ctor, "Date.new:time"]],
      copyOf: [["libCall", ctor, "Date.new:copy"]],
      timeOf: [["libCall", member("getTime"), "Date.timeValue"]],
      plus: [["libCall", member("valueOf"), "Date.timeValue"]],
      neg: [["libCall", member("valueOf"), "Date.timeValue"]],
      less: [["libCall", member("valueOf"), "Date.timeValue"], ["libCall", member("valueOf"), "Date.timeValue"]],
      utcHours: [["libCall", member("getUTCHours"), "Date.getUTC"]],
      freshSet: [["libCall", member("setUTCHours"), "Date.setUTC"], ["libCall", ctor, "Date.new:time"]],
      copySet: [["libCall", member("setUTCDate"), "Date.setUTC"], ["libCall", ctor, "Date.new:copy"]],
      maybeTime: [["libCall", member("valueOf"), "Date.timeValue"]],
      // T-P6-55: a string is the Date Time String Format parse (`packages/front/test/date-string-parse.test.ts`)
      parsed: [["libCall", ctor, "Date.new:parse"]],
    }
    for (const [name, list] of Object.entries(expected)) {
      expect(outcome(name), name).toMatchObject({ status: "extracted" })
      expect(calls(name), name).toEqual(list)
    }
    expect(outcome("diff")).toMatchObject({ status: "extracted" })
    expect(outcome("sameDay")).toMatchObject({ status: "extracted" })
  })

  it("default- and string-hint coercions, identity and the string conversions stay refused", () => {
    const refused: Record<string, readonly [string, string]> = {
      concat: ["TSL-E219", "implicit ToString"],
      tmpl: ["TSL-E219", "implicit ToString"],
      str: ["TSL-E219", "`String(…)`"],
      eqNum: ["TSL-E200", "loose equality"],
      same: ["TSL-E303", "identity comparison"],
      toStr: ["TSL-E214", "`Date#toString` builds a string"],
      iso: ["TSL-E214", "`Date#toISOString` writes the date in the format of the standard"],
    }
    for (const [name, [code, text]] of Object.entries(refused)) {
      expect(outcome(name), name).toMatchObject({ status: "refused", codes: [code] })
      expect(diagnostic(name)?.message, name).toContain(text)
    }
  })

  it("the field constructor stays refused TSL-E214, located, never an external; `new Date()` is a clock read (T-P6-60); local time is a form under realm.8 (T-P6-54), a string the parse form (T-P6-55)", () => {
    // local time reads the run's one host offset function (realm.8): the members are forms over the parametric zone
    expect(outcome("localGet")).toMatchObject({ status: "extracted" })
    expect(outcome("localSetFresh")).toMatchObject({ status: "extracted" })
    expect(outcome("clock")).toMatchObject({ status: "extracted" })
    const refused: Record<string, string> = {
      fields: "`new Date(year, month, …)` reads its fields in the host time zone",
    }
    for (const [name, text] of Object.entries(refused)) {
      expect(outcome(name), name).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
      expect(diagnostic(name)?.message, name).toContain(text)
    }
  })

  it("a setter on a receiver that is not a fresh `new Date(…)` is TSL-E313: the alias `const a = d; a.setTime(5)` is never a copy", () => {
    expect(outcome("localSet")).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
    expect(diagnostic("localSet")?.message).toContain("the parameter `d`")
    expect(outcome("aliasSet")).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
    expect(diagnostic("aliasSet")?.message).toContain("the local `a`")
    // Node: one object, two names.
    const d = new Date(0)
    const a = d
    a.setTime(5)
    expect(d.getTime()).toBe(5)
  })

  it("a flow into `Date` from a value that is not one is refused: a cast, an object literal, an extension, a subclass", () => {
    for (const name of ["recordCast", "objectCast"]) {
      expect(outcome(name), name).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
      expect(diagnostic(name)?.message, name).toContain("a cast into `Date` of a value that is not a `Date`")
    }
    expect(outcome("emptyLiteral")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(typeOutcome("Extended")).toMatchObject({ status: "refused", codes: ["TSL-E118"] })
    expect(outcome("extended")).toMatchObject({ status: "refused" })
    expect(typeOutcome("Shifted")).toMatchObject({ status: "refused", codes: ["TSL-E121"] })
    expect(outcome("subclass")).toMatchObject({ status: "refused" })
  })

  it("every module carries realm.1 to realm.7 verbatim", () => {
    for (const m of extraction.program.modules) {
      const realm = m.assumptions.filter((a) => /^a:realm\.\d+$/.test(a.id))
      expect(realm.map((a) => a.id)).toEqual(REALM_ASSUMPTIONS.map((_, i) => `a:realm.${i + 1}`))
      expect(realm[6]?.note).toBe("a value typed `Date`, `Map`, `ReadonlyMap`, `Set` or `ReadonlySet` was made by the `Date`, `Map` or `Set` of this realm itself, not by a class that extends it and not by hand: its prototype is the one of that constructor, and it has no own member with the name of a built-in one, or with a well-known symbol as its key (`Symbol.iterator`, `Symbol.toPrimitive`, `Symbol.isConcatSpreadable` and the others); an `Effect` from code that is not verified is as the library `effect` made it, with no member of its own in place of one that the library gives it, such as its iterator or its `value`")
    }
  })

  it("each place that asks a `Date` of a caller carries a located a:realm.7.<name>.<n>; one that the program makes relies on nothing", () => {
    expect(relying("timeOf")).toEqual(["a:realm.7.timeOf.1"])
    expect(relying("plus")).toEqual(["a:realm.7.plus.1"])
    expect(relying("neg")).toEqual(["a:realm.7.neg.1"])
    expect(relying("diff")).toEqual(["a:realm.7.diff.1", "a:realm.7.diff.2"])
    expect(relying("less")).toEqual(["a:realm.7.less.1", "a:realm.7.less.2"])
    expect(relying("utcHours")).toEqual(["a:realm.7.utcHours.1"])
    expect(relying("sameDay")).toHaveLength(6)
    expect(relying("maybeTime")).toEqual(["a:realm.7.maybeTime.1"])
    for (const name of ["copyOf", "copySet"]) expect(relying(name), name).toEqual([`a:realm.7.${name}.1`])
    for (const name of ["fromTime", "freshSet"]) expect(relying(name), name).toEqual([])
    // located at the call, named, and listed in the manifest's reliances
    const reliance = extraction.realmReliances.find((r) => r.id === "a:realm.7.utcHours.1")
    expect(reliance).toMatchObject({ decl: `v:${FILE}#utcHours`, assumption: "a:realm.7", span: { file: FILE } })
    const call = (fn("utcHours")!.body as unknown as { k: string; value: { span: unknown } }[])[0]!.value
    expect(reliance?.span).toEqual(call.span)
    expect(reliance?.note).toContain("`Date#getUTCHours` asks a `Date` that may come from code that is not verified")
    expect(module.assumptions.find((a) => a.id === "a:realm.7.utcHours.1")).toMatchObject({ k: "realm", span: reliance?.span })
    // in source order
    const less = module.assumptions.filter((a) => a.id.startsWith("a:realm.7.less."))
    expect(less[0]!.span.start).toBeLessThan(less[1]!.span.start)
  })

  it("the forms' own judgement", () => {
    const num: TsirType = { k: "num" }
    const str: TsirType = { k: "str" }
    const identity = { resolve: (t: TsirType) => t }
    const ctor = builtinRow(builtinRef("lib:es/Date#constructor")!)
    expect(ctor.forms.map((f) => f.id)).toEqual(["Date.new:now", "Date.new:time", "Date.new:copy", "Date.new:parse"])
    const construct = (args: readonly TsirType[], result: TsirType = DATE_VALUE_TYPE) => selectForm(ctor, { receiver: null, args, result }, identity)
    expect(construct([num])).toMatchObject({ k: "form", form: { id: "Date.new:time" } })
    expect(construct([{ k: "lit", value: 0 }])).toMatchObject({ k: "form", form: { id: "Date.new:time" } })
    expect(construct([DATE_VALUE_TYPE])).toMatchObject({ k: "form", form: { id: "Date.new:copy" } })
    expect(construct([ERROR_VALUE_TYPE]).k).not.toBe("form")
    // no argument is a clock read (T-P6-60)
    expect(construct([])).toMatchObject({ k: "form", form: { id: "Date.new:now" } })
    expect(construct([], str).k).not.toBe("form")
    expect(construct([str])).toMatchObject({ k: "form", form: { id: "Date.new:parse" } })
    expect(construct([num, num]).k).not.toBe("form")
    expect(construct([num], str).k).not.toBe("form")
    expect(construct([{ k: "option", some: num, none: "undef" }]).k).not.toBe("form")
    const member = (m: string, args: readonly TsirType[], receiver: TsirType | null = DATE_VALUE_TYPE) => selectForm(builtinRow(builtinRef(`lib:es/Date#prototype.${m}`)!), { receiver, args, result: num }, identity)
    expect(member("getTime", [])).toMatchObject({ k: "form", form: { id: "Date.timeValue" } })
    expect(member("valueOf", [])).toMatchObject({ k: "form", form: { id: "Date.timeValue" } })
    expect(member("getUTCDay", [])).toMatchObject({ k: "form", form: { id: "Date.getUTC" } })
    expect(member("getTime", [], num).k).not.toBe("form")
    expect(member("getUTCDay", [], null).k).not.toBe("form")
    expect(member("setUTCHours", [num, num, num, num])).toMatchObject({ k: "form", form: { id: "Date.setUTC" } })
    expect(member("setTime", [num])).toMatchObject({ k: "form", form: { id: "Date.setUTC" } })
    expect(member("setTime", [str]).k).not.toBe("form")
    expect(member("setUTCHours", [num, { k: "option", some: num, none: "undef" }]).k).not.toBe("form")
    expect(member("setUTCHours", [num], num).k).not.toBe("form")
    expect(formById("Date.setUTC").args).toEqual({ min: 1, max: 4 })
    // the local-time members are forms over the parametric zone (T-P6-54); the string conversions have none
    expect(builtinRow(builtinRef("lib:es/Date#prototype.getHours")!).forms).toEqual([{ id: "Date.getLocal" }])
    expect(builtinRow(builtinRef("lib:es/Date#prototype.setDate")!).forms).toEqual([{ id: "Date.setLocal" }])
    expect(builtinRow(builtinRef("lib:es/Date#prototype.toISOString")!).forms).toEqual([])
  })
})
