import { describe, expect, it } from "vitest"
import { FORM_IDS } from "@ts-lean/tsir/builtins"
import type { FormId } from "@ts-lean/tsir/builtins"
import { BIND_COST, ELEMENT_COST, FRAME_COST, REFERENCE } from "../src/model-run.ts"
import { arrayOf, body, fails, lambda, letOf, libCall, lit, local, num, one, outcome, ret, typeTest, undef } from "./fixtures/mutation-model-run/harness.ts"

/** T-TRK-53 (C03.1, D-03): the reference run decides every call form in one total table. `tsc` rejects a missing entry;
 * this file pins which forms are decided as `Undecidable`, and what a constant that calls one reports. */

/** The forms with no reference evaluation. A task that models one deletes it here and adds its row. */
const UNDECIDABLE: readonly FormId[] = [
  "Array.includes:unknown",
  "String.includes",
  "String.trim",
  "String.trimStart",
  "String.trimEnd",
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
  "Object.entries:record",
  "Object.fromEntries:record",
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

  it("36 forms are Undecidable, each with its own reason", () => {
    const undecidable = FORM_IDS.flatMap((form) => {
      const row = REFERENCE[form]
      return typeof row === "function" ? [] : [[form, row.undecidable]]
    })
    expect(undecidable).toEqual(UNDECIDABLE.map((form) => [form, reason(form)]))
    expect(undecidable).toHaveLength(36)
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
    expect(outcome(libCall("String.trim", outside))).toBe(outcome(outside))
    expect(outcome(libCall("String.includes", lit("a"), outside))).toBe(outcome(outside))
  })

  it("rows that share a builder keep their own form", () => {
    const xs = arrayOf(lit(NaN))
    expect(outcome(libCall("Array.includes:num", xs, lit(NaN)))).toMatch(/ true$/)
    expect(outcome(libCall("Array.indexOf:num", xs, lit(NaN)))).toMatch(/ -1$/)
    expect(outcome(libCall("Math.max", null, lit(1), lit(2)))).toBe(`${BIND_COST} 2`)
    expect(outcome(libCall("Math.min", null, lit(1), lit(2)))).toBe(`${BIND_COST} 1`)
    const merge = "(its merge sort is a well-founded recursion that Lean's evaluator does not unfold)"
    const two = arrayOf(lit(2), lit(1))
    expect(outcome(libCall("Array.sort:default", two))).toBe(fails(`\`sort()\` at 3:7 ${merge}`, "unsupported", false))
    expect(outcome(libCall("Array.toSorted:default", two))).toBe(fails(`\`toSorted()\` at 3:7 ${merge}`, "unsupported", false))
    expect(outcome(libCall("Array.sort:cmp", two))).toBe(fails(`\`sort(compare)\` of 2 elements at 3:7 ${merge}`, "unsupported", false))
    expect(outcome(libCall("Array.toSorted:cmp", two))).toBe(fails(`\`toSorted(compare)\` of 2 elements at 3:7 ${merge}`, "unsupported", false))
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
    expect(outcome(libCall(`Array.${name}`, xs, absent, ...rest)).replace(/^\d+ /, "")).toBe(plain)
    expect(outcome(libCall(`Array.${name}:idx`, xs, absent, ...rest)).replace(/^\d+ /, "")).toBe(indexed)
  })

  // Two row details no other test pins (review of T-TRK-53): the depth of `Map.get`, and the `0` limit read before the separator.
  it("Map.get charges ELEMENT_COST per entry it compares, from the chain of its block", () => {
    const entries = arrayOf(...[1, 2, 3].map((k) => arrayOf(lit(k), lit(k * 10))))
    const lets = [1, 2, 3, 4, 5].map((i) => letOf(`p${i}`, one()))
    const get = (key: number) => body([letOf("m", libCall("Map.new:entries", null, entries)), ...lets, ret(libCall("Map.get", local("m"), lit(key)))])
    const base = FRAME_COST + 7 * BIND_COST
    expect(get(3)).toBe(`${base + 3 * ELEMENT_COST} 30`)
    expect(get(2)).toBe(`${base + 2 * ELEMENT_COST} 20`)
  })

  it("String.split with a limit of 0 is empty, also without a separator", () => {
    expect(outcome(libCall("String.split", lit("a,b"), undef(), lit(0)))).toBe(`${BIND_COST} []`)
  })
})
