import { beforeEach, describe, expect, it } from "vitest"
import { builtinRef, builtinRow, formById, selectForm } from "@ts-lean/tsir/builtins"
import type { TsirType } from "@ts-lean/tsir"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-32: the `Date` and `Intl` members @formkit/tempo reaches (D-13 §6). `Date.UTC(…)` over plain numbers is the
 * catalogue form `Date.UTC` (ECMA-262 §21.4.3.4; the time-value model of `lean/TsLean/Lib/Date.lean`), the one member of
 * tempo's core that reads no host state. `Date.now()` (the clock) and `Date.parse(s)` (the host time zone) are refused,
 * located, where they used to be opaque externals: an external is one fixed function of its arguments, which the clock
 * is not. `Date` objects are T-P6-52's (realm.7): `new Date(t)`, the UTC and time-value reads are forms there, while
 * the clock and local time stay refused; the `Intl` locale data stays refused. */
const TSCONFIG = "packages/front/test/fixtures/date-intl-model/tsconfig.json"
const FILE = "packages/front/test/fixtures/date-intl-model/input.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

describe("the Date and Intl members tempo reaches (T-P6-32)", () => {
  // T-P2-121: extracted in the test (`extractCached`, a `memoInTests` memo, from a `beforeEach`), not while the file is collected.
  let program!: Extraction["program"]
  let outcomes!: Extraction["outcomes"]
  let module!: Extraction["program"]["modules"][number]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached(TSCONFIG, repositoryRoot()))
    module = program.modules.find((m) => m.path === FILE)!
  })
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${FILE}#${name}`)
  const fn = (name: string) => module.functions.find((f) => f.name === name)
  const diagnostic = (name: string) => {
    const span = outcome(name)?.span
    return program.diagnostics.find((d) => d.span.file === FILE && span !== undefined && d.span.start >= span.start && d.span.end <= span.end)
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

  it("`Date.UTC` with one to seven plain-number arguments is the form `Date.UTC`, a number", () => {
    const form = ["libCall", "lib:es/DateConstructor#UTC", "Date.UTC"]
    for (const [name, count] of [["utc1", 1], ["utc3", 1], ["utc7", 1], ["yearDays", 2]] as const) {
      expect(outcome(name), name).toMatchObject({ status: "extracted" })
      expect(calls(name), name).toEqual(Array(count).fill(form))
    }
  })

  it("an argument that may be undefined selects no form: the call stays the opaque external (`Date.UTC(y, undefined)` is NaN)", () => {
    expect(outcome("utcMaybe")).toMatchObject({ status: "extracted" })
    expect(calls("utcMaybe")).toEqual([["extCall", "x:es/DateConstructor#UTC"]])
  })

  it("the form's own judgement: one to seven arguments, each a plain number", () => {
    const row = builtinRow(builtinRef("lib:es/Date#UTC")!)
    expect(row.forms.map((f) => f.id)).toEqual(["Date.UTC"])
    expect(formById("Date.UTC").args).toEqual({ min: 1, max: 7 })
    const num: TsirType = { k: "num" }
    const identity = { resolve: (t: TsirType) => t }
    const select = (args: readonly TsirType[]) => selectForm(row, { receiver: null, args, result: num }, identity).k
    expect(select([num])).toBe("form")
    expect(select(Array(7).fill(num))).toBe("form")
    expect(select([num, { k: "lit", value: 0 }])).toBe("form")
    expect(select([])).not.toBe("form")
    expect(select(Array(8).fill(num))).not.toBe("form")
    expect(select([num, { k: "option", some: num, none: "undef" }])).not.toBe("form")
    expect(select([num, { k: "str" }])).not.toBe("form")
  })

  it("`Date.now()` and `Date.parse(s)` read host state: refused TSL-E214, located, never an external", () => {
    expect(outcome("now")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(diagnostic("now")?.message).toContain("`Date.now()` reads the host clock")
    expect(outcome("parse")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(diagnostic("parse")?.message).toContain("`Date.parse(s)` reads the host time zone")
  })

  it("a `Date` object (T-P6-52, realm.7): `new Date(t)` and the UTC and time-value reads are forms; the clock and local time stay refused TSL-E214", () => {
    for (const name of ["fromTime", "utcDate", "timeOf"]) expect(outcome(name), name).toMatchObject({ status: "extracted" })
    expect(outcome("today")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(diagnostic("today")?.message).toContain("`new Date()` reads the host clock")
    expect(outcome("localDate")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(diagnostic("localDate")?.message).toContain("`Date#getDate` reads the host time zone")
  })

  it("`Intl` locale data stays refused", () => {
    expect(outcome("format")).toMatchObject({ status: "refused", codes: ["TSL-E205"] })
    expect(diagnostic("format")?.message).toContain("new Intl.DateTimeFormat")
  })
})
