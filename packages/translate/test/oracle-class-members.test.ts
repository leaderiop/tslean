import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { DEFAULT_LEAN_ROOT } from "../src/lean-names.ts"

/* T-P6-49, T-P6-610: the oracle entry of a class member (`Class.constructor`, a method, a get accessor, a static: the front end
 * names each `Class.member`, T-P6-09). Node reaches a member through its class, so the constructor and a static are exported as
 * the class is. A method and an accessor need an object: their entry over a given record is not exported, and a second one, which
 * makes the object with the constructor, is. */

const path = "apps/shapes.ts"
const span = { file: path, start: 0, end: 1, line: 1, column: 1 }
const NUM = { k: "num" }

const X = { id: "l:x", name: "x", type: NUM }
const selfOf = (name: string) => ({ id: "l:self", name: "self", type: { k: "ref", decl: `t:${path}#${name}` } })
const fn = (name: string, exported: boolean, params: readonly object[] = [X], extra: { readonly writes?: readonly string[]; readonly throws?: object } = {}) => ({
  id: `v:${path}#${name}`, name, exported, typeParams: [], params, result: NUM, throws: extra.throws ?? null,
  effects: { throws: extra.throws !== undefined, mutatesParams: extra.writes ?? [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null,
  body: [{ k: "return", value: { k: "lit", value: 1, type: NUM, span } }], span, specs: null,
})

const module = (functions: readonly ReturnType<typeof fn>[]): TsirModule =>
  ({ path, types: ["Rect", "Bare", "Low", "Fail"].map((name) => ({ k: "record", id: `t:${path}#${name}`, name, fields: [{ name: "w", type: NUM, optional: false, readonly: true }], span })), externals: [], assumptions: [], constants: [], functions }) as unknown as TsirModule

describe("oracle entries of class members (T-P6-49)", () => {
  it("a member of an exported class is not exported; a module function is; neither is refused", () => {
    const table = translate([module([fn("Rect.constructor", true), fn("Rect.area", true, [selfOf("Rect"), X]), fn("Rect.square", true), fn("rectArea", true)])], { root: DEFAULT_LEAN_ROOT }).oracle
    expect(table.map((e) => [e.key.split("#")[1], e.exportName, e.exported, e.refused])).toEqual([
      ["Rect.area", "Rect.area", false, null],
      ["Rect.area on a new object", "Rect.area", true, null],
      ["Rect.constructor", "Rect.constructor", true, null],
      ["Rect.square", "Rect.square", true, null],
      ["rectArea", "rectArea", true, null],
    ])
  })

  it("a member of a class that is not exported, and a module function that is not exported, stay not exported", () => {
    const table = translate([module([fn("Box.get", false), fn("helper", false)])], { root: DEFAULT_LEAN_ROOT }).oracle
    expect(table.map((e) => [e.name, e.exported])).toEqual([["Box.get", false], ["helper", false]])
  })

  it("the entry on a new object takes the arguments of the constructor, then those of the member", () => {
    const rest = { ...X, id: "l:xs", type: { k: "array", elem: NUM, readonly: true }, rest: true }
    const { oracle, files } = translate([module([fn("Rect.constructor", true, [X, rest]), fn("Rect.area", true, [selfOf("Rect"), X])])], { root: DEFAULT_LEAN_ROOT })
    const made = oracle.find((e) => e.made !== undefined)!
    expect(made).toMatchObject({ made: { member: `v:${path}#Rect.area`, args: 2, rest: true }, exportName: "Rect.area", params: [NUM, rest.type, NUM], refused: null })
    const text = Object.entries(files).find(([name]) => name.endsWith("Shapes/Oracle.lean"))![1]
    expect(text).toMatch(/onMade TsLean\.Oracle\.encEmpty false \(\S+ \(ε := Empty\) x0 x1\) fun self =>\n\s+TsLean\.Oracle\.observe \S+ TsLean\.Oracle\.encEmpty false \(\S+ \(ε := Empty\) self x2\)\)/)
  })

  it("a member of which no object can be made, or whose answer would not say all, has the reason", () => {
    const table = translate([module([
      fn("Bare.area", true, [selfOf("Bare")]),
      fn("Low.constructor", true, [X], { writes: ["l:x"] }), fn("Low.area", true, [selfOf("Low")]),
      fn("Fail.constructor", true, [X], { throws: selfOf("Low").type }), fn("Fail.area", true, [selfOf("Fail")], { throws: selfOf("Bare").type }), fn("Fail.low", true, [selfOf("Fail")]),
      fn("Rect.of", true, [selfOf("Bare")]),
    ])], { root: DEFAULT_LEAN_ROOT }).oracle.filter((e) => e.made !== undefined)
    expect(table.map((e) => [e.name, e.exported, e.refused, e.throws])).toEqual([
      ["Bare.area", true, "the model has no constructor of Bare, so no object to call the member on", null],
      ["Fail.area", true, "the constructor and the member throw values of two types, and an answer has one", selfOf("Low").type],
      ["Fail.low", true, null, selfOf("Low").type],
      ["Low.area", true, "the constructor or the member writes an object that it is given, and the answer has no post-state for that", null],
    ])
  })
})

describe("a parameter that is a function (T-P6-610)", () => {
  const STR = { k: "str" }
  const RECT = selfOf("Rect").type
  const list = (elem: object, readonly: boolean) => ({ k: "array", elem, readonly })
  const f = (params: readonly object[], result: object = STR, more: object = {}) => ({ k: "fn", params, result, throws: null, ...more })
  const table = (part: object, answer: object) => ({ k: "tuple", elems: [list({ k: "tuple", elems: [part, answer], readonly: true }, true), answer], readonly: true })
  const entryOf = (type: object) => translate([module([fn("run", true, [X, { id: "l:f", name: "f", type }])])], { root: DEFAULT_LEAN_ROOT }).oracle[0]!
  const plan = { param: 1, arity: 1, key: null, drops: false, optional: false, writes: [] }

  it.each([
    ["the first argument that is a number, a string or a boolean", f([list(NUM, true), STR, NUM]), table(STR, STR), { arity: 3, key: { arg: 1 } }],
    ["a field of a record, which the function can write", f([RECT], NUM), table(NUM, NUM), { key: { arg: 0, field: "w" }, writes: [{ arg: 0, field: "w" }] }],
    ["a list that it can write", f([NUM, list(NUM, false)]), table(NUM, STR), { arity: 2, key: { arg: 0 }, writes: [{ arg: 1 }] }],
    ["no argument that tells calls apart", f([list(NUM, true)]), STR, {}],
    ["no argument", f([]), STR, { arity: 0 }],
    ["a function that gives nothing", f([NUM], { k: "void" }), NUM, { drops: true }],
    ["a rest list decides nothing, and it gets any number of arguments", f([list(NUM, true)], STR, { rest: true }), STR, { arity: null }],
    ["a function or undefined", { k: "option", some: f([NUM]), none: "undef" }, { k: "option", some: table(NUM, STR), none: "undef" }, { key: { arg: 0 }, optional: true }],
  ] as const)("%s", (_, type, held, more) => {
    const entry = entryOf(type)
    expect([entry.refused, entry.params, entry.callbacks]).toEqual([null, [NUM, held], [{ ...plan, ...more }]])
  })

  it.each([
    ["a list of functions", list(f([NUM]), true)],
    ["a function that gives a function", f([NUM], f([NUM]))],
    ["a function or null", { k: "option", some: f([NUM]), none: "null" }],
  ] as const)("no table: %s", (_, type) => {
    expect(entryOf(type).refused).not.toBeNull()
  })
})
