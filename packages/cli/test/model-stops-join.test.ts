import { describe, expect, it } from "vitest"
import type { SourceOperation } from "@ts-lean/translate"
import { modelStops, stopsText } from "../src/model-stops.ts"
import type { StopSource } from "../src/model-stops.ts"

/* T-P6-429 (EL-COMP-013 §2.2): how what Lean says of a definition and what the translator says of its expressions make the places. The
 * same from a real build: `model-stops.test.ts`. */

const op = (operation: string, line: number, names: readonly string[], over: Partial<SourceOperation> = {}): SourceOperation => ({ operation, span: { file: "p.ts", start: line * 10, end: line * 10 + 5, line, column: 1 }, names, ...over })
const lean = (reasons: readonly string[], operations: Readonly<Record<string, readonly string[]>> = {}, given: readonly (string | null)[] = [], later: boolean | null = false): StopSource["lean"] => ({ reasons, operations: Object.entries(operations).map(([name, r]) => ({ lean: name, reasons: r })), given: given.map((name, i) => ({ name, at: i + 1 })), later })
const source = (name: string, l: StopSource["lean"], operations: readonly SourceOperation[] = []): StopSource => ({ id: `v:p.ts#${name}`, line: 7, lean: l, operations })
const idOf = (name: string): string | undefined => (name.startsWith("P.") ? `v:p.ts#${name.slice(2)}` : undefined)
const places = (sources: readonly StopSource[], name = "f") => modelStops(sources, idOf).get(`v:p.ts#${name}`)!.map((s) => [s.line, s.operation, s.through, s.reasons.join(" ")])
const ADD = "TsLean.JsNum.add"

describe("the places of a function", () => {
  it("has a line for an operation that an expression has, and only for one that can give a reason", () => {
    expect(places([source("f", lean(["nonIntegral"], { [ADD]: ["nonIntegral"] }), [op("+", 3, [ADD]), op("typeof", 2, ["TsLean.Unknown.typeOf"])])])).toEqual([[3, "+", null, "nonIntegral"]])
  })
  it("lists by line, and an operation that a line has twice once", () => {
    expect(places([source("f", lean(["nonIntegral"], { [ADD]: ["nonIntegral"] }), [op("+", 5, [ADD]), op("+", 3, [ADD]), op("+", 3, [ADD])])]).map(([line]) => line)).toEqual([3, 5])
  })
  it("lists last, without a line, an operation that no expression has", () => {
    expect(places([source("f", lean(["nonIntegral", "unsupported"], { [ADD]: ["nonIntegral"], "TsLean.ModelError.unsupported": ["unsupported"], "TsLean.Loop.hidden": ["unsupported"] }), [op("+", 3, [ADD])])])).toEqual([
      [3, "+", null, "nonIntegral"],
      [null, "the end of the body", null, "unsupported"],
      [null, "Loop.hidden", null, "unsupported"],
    ])
  })
  it("never drops a reason that no place has", () => {
    expect(places([source("f", lean(["nonIntegral", "signOfZero"], { [ADD]: ["nonIntegral"] }), [op("+", 3, [ADD])])])).toEqual([[3, "+", null, "nonIntegral"], [null, "its definition", null, "signOfZero"]])
  })
  it("names a call of a function that may stop, and none of one that cannot", () => {
    const g = source("g", lean(["unsafeNumber"], { [ADD]: ["unsafeNumber"] }), [op("+", 1, [ADD])])
    const h = source("h", lean([]))
    expect(places([source("f", lean(["unsafeNumber"], { "P.g": ["unsafeNumber"] }), [op("g", 3, ["P.g"]), op("h", 4, ["P.h"])]), g, h])).toEqual([[3, "g", "v:p.ts#g", "unsafeNumber"]])
  })
  it("lists a function that it reaches and no expression names", () => {
    const g = source("g", lean(["unsafeNumber"], { [ADD]: ["unsafeNumber"] }), [op("+", 1, [ADD])])
    expect(places([source("f", lean(["unsafeNumber"], { "P.g": ["unsafeNumber"] })), g])).toEqual([[null, "P.g", "v:p.ts#g", "unsafeNumber"]])
  })
  it("has no place for its call of itself", () => {
    expect(places([source("f", lean(["nonIntegral"], { [ADD]: ["nonIntegral"] }), [op("+", 3, [ADD]), op("f", 3, ["P.f"])])])).toEqual([[3, "+", null, "nonIntegral"]])
  })
  it("leaves to the other of two functions that call each other what only that one does", () => {
    // Lean has one definition of the two, so each has the operations of both.
    const both = lean(["nonIntegral"], { [ADD]: ["nonIntegral"], "TsLean.JsNum.lt": ["nonIntegral"] })
    const pair = [source("f", both, [op("+", 1, [ADD]), op("g", 1, ["P.g"])]), source("g", both, [op("<", 2, ["TsLean.JsNum.lt"]), op("f", 2, ["P.f"])])]
    expect(places(pair)).toEqual([[1, "+", null, "nonIntegral"], [1, "g", "v:p.ts#g", "nonIntegral"]])
    expect(places(pair, "g")).toEqual([[2, "<", null, "nonIntegral"], [2, "f", "v:p.ts#f", "nonIntegral"]])
    // A function that is only called does not hide what its caller does.
    const [f, g] = pair as [StopSource, StopSource]
    expect(places([f, { ...g, operations: [g.operations[0]!] }])).toContainEqual([null, "JsNum.lt", null, "nonIntegral"])
  })
  it("leaves to the other what only that one calls, also when Lean prints the name without its marks (T-P6-635)", () => {
    const unmarked = (name: string): string | undefined => idOf(name.replaceAll(/[«»]/g, ""))
    const both = lean(["nonIntegral"], { "P.end": ["nonIntegral"] })
    const all = [source("f", both, [op("g", 1, ["P.g"])]), source("g", both, [op("end", 2, ["P.«end»"]), op("f", 2, ["P.f"])]), source("end", lean(["nonIntegral"], { [ADD]: ["nonIntegral"] }), [op("+", 3, [ADD])])]
    const stops = modelStops(all, unmarked)
    expect(stops.get("v:p.ts#f")!.map((s) => [s.line, s.operation])).toEqual([[1, "g"]])
    expect(stops.get("v:p.ts#g")!.map((s) => [s.line, s.operation])).toEqual([[2, "end"], [2, "f"]])
  })
  it("lists a function that it is given where it calls it, or at its own line when it hands it on", () => {
    const given = lean([], {}, ["f", "h"])
    // What a local holds that it did not write may be one of them.
    expect(places([source("f", given, [op("f", 9, [], { calls: "given" }), op("local", 8, [], { calls: "given" }), op("h", 8, ["TsLean.List.ofArray"])])])).toEqual([[7, "h", null, "given"], [8, "local", null, "given"], [9, "f", null, "given"]])
    expect(places([source("f", lean([]), [op("local", 8, [], { calls: "given" })])])).toEqual([])
  })
  it("does not take over what its callee is given", () => {
    const g = source("g", lean([], {}, ["h"]), [op("h", 1, [], { calls: "given" })])
    expect(places([source("f", lean([]), [op("g", 3, ["P.g"])]), g])).toEqual([])
  })
  it("lists a function that comes in through its result: at the call, at the function it is handed to, or at its own line", () => {
    const later = lean([], {}, [], true)
    expect(places([source("f", later, [op("g", 9, [], { calls: "given" })])])).toEqual([[9, "g", null, "given"]])
    expect(places([source("f", later, [op("g", 3, ["P.g"])]), source("g", lean(["nonIntegral"], {}, ["h"]))])).toEqual([[3, "g", "v:p.ts#g", "given nonIntegral"]])
    expect(places([source("f", later, [op("g", 3, ["P.g"])]), source("g", later)])).toEqual([[3, "g", "v:p.ts#g", "given"]])
    expect(places([source("f", later, [op("g", 3, ["P.g"])]), source("g", lean([]))])).toEqual([[7, "its result", null, "given"]])
    // The call of its own parameter is no place for the one that comes later.
    expect(places([source("f", lean([], {}, ["p"], true), [op("p", 9, [], { calls: "given" })])])).toEqual([[7, "its result", null, "given"], [9, "p", null, "given"]])
  })
  it("prints no name that the source does not have", () => {
    for (const name of ["pat'", "pat'#2", null]) {
      expect(places([source("f", lean([], {}, ["p", name]), [])])).toEqual([[7, "p", null, "given"], [7, "parameter 2", null, "given"]])
      expect(places([source("f", lean([], {}, [name]), [op("inner", 9, [], { calls: "given" })])])).toEqual([[9, "inner", null, "given"]])
    }
  })
  it("has no answer for a function with a type that could not be followed", () => {
    expect(modelStops([source("f", lean(["nonIntegral"], {}, [], null))], idOf).get("v:p.ts#f")).toBeNull()
  })
  it("refuses a reason that it has no words for", () => {
    expect(() => places([source("f", lean(["tooLong"], { [ADD]: ["tooLong"] }), [op("+", 3, [ADD])])])).toThrow("TsLean.ModelError.tooLong has no words")
  })
})

it("prints the places in words, the reasons in one order", () => {
  expect(stopsText([
    { operation: "/", through: null, line: 4, reasons: ["nonIntegral", "signOfZero", "unsafeNumber"] },
    { operation: "the end of the body", through: null, line: null, reasons: ["unsupported"] },
  ])).toBe("line 4 / (a fraction, the sign of a zero, a number beyond 2^53); the end of the body (a case that the model does not cover)")
})
