import { describe, expect, it } from "vitest"
import { FORM_IDS } from "@ts-lean/tsir/builtins"
import type { FormId } from "@ts-lean/tsir/builtins"
import { REFERENCE } from "../src/model-run.ts"
import { arrayOf, body, fails, lambda, letOf, libCall, lit, local, num, one, outcome, ret, typeTest, undef } from "./fixtures/mutation-model-run/harness.ts"

/** T-TRK-53 (C03.1, D-03): the reference run decides every call form in one total table. `tsc` rejects a missing entry;
 * this file pins which forms are decided as `Undecidable`, and what a constant that calls one reports. */

/** The forms with no reference evaluation. A task that models one deletes it here and adds its row. */
const UNDECIDABLE: readonly FormId[] = [
  "Array.includes:unknown",
  "String.includes",
  "String.replace:regexp",
  "String.split:regexp",
  "RegExp.literal",
  "RegExp.test",
  "RegExp.exec",
  "String.match:regexp",
  "String.search:regexp",
  "String.replaceAll:regexp",
  "String.matchAll:regexp",
  "String.replace:regexp:fn",
  "String.replaceAll:regexp:fn",
  "JSON.parse",
  "Object.hasOwn:unknown",
  "Object.keys:unknown",
  "Object.values:unknown",
  "Reflect.has:unknown",
  "Error.new",
  "Date.UTC",
  "Date.new:time",
  "Date.new:copy",
  "Date.timeValue",
  "Date.getUTC",
  "Date.setUTC",
  "Date.getLocal",
  "Date.setLocal",
  "Date.new:parse",
  "Date.parse",
  "Date.now",
  "Date.new:now",
]
const reason = (form: string): string => `the library call \`${form}\` (no reference row)`

describe("the reference table", () => {
  it("has one entry per call form, in the catalogue's order", () => {
    expect(Object.keys(REFERENCE)).toEqual([...FORM_IDS])
  })

  it("31 forms are Undecidable, each with its own reason", () => {
    const undecidable = FORM_IDS.flatMap((form) => {
      const row = REFERENCE[form]
      return typeof row === "function" ? [] : [[form, row.undecidable]]
    })
    expect(undecidable).toEqual(UNDECIDABLE.map((form) => [form, reason(form)]))
    expect(undecidable).toHaveLength(31)
  })

  it.each(UNDECIDABLE)("a constant that calls %s is undecided, with that reason", (form) => {
    expect(outcome(libCall(form, lit("a"), lit("b")))).toBe(`undecided: ${reason(form)}`)
  })

  it.each(FORM_IDS.filter((form) => !UNDECIDABLE.includes(form)))("%s has a row", (form) => {
    expect(outcome(libCall(form, null, lit(1), lit(2)))).not.toContain("no reference row")
  })

  it("the receiver and the arguments of an Undecidable form are evaluated first: a failure there is the verdict", () => {
    const outside = num("mul", lit(0.5), lit(0.5))
    expect(outcome(outside)).toMatch(/^fails: /)
    expect(outcome(libCall("RegExp.test", outside))).toBe(outcome(outside))
    expect(outcome(libCall("String.includes", lit("a"), outside))).toBe(outcome(outside))
  })

  it("rows that share a builder keep their own form", () => {
    const xs = arrayOf(lit(NaN))
    expect(outcome(libCall("Array.includes:num", xs, lit(NaN)))).toMatch(/^true$/)
    expect(outcome(libCall("Array.indexOf:num", xs, lit(NaN)))).toMatch(/^-1$/)
    expect(outcome(libCall("Math.max", null, lit(1), lit(2)))).toBe(`2`)
    expect(outcome(libCall("Math.min", null, lit(1), lit(2)))).toBe(`1`)
    const two = arrayOf(lit(2), lit(1))
    const down = lambda(["a", "b"], num("sub", local("b"), local("a")))
    for (const member of ["sort", "toSorted"]) {
      expect(outcome(libCall(`Array.${member}:default`, two))).toBe("[1, 2]")
      expect(outcome(libCall(`Array.${member}:cmp`, arrayOf(lit(1), lit(2)), down))).toBe("[2, 1]")
      expect(outcome(libCall(`Array.${member}:default`, arrayOf(lit(0.5), lit(1))))).toBe(fails(`\`${member}()\` at 3:7`, "nonIntegral", false))
      expect(outcome(libCall(`Array.${member}:cmp`, two, lambda(["a", "b"], lit(1))))).toBe(fails(`\`${member}(compare)\` at 3:7, whose comparator is no consistent order of the elements`, "unsupported", false))
    }
  })

  it.each([
    ["map", "[true, true]", "[false, false]"],
    ["filter", "[7, 8]", "[]"],
    ["find", "7", "undefined"],
    ["some", "true", "false"],
    ["every", "true", "false"],
    ["reduce", "true", "false"],
  ] as const)("Array.%s passes no index to its callback, its :idx form does", (name, plain, indexed) => {
    const params = name === "reduce" ? ["a", "x", "i"] : ["x", "i"]
    const absent = lambda(params, typeTest("isUndef", local("i")), { k: "bool" })
    const rest = name === "reduce" ? [lit(0)] : []
    const xs = arrayOf(lit(7), lit(8))
    expect(outcome(libCall(`Array.${name}`, xs, absent, ...rest))).toBe(plain)
    expect(outcome(libCall(`Array.${name}:idx`, xs, absent, ...rest))).toBe(indexed)
  })

  // Two row details no other test pins (review of T-TRK-53): the entry `Map.get` answers, and the `0` limit read before the separator.
  it("Map.get answers the entry of the key", () => {
    const entries = arrayOf(...[1, 2, 3].map((k) => arrayOf(lit(k), lit(k * 10))))
    const lets = [1, 2, 3, 4, 5].map((i) => letOf(`p${i}`, one()))
    const get = (key: number) => body([letOf("m", libCall("Map.new:entries", null, entries)), ...lets, ret(libCall("Map.get", local("m"), lit(key)))])
    expect(get(3)).toBe(`30`)
    expect(get(2)).toBe(`20`)
  })

  it("String.split with a limit of 0 is empty, also without a separator", () => {
    expect(outcome(libCall("String.split", lit("a,b"), undef(), lit(0)))).toBe(`[]`)
  })
})
