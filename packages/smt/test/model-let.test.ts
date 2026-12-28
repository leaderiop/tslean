import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirModule, TsirType } from "@ts-lean/tsir"
import { runCheck } from "../src/check.ts"
import { localSymbol, recordCtorSymbol, recordSortSymbol, selectorSymbol } from "../src/names.ts"
import { parseModel, reifyInputs, replayCounterexample, withoutLets } from "../src/reify.ts"
import type { ReplayTarget } from "../src/replay-target.ts"
import { SOLVER_TEST_TIMEOUT_MS, SOLVER_TIMEOUT_MS } from "./support/solver-bound.ts"

// T-P6-463: Z3 prints a part of a value that it uses more than once under a name, and reify read no name. A counterexample was lost for each
// list with two equal longer texts, and the report blamed the encoder.

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const list = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true }) as TsirType
const record = (i: number): TsirType => ({ k: "ref", decl: `R${i}`, args: [] }) as unknown as TsirType
const LAST = 8

/** `R8 { v: number; s: string }`, and each one before it holds the next one twice. */
const RECORDS = Array.from({ length: LAST + 1 }, (_, i) => ({
  k: "record",
  id: `R${i}`,
  name: `R${i}`,
  typeParams: [],
  fields: i === LAST ? [{ name: "v", type: NUM }, { name: "s", type: STR }] : [{ name: "a", type: record(i + 1) }, { name: "b", type: record(i + 1) }],
}))
const fnOf = (type: TsirType): TsirFunction => ({ id: "v:m.ts#f", name: "f", params: [{ id: "l:x", name: "x", type }], specs: null }) as unknown as TsirFunction
const moduleOf = (type: TsirType): TsirModule => ({ path: "m.ts", types: RECORDS, functions: [fnOf(type)], constants: [], externals: [], assumptions: [] }) as unknown as TsirModule
const X = localSymbol("l:x")
const read = (model: string, type: TsirType): unknown => reifyInputs(model, fnOf(type), "model", moduleOf(type)).args[0]
const assigned = (value: string, sort = "S"): string => `(define-fun ${X} () ${sort}\n  ${value})`

describe("a name in the solver's model", () => {
  const TEXT = "(Seq (_ BitVec 16))"
  const sort = (i: number): string => recordSortSymbol(`R${i}`)
  const declared = [
    "(declare-datatypes ((JsNum 0)) (((jsInt (ip Int)) (jsNaN) (jsPosInf) (jsNegInf) (jsFrac (fk Int) (ff Real)))))",
    ...RECORDS.map((_, i) => LAST - i).map((i) => {
      const fields = i === LAST ? [["v", "JsNum"], ["s", TEXT]] : [["a", sort(i + 1)], ["b", sort(i + 1)]]
      return `(declare-datatypes ((${sort(i)} 0)) (((${recordCtorSymbol(`R${i}`)} ${fields.map(([name, s]) => `(${selectorSymbol(`R${i}`, name!)} ${s})`).join(" ")}))))`
    }),
  ].join("\n")
  const text = (s: string): string => `(seq.++ ${[...s].map((c) => `(seq.unit #x${c.charCodeAt(0).toString(16).padStart(4, "0")})`).join(" ")})`
  const seq = (...items: string[]): string => `(seq.++ ${items.map((item) => `(seq.unit ${item})`).join(" ")})`
  const times = <T>(n: number, one: T): T[] => Array.from({ length: n }, () => one)
  const deep = <T>(from: number, leaf: T, of: (i: number, next: T) => T): T => Array.from({ length: LAST - from }, (_, i) => LAST - 1 - i).reduce((next, i) => of(i, next), leaf)
  const deepText = (from: number): string => deep(from, `(${recordCtorSymbol(`R${LAST}`)} (jsFrac (- 3) (/ 1.0 4.0)) ${text("shared text")})`, (i, next) => `(${recordCtorSymbol(`R${i}`)} ${next} ${next})`)
  const deepValue = (from: number): unknown => deep<unknown>(from, { v: -2.75, s: "shared text" }, (_, next) => ({ a: next, b: next }))
  const INNER = seq("(jsInt (- 5))", "jsNaN", "(jsFrac 2 (/ 1.0 4.0))", "(jsInt 123456789)")

  it.each([
    ["a list of equal texts", `(Seq ${TEXT})`, seq(...times(6, text("hello world"))), list(STR), times(6, "hello world")],
    ["a list of equal lists of numbers", "(Seq (Seq JsNum))", seq(...times(5, INNER)), list(list(NUM)), times(5, [-5, Number.NaN, 2.25, 123456789])],
    ["a list of equal records", `(Seq ${sort(6)})`, seq(...times(4, deepText(6))), list(record(6)), times(4, deepValue(6))],
    ["a record of eight levels", sort(0), deepText(0), record(0), deepValue(0)],
  ])("%s, printed by Z3 itself", async (_, xSort, value, type, expected) => {
    const { model } = await runCheck(`${declared}\n(declare-const ${X} ${xSort})\n(assert (= ${X} ${value}))`, SOLVER_TIMEOUT_MS)
    // Without a name in it the row would say nothing.
    expect(model).toContain("(let ((a!1 ")
    expect(read(model!, type)).toEqual(expected)
    expect(parseModel(model!).map((e) => e.value).join()).not.toContain("a!")
  }, SOLVER_TEST_TIMEOUT_MS)

  it.each([
    ["at any place of the value", "(f (let ((a 1)) (g a a)) a)", "(f (g 1 1) a)"],
    ["the value as a whole", "(let ((a!1 (f 1)))\n  a!1)", "(f 1)"],
    ["one for another", "(let ((a!1 (f 1))) (let ((a!2 (g a!1 a!1))) (h a!2 a!1)))", "(h (g (f 1) (f 1)) (f 1))"],
    ["two of one `let` do not see each other", "(let ((a 1) (b 2)) (let ((a b) (b a)) (f a b)))", "(f 2 1)"],
    ["an inner one hides an outer one, and only inside", "(let ((a 1)) (f (let ((a 2)) a) a))", "(f 2 1)"],
    ["one name twice, hidden twice", "(let ((a 1)) (f (let ((a 2)) (let ((a 3)) a)) a))", "(f 3 1)"],
    ["quoted, which is the same name", "(let ((|a| (f 1))) (g a |a|))", "(g (f 1) (f 1))"],
    ["not in a text, and no name of the program", '(f "(let ((a 1)) a)" (let ((a 1)) (|mk:a (let| a)))', '(f "(let ((a 1)) a)" (|mk:a (let| 1))'],
    ["none", "(f  1\n 2)", "(f  1\n 2)"],
  ])("%s", (_, value, expected) => {
    expect(withoutLets(value)).toBe(expected)
  })

  const doubled = (levels: number): string =>
    `${Array.from({ length: levels }, (_, i) => `(let ((a!${i + 1} (seq.++ ${i === 0 ? "(seq.unit jsNaN) (seq.unit jsNaN)" : `a!${i} a!${i}`}))) `).join("")}a!${levels}${")".repeat(levels)}`

  it("a value that is too long when it is written out is not made, at once, and is no fault of the encoder", () => {
    expect((read(assigned(doubled(10)), list(NUM)) as unknown[]).length).toBe(1024)
    const began = performance.now()
    expect(() => read(assigned(doubled(200)), list(NUM))).toThrow("reify f/x: the solver's value has more than 10000000 characters when it is written out, and replay makes none that large")
    expect(performance.now() - began).toBeLessThan(2000)
    // Another parameter that is too long hides nothing.
    expect(read(`${assigned(doubled(200)).replace(X, localSymbol("l:y"))}\n${assigned("(jsInt 3)")}`, NUM)).toBe(3)
  })

  const target: ReplayTarget = { replay: () => Promise.reject(new Error("nothing is replayed")) }
  const reasonFor = async (value: string, type: TsirType): Promise<string | undefined> =>
    (await replayCounterexample("m.ts", moduleOf(type), "f", { model: assigned(value), depth: 1, query: "no-fail", exact: true }, { target })).reason

  it.each([
    ["a form that nothing here reads", "((as const (Seq JsNum)) jsNaN)", list(NUM), "not replayed: reify f/x: ts-lean cannot read this form of a value in the solver's model: ((as const (Seq JsNum)) jsNaN)"],
    ["the same inside a list", "(seq.unit (ite true jsNaN jsNaN))", list(NUM), "not replayed: reify f/x: ts-lean cannot read this form of a value in the solver's model: (ite true jsNaN jsNaN)"],
    ["the same inside a number", "(jsInt (ite true 1 2))", NUM, "not replayed: reify f/x: ts-lean cannot read this form of a value in the solver's model: (ite true 1 2)"],
    ["an element that Z3 made up", "(as elem!0 (Seq JsNum))", list(NUM), "not replayed: reify f/x: ts-lean cannot read this form of a value in the solver's model: (as elem!0 (Seq JsNum))"],
    ["a function", "(_ as-array k!0)", record(0), "not replayed: reify f/x: ts-lean cannot read this form of a value in the solver's model: (_ as-array k!0)"],
    ["a value of another sort", "(seq.unit #x0041)", NUM, "encoder bug: reify f/x: model assigned (seq.unit #x0041), which is not a JsNum value, to a num input"],
    ["a record of another type", `(${recordCtorSymbol("R1")} jsNaN)`, record(0), "encoder bug: reify f/x: model value (|mk:R1| jsNaN) is not a R0 record"],
    ["the empty text for a number", `(as seq.empty ${TEXT})`, NUM, `encoder bug: reify f/x: model assigned (as seq.empty ${TEXT}), which is not a JsNum value, to a num input`],
  ])("who is blamed: %s", async (_, value, type, reason) => {
    expect(await reasonFor(value, type)).toBe(reason)
  })

  it("the reason quotes the beginning of a long value; the evidence has the whole model", async () => {
    const long = `(seq.++ ${"(seq.unit jsNaN) ".repeat(500)}jsNaN)`
    expect(await reasonFor(long, NUM)).toBe(`encoder bug: reify f/x: model assigned ${long.slice(0, 200)}… (${long.length} characters), which is not a JsNum value, to a num input`)
  })
})
