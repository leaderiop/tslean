import { describe, expect, it } from "vitest"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { UNKNOWN_TYPE, toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { typeTextOf } from "./support/throw-free-library.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"
import { inWords, NotOfItsType, numberTerm, pairTerm, scalarTerm, stringTerm } from "./support/scalar-terms.ts"
import { endGuard, ENDS, PIECE, partsOf, thrownTest, valueGuard, valuePrinter } from "./support/value-printer.ts"

/** T-P6-427: the printer of the tests that compare Lean with Node (`support/value-printer.ts`). Two values that the model keeps
 * apart have two terms, which Lean takes for two values; a value that is not of its type has none; and a throw, a failure of
 * the model, no result and a value are four ends, each refused by the pattern of the other three. */

const PATH = "input.ts"
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:${PATH}#${name}` }) as TsirType
const option = (some: TsirType, none: "undef" | "null" | "both"): TsirType => ({ k: "option", some, none })
const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })
const TYPES = [
  { k: "record", id: `t:${PATH}#R`, name: "R", exact: true, fields: [{ name: "a", type: NUM, optional: false }, { name: "b", type: STR, optional: true }, { name: "n", type: option(NUM, "null"), optional: false }] },
  { k: "record", id: `t:${PATH}#A`, name: "A", exact: true, fields: [{ name: "x", type: NUM, optional: false }], constants: [{ name: "tag", value: "A" }] },
  { k: "record", id: `t:${PATH}#B`, name: "B", exact: true, fields: [{ name: "x", type: NUM, optional: false }], constants: [{ name: "tag", value: "B" }] },
  { k: "union", id: `t:${PATH}#U`, name: "U", tagField: "tag", variants: [{ tag: "A", record: `t:${PATH}#A` }, { tag: "B", record: `t:${PATH}#B` }] },
  { k: "typeofUnion", id: `t:${PATH}#T`, name: "T", members: [STR, NUM, BOOL, ref("R")] },
  { k: "enum", id: `t:${PATH}#E`, name: "E", members: ["p", "q"] },
  { k: "alias", id: `t:${PATH}#L`, name: "L", target: option(NUM, "undef") },
] as unknown as readonly TsirTypeDecl[]
/** A function that gives its parameter back: the term is elaborated at the type the translator gives the parameter. */
const use = (name: string, type: TsirType) => functionOf(PATH, `use${name}`, { params: { v: type }, result: type, body: [{ k: "return", value: { k: "var", ref: "l:v", type, span: { file: PATH, start: 0, end: 0, line: 1, column: 1 } } } as never] })
const MOD = moduleOf(PATH, { types: TYPES, functions: ["R", "U", "T", "E", "L"].map((name) => use(name, ref(name))) })
const term = valuePrinter([MOD])
/** `written` with each part, which `parts` defines, in its place. */
const inPlace = (written: string, parts: string): string => {
  const said = new Map(parts.trimEnd().split("\n").map((line) => /^def (\S+) : .*? := (.*)$/.exec(line)!.slice(1) as [string, string]))
  const put = (text: string): string => text.replace(/tslPart_\d+/g, (name) => put(said.get(name)!))
  return put(written)
}

const R = { a: 1, n: null }
/** Values that the model keeps apart, by the type they are of. */
const APART: readonly (readonly [string, TsirType, readonly unknown[]])[] = [
  ["number", NUM, [0, 1, -1, 2 ** 53 - 1, 0.5, NaN, Infinity, -Infinity]],
  ["string", STR, ["", "a", "é", "\n", "\ud83d\ude00", "\ud83d", "\"", "\\"]],
  ["boolean", BOOL, [true, false]],
  ["number | undefined", option(NUM, "undef"), [undefined, 0, NaN, 0.5]],
  ["number | null", option(NUM, "null"), [null, 0, NaN]],
  ["number | null | undefined", option(NUM, "both"), [null, undefined, 0, NaN]],
  ["(number | null) | undefined", option(option(NUM, "null"), "undef"), [undefined, null, 0]],
  ["array", array(option(NUM, "both")), [[], [null], [undefined], [null, undefined], [undefined, null], [0]]],
  ["tuple", { k: "tuple", elems: [NUM, option(STR, "undef")], readonly: true }, [[0, undefined], [0, ""], [NaN, ""]]],
  ["Map", { k: "map", key: STR, value: option(NUM, "null") }, [new Map(), new Map([["a", null]]), new Map([["a", 0]]), new Map([["b", 0]])]],
  ["plain object", { k: "map", key: STR, value: NUM, plain: true }, [{}, { a: 0 }, { a: NaN }]],
  ["Set", { k: "set", elem: NUM }, [new Set(), new Set([0]), new Set([NaN])]],
  ["unknown", UNKNOWN_TYPE, [null, undefined, 0, NaN, "0", false, [], [null], [undefined], {}, { a: undefined }, { a: null }, new Date(0), () => 0]],
  ["record", ref("R"), [R, { ...R, n: 0 }, { ...R, b: "" }, { ...R, a: NaN }]],
  ["union", ref("U"), [{ tag: "A", x: 1 }, { tag: "B", x: 1 }, { tag: "A", x: NaN }]],
  ["union by typeof", ref("T"), ["1", 1, NaN, true, R]],
  ["enum", ref("E"), ["p", "q"]],
  ["alias", ref("L"), [undefined, 1]],
]

describe("one printer for the values of Node and Lean (T-P6-427)", () => {
  it("a list of many elements is written in pieces, each a function, with every element once and in order", () => {
    const list = (n: number): readonly number[] => Array.from({ length: n }, (_, i) => i)
    const whole = (some: readonly number[]): string => `[${some.map((i) => `(TsLean.JsNum.int (${i}))`).join(", ")}]`
    expect(term(list(PIECE), array(NUM))).toBe(whole(list(PIECE)))
    expect(term(list(2 * PIECE + 1), array(NUM))).toBe(`(TsLean.List.ofPieces [fun _ => ${whole(list(PIECE))}, fun _ => ${whole(list(2 * PIECE).slice(PIECE))}, fun _ => ${whole([2 * PIECE])}])`)
  })

  it("a value of more different numbers than one definition of Lean can hold is divided into definitions, where the reader asks for it (T-P6-680, T-P6-768)", { timeout: 120000 }, async () => {
    const SIDE = 12
    const tuple = (elem: TsirType): TsirType => ({ k: "tuple", elems: Array.from({ length: SIDE }, () => elem), readonly: true })
    const type = tuple(tuple(tuple(NUM)))
    // The two smallest doubles, the smallest normal one and the largest; then fractions of every exponent.
    const first = [5e-324, 6e-323, 2.2250738585072014e-308, 1.7976931348623157e308]
    const at = (i: number): number => first[i] ?? (2 * i + 1) * 2 ** -(1 + ((i * 7) % 1074))
    const value = Array.from({ length: SIDE }, (_, a) => Array.from({ length: SIDE }, (_, b) => Array.from({ length: SIDE }, (_, c) => at((a * SIDE + b) * SIDE + c))))
    expect(new Set(value.flat(2)).size).toBe(SIDE ** 3)
    const whole = term(value, type)
    const parts = partsOf(typeTextOf([MOD]))
    const divided = valuePrinter([MOD], parts)(value, type)
    expect(inPlace(divided, parts.text())).toBe(whole)
    // No definition holds more than PIECE numbers and the parts that its own parts became.
    for (const line of [divided, ...parts.text().trimEnd().split("\n").map((l) => l.replace(/^.*? := /, ""))]) expect(line.match(/JsNum\.|tslPart_/g)!.length).toBeLessThanOrEqual(PIECE + SIDE)
    const small = [[[0.5, 1]]]
    const one = (elem: TsirType, n: number): TsirType => ({ k: "tuple", elems: Array.from({ length: n }, () => elem), readonly: true })
    const none = partsOf(typeTextOf([MOD]))
    expect(valuePrinter([MOD], none)(small, one(one(one(NUM, 2), 1), 1))).toBe(term(small, one(one(one(NUM, 2), 1), 1)))
    expect(none.text()).toBe("")
    const text = (written: string): string => [HEADER([MOD]), parts.text(), `def value := ${written}`, ...first.map((x, i) => `#guard value.1.1.${"2.".repeat(i)}1 == ${numberTerm(x)}`), `#guard value.1.1.2.1 != ${numberTerm(5e-324)}`, ""].join("\n")
    const [good, bad] = [await lean(text(divided), { name: "Divided" }), await lean(text(whole), { name: "Whole", limit: true })]
    expect(good.output).toBe("")
    expect(good.status).toBe(0)
    expect(bad.output).toContain("maximum recursion depth")
  })

  it("a long list that is divided is equal to itself alone: each element counts, and the end (T-P6-768)", { timeout: 120000 }, async () => {
    const LENGTH = 3000
    const list = (change: (i: number) => number = (i) => i): readonly number[] => Array.from({ length: LENGTH }, (_, i) => change(i))
    const places = [0, PIECE - 1, PIECE, LENGTH / 2, LENGTH - 1]
    const others = [...places.map((at) => list((i) => (i === at ? -1 : i))), list().slice(0, -1), [...list(), LENGTH], list((i) => (i === 1 ? 2 : i === 2 ? 1 : i))]
    const parts = partsOf(typeTextOf([MOD]))
    const print = valuePrinter([MOD], parts)
    const [own, ...rest] = [list(), ...others].map((value) => print(value, array(NUM)))
    expect(inPlace(own!, parts.text())).toBe(term(list(), array(NUM)))
    // A piece that two values share is one definition.
    const pieces = parts.text().trimEnd().split("\n")
    expect(new Set(pieces.map((l) => l.replace(/^def \S+/, ""))).size).toBe(pieces.length)
    expect(pieces.length).toBeLessThan(3 * Math.ceil(LENGTH / PIECE))
    const { status, output } = await lean([HEADER([MOD]), "set_option maxHeartbeats 25000", parts.text(), `def value : List TsLean.JsNum := ${own!}`, `#guard value == (${own!} : type_of% value)`, `#guard value.length == ${LENGTH}`, ...rest.map((other) => `#guard !(value == (${other} : type_of% value))`), ""].join("\n"), { name: "DividedList" })
    expect(output).toBe("")
    expect(status).toBe(0)
  })

  it.each(APART)("%s: two values never have one term, nor one word", (_, type, values) => {
    expect(new Set(values.map((v) => term(v, type))).size).toBe(values.length)
    expect(new Set(values.map(inWords)).size).toBe(values.length)
  })

  it("a value that is not of its type has no term", () => {
    const wrong: readonly (readonly [unknown, TsirType])[] = [
      [null, option(NUM, "undef")], [undefined, option(NUM, "null")], ["0", option(NUM, "both")],
      [null, NUM], [undefined, NUM], ["0", NUM], [0n, NUM], [0, STR], [0, BOOL], [undefined, BOOL], [0, { k: "bigint" }],
      [null, { k: "undef" }], [undefined, { k: "null" }], ["b", { k: "lit", value: "a" }],
      [{ length: 0 }, array(NUM)], [[null], array(option(NUM, "undef"))], [new Array(1), array(NUM)],
      [[0], { k: "tuple", elems: [NUM, option(NUM, "undef")], readonly: true }],
      [{}, { k: "map", key: STR, value: NUM }], [new Map(), { k: "map", key: STR, value: NUM, plain: true }], [new Map([[1, 1]]), { k: "map", key: STR, value: NUM }], [[], { k: "set", elem: NUM }],
      [{ n: null }, ref("R")], [{ a: 1 }, ref("R")], [{ ...R, b: null }, ref("R")], [null, ref("R")],
      [{ tag: "C", x: 1 }, ref("U")], [{ x: 1 }, ref("U")], [{ tag: "B", x: 1 }, ref("A")],
      [null, ref("T")], [undefined, ref("T")], [0n, ref("T")], [[], ref("T")], ["r", ref("E")], [null, ref("L")],
    ]
    for (const [v, type] of wrong) expect(() => term(v, type), `${inWords(v)} at ${JSON.stringify(type)}`).toThrow(NotOfItsType)
  })

  it("the printers that ask no type refuse what they do not write (T-P6-503)", () => {
    for (const v of [undefined, null, true, "5", {}]) expect(() => numberTerm(v), String(v)).toThrow(NotOfItsType)
    for (const v of [undefined, null, 5, ["a"], new String("a")]) expect(() => stringTerm(v), String(v)).toThrow(NotOfItsType)
    for (const v of [undefined, null, [], {}, 5n]) expect(() => scalarTerm(v), String(v)).toThrow(NotOfItsType)
    for (const v of [undefined, "ab", [], [1], [1, 2, 3]]) expect(() => pairTerm(v), String(v)).toThrow(NotOfItsType)
    expect([scalarTerm(false), scalarTerm(""), scalarTerm(0), pairTerm(["a", 1], stringTerm, numberTerm)]).toEqual(["false", stringTerm(""), numberTerm(0), `(${stringTerm("a")}, ${numberTerm(1)})`])
  })

  it("the message names the value, the place and the type", () => {
    expect(() => term([{ a: 1, n: null }, { a: 1, n: undefined }], array(ref("R")))).toThrow("undefined at the value[1].n is not of its type number")
  })

  it("what the model does not keep apart has one term: a missing key and one that holds undefined; two numbers never have", () => {
    expect([term(-0, NUM), term(0, NUM)]).toEqual(["TsLean.JsNum.negZero", "(TsLean.JsNum.int (0))"])
    expect(term(0.5, NUM)).not.toBe(term(0.7, NUM))
    expect(term({ ...R, b: undefined }, ref("R"))).toBe(term(R, ref("R")))
  })

  it("a callback is the test's own to write, and is an error without", () => {
    const fn: TsirType = { k: "fn", params: [NUM], result: NUM, throws: null }
    expect(() => term(() => 0, fn)).toThrow("no Lean term")
    expect(valuePrinter([MOD], { given: (v) => (typeof v === "function" ? "f" : undefined) })([() => 0], array(fn))).toBe("[f]")
  })

  const program = (guards: readonly string[]): string => [HEADER([MOD]), ...moduleText(MOD), `open ${namespacePrefix(PATH, DEFAULT_LEAN_ROOT)}`, derivingInstance("BEq", ["Union_U"], moduleText(MOD).join("\n")), ...guards].join("\n")
  /** A computation of each end. */
  const RUNS = {
    value: "(pure 1 : JsResult Nat Nat)",
    throws: "(throwJs 1 : JsResult Nat Nat)",
    modelFails: "(failModel .unsupported : JsResult Nat Nat)",
    noResult: "(ExceptT.mk none : JsResult Nat Nat)",
  }
  const refused = (guard: string): string => guard.replace("#guard ", "#guard !")

  it("Lean takes each term at its type and tells the values apart, and each end from the other three", { timeout: 900000 }, async () => {
    const apart = APART.flatMap(([, type, values]) => {
      const name = (type as { readonly decl?: string }).decl?.split("#")[1]
      // The first value may leave the type open (`none`, `[]`), the last one names it.
      const same = (a: unknown, b: unknown): string =>
        name !== undefined ? valueGuard(`use${name} (ε := Empty) ${term(a, type)}`, term(b, type)) : `#guard ((${term(a, type)} : type_of% ${term(values.at(-1), type)}) == ${term(b, type)})`
      return values.flatMap((a, i) => values.map((b, j) => (i === j ? same(a, b) : refused(same(a, b)))))
    })
    const patterns = { value: ENDS.value("v == 1"), throws: ENDS.throws("e == 1"), modelFails: ENDS.modelFails("unsupported"), noResult: ENDS.noResult }
    const ends = Object.entries(RUNS).flatMap(([end, run]) => [
      ...Object.entries(patterns).map(([asked, pattern]) => (asked === end ? endGuard(run, pattern) : refused(endGuard(run, pattern)))),
      end === "throws" ? endGuard(run, ENDS.throws()) : refused(endGuard(run, ENDS.throws())),
      end === "value" ? refused(endGuard(run, ENDS.noValue)) : endGuard(run, ENDS.noValue),
    ])
    const outcome = await lean(program([...apart, ...ends, refused(endGuard(RUNS.throws, ENDS.throws("e == 2"))), refused(endGuard(RUNS.modelFails, ENDS.modelFails("nonIntegral")))]), { name: "ValuePrinter" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  /** Thrown values that the model keeps apart. An `Error` is a name and a message there. */
  const THROWN = [undefined, 0, 0.5, -0.5, 0.1, 0.2, NaN, Infinity, -Infinity, "", "0", "NaN", "null", "undefined", true, "true", [], [undefined], {}, { a: 1 }, { a: undefined }, new Error("a"), new Error(""), new RangeError("a"), "a"]
  const wire = (v: unknown): string => JSON.stringify(toJson(valueCodec(typeTable([])).encodeUntyped(v instanceof Error ? { name: v.name, message: v.message } : v)))

  it("Lean tells a thrown value from every other one", { timeout: 900000 }, async () => {
    const guards = THROWN.flatMap((a, i) => {
      const run = `((TsLean.TslValue.fromJsonString ${JSON.stringify(wire(a))}).elim (failModel .unsupported) throwJs : JsResult TsLean.TslValue Nat)`
      return THROWN.map((b, j) => {
        const guard = endGuard(run, ENDS.throws(thrownTest(b, null)))
        return i === j ? guard : refused(guard)
      })
    })
    const outcome = await lean(program(guards), { name: "ThrownValues" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a thrown null, and an Error with a key of its own, have no word: the model has none for them", () => {
    expect(() => thrownTest(null, null)).toThrow("a `null` that no type names has no tsl-value/0 encoding")
    expect(() => thrownTest(Object.assign(new Error("a"), { code: 1 }), null)).toThrow(NotOfItsType)
  })

  it("control: Lean refuses a guard with the other nil", { timeout: 900000 }, async () => {
    const both = option(NUM, "both")
    const outcome = await lean(program([`#guard ((${term(null, both)} : Nilable JsNum) == ${term(undefined, both)})`]), { name: "ValuePrinterControl" })
    expectRejected(outcome, FALSE_GUARD, { times: 1 })
  })
})
