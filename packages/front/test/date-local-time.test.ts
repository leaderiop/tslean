import { beforeEach, describe, expect, it } from "vitest"
import { builtinRef, builtinRow, DATE_FORM_MEMBERS, formById } from "@ts-lean/tsir/builtins"
import { REALM_ASSUMPTIONS, REALM_EIGHT } from "../src/ownership/realm.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-54 (H-17 / D-17, spec 007 §10 realm.8): the local-time members of a `Date` (`getFullYear` … `getMilliseconds`,
 * `getDay`, `getTimezoneOffset`, and the setters `setFullYear` … `setMilliseconds`) are the forms `Date.getLocal` /
 * `Date.setLocal` over the parametric zone of `lean/TsLean/Lib/DateZone.lean`. Every module states realm.1 to realm.8
 * verbatim, and every local-time read carries a located `a:realm.8.<name>.<n>`, whatever its receiver (a fresh
 * `new Date(…)` included: the zone is read, not the receiver). A local setter on an owned local is its rebinding (spec
 * 007 §4a, T-P6-53's rule); on a parameter it stays `TSL-E313`. `new Date(y, m, …)` and the Annex B year stay refused. */
const TSCONFIG = "packages/front/test/fixtures/date-local-time/tsconfig.json"
const FILE = "packages/front/test/fixtures/date-local-time/input.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

describe("local time under realm.8 (T-P6-54)", () => {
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
  const forms = (name: string): unknown[] => {
    const found: unknown[] = []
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
  const eights = (name: string): string[] => module.assumptions.filter((a) => a.id.startsWith(`${REALM_EIGHT}.${name}.`)).map((a) => a.id)

  it("the local getters, getTimezoneOffset and the local setters are the forms Date.getLocal / Date.setLocal", () => {
    expect(outcome("hourOf")).toMatchObject({ status: "extracted" })
    expect(forms("hourOf")).toEqual(["getHours Date.getLocal", "lib:es/Date#constructor Date.new:time"])
    expect(forms("localFields")).toEqual(["getDate", "getDay", "getFullYear", "getHours", "getMilliseconds", "getMinutes", "getMonth", "getSeconds"].map((m) => `${m} Date.getLocal`))
    expect(forms("offsetOf")).toEqual(["getTimezoneOffset Date.getLocal"])
    expect(forms("setLocalHours")).toEqual(["lib:es/Date#constructor Date.new:time", "setHours Date.setLocal"])
    for (const name of ["localFields", "offsetOf", "setLocalHours", "utcHour"]) expect(outcome(name), name).toMatchObject({ status: "extracted" })
  })

  it("tempo's addDay and monthEnd: a local setter on an owned local copy is its rebinding", () => {
    expect(outcome("addDay")).toMatchObject({ status: "extracted" })
    expect(forms("addDay")).toEqual(["getDate Date.getLocal", "lib:es/Date#constructor Date.new:copy", "setDate Date.setLocal"])
    expect(outcome("monthEnd")).toMatchObject({ status: "extracted" })
    expect(forms("monthEnd")).toEqual(["getMonth Date.getLocal", "lib:es/Date#constructor Date.new:copy", "setDate Date.setLocal", "setDate Date.setLocal", "setMonth Date.setLocal"])
  })

  it("a local setter on a parameter stays TSL-E313; the field constructor stays TSL-E214", () => {
    expect(outcome("setOnParam")).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
    expect(outcome("fieldsCtor")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(diagnostic("fieldsCtor")?.message).toContain("`new Date(year, month, …)` reads its fields in the host time zone")
  })

  it("a local setter argument that is not a plain number stays TSL-E214 (Date.setLocal's argument check)", () => {
    // `new Date(t).setHours(1, m)` with `m: number | undefined`: JS gives NaN for `m === undefined`; without the check the
    // form would pass an `Option JsNum` where the model takes a `JsNum` (ill-typed Lean).
    expect(outcome("optMin")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(forms("optMin")).toEqual([])
    expect(diagnostic("optMin")?.message).toContain("a `Date` setter argument that is not a plain number")
  })

  it("every module states the ten realm assumptions; the eighth verbatim from D-17", () => {
    const realm = module.assumptions.filter((a) => /^a:realm\.\d+$/.test(a.id))
    expect(realm.map((a) => a.id)).toEqual(["a:realm.1", "a:realm.2", "a:realm.3", "a:realm.4", "a:realm.5", "a:realm.6", "a:realm.7", "a:realm.8", "a:realm.9", "a:realm.10"])
    expect(realm[7]?.note).toBe(
      "every local-time operation of a run reads one host time-zone offset function, which does not change during the run (e.g. `process.env.TZ` is not reassigned; Node 26 breaks this by itself where a zone changes its offset twice within 19 days: its answer in between can depend on the dates read before), and LocalTime and UTC are computed from it as ECMA-262 §21.4.1.25-26 specify",
    )
    expect(REALM_ASSUMPTIONS).toHaveLength(10)
  })

  it("every local-time read carries a located a:realm.8.<name>.<n>, on any receiver; UTC-only code carries none", () => {
    expect(eights("hourOf")).toEqual(["a:realm.8.hourOf.1"])
    expect(eights("localFields")).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => `a:realm.8.localFields.${n}`))
    expect(eights("offsetOf")).toEqual(["a:realm.8.offsetOf.1"])
    expect(eights("setLocalHours")).toEqual(["a:realm.8.setLocalHours.1"])
    expect(eights("addDay")).toEqual(["a:realm.8.addDay.1", "a:realm.8.addDay.2"])
    expect(eights("monthEnd")).toEqual([1, 2, 3, 4].map((n) => `a:realm.8.monthEnd.${n}`))
    expect(eights("utcHour")).toEqual([])
    const first = module.assumptions.find((a) => a.id === "a:realm.8.localFields.1")!
    expect(first.k).toBe("realm")
    expect(first.note).toContain("relies on realm assumption 8")
    expect(first.note).toContain("`Date#getFullYear` reads local time")
    // in source order: the first located reliance is the first local read of the declaration
    const spans = module.assumptions.filter((a) => a.id.startsWith("a:realm.8.localFields.")).map((a) => a.span.start)
    expect(spans).toEqual([...spans].sort((a, b) => a - b))
    // the extraction's reliance records name the eighth
    expect(extraction.realmReliances.filter((r) => r.assumption === REALM_EIGHT).map((r) => r.id)).toContain("a:realm.8.hourOf.1")
  })

  it("the catalogue: each local member selects its form, with its lib signature's most arguments", () => {
    const getters = ["getFullYear", "getMonth", "getDate", "getDay", "getHours", "getMinutes", "getSeconds", "getMilliseconds", "getTimezoneOffset"]
    for (const m of getters) {
      expect(builtinRow(builtinRef(`lib:es/Date#prototype.${m}`)!).forms.map((f) => f.id), m).toEqual(["Date.getLocal"])
      expect(DATE_FORM_MEMBERS.get(m), m).toEqual({ form: "Date.getLocal", maxArgs: 0 })
    }
    const setters: Record<string, number> = { setFullYear: 3, setMonth: 2, setDate: 1, setHours: 4, setMinutes: 3, setSeconds: 2, setMilliseconds: 1 }
    for (const [m, max] of Object.entries(setters)) {
      expect(builtinRow(builtinRef(`lib:es/Date#prototype.${m}`)!).forms.map((f) => f.id), m).toEqual(["Date.setLocal"])
      expect(DATE_FORM_MEMBERS.get(m), m).toEqual({ form: "Date.setLocal", maxArgs: max })
    }
    expect(formById("Date.getLocal").args).toEqual({ min: 0, max: 0 })
    expect(formById("Date.setLocal").args).toEqual({ min: 1, max: 4 })
  })
})
