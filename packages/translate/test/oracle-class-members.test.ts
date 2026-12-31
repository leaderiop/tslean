import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { EFFECT_MODEL, NEVER_MODEL } from "../src/types.ts"
import { DEFAULT_LEAN_ROOT } from "../src/lean-names.ts"

/* T-P6-49, T-P6-610: the oracle entry of a class member (`Class.constructor`, a method, a get accessor, a static: the front end
 * names each `Class.member`, T-P6-09). Node reaches a member through its class, so the constructor and a static are exported as
 * the class is. A method and an accessor need an object: their entry over a given record is not exported, and a second one, which
 * makes the object with the constructor, is. */

const path = "apps/shapes.ts"
const span = { file: path, start: 0, end: 1, line: 1, column: 1 }
const NUM = { k: "num" }

/** `Effect<number>`. */
const EFFECT = { k: "lib", model: EFFECT_MODEL, args: [NUM, { k: "lib", model: NEVER_MODEL, args: [] }, { k: "lib", model: NEVER_MODEL, args: [] }] }
/** `Effect.succeed(1)`. */
const SUCCEED = { k: "libCall", model: "pkg:effect/Effect#succeed", receiver: null, form: null, span, type: EFFECT, args: [{ k: "lit", value: 1, type: { k: "lit", value: 1 }, span }] }
const X = { id: "l:x", name: "x", type: NUM }
const selfOf = (name: string) => ({ id: "l:self", name: "self", type: { k: "ref", decl: `t:${path}#${name}` } })
const fn = (name: string, exported: boolean, params: readonly object[] = [X], extra: { readonly writes?: readonly string[]; readonly throws?: object; readonly result?: object; readonly value?: object } = {}) => ({
  id: `v:${path}#${name}`, name, exported, typeParams: [], params, result: extra.result ?? NUM, throws: extra.throws ?? null,
  effects: { throws: extra.throws !== undefined, mutatesParams: extra.writes ?? [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null,
  body: [{ k: "return", value: extra.value ?? { k: "lit", value: 1, type: NUM, span } }], span, specs: null,
})

const module = (functions: readonly ReturnType<typeof fn>[]): TsirModule =>
  ({ path, types: ["Rect", "Bare", "Low", "Fail"].map((name) => ({ k: "record", id: `t:${path}#${name}`, name, fields: [{ name: "w", type: NUM, optional: false, readonly: true }], span }))
    .concat([{ k: "record", id: `t:${path}#Many`, name: "Many", fields: [["n", NUM], ["s", { k: "str" }], ["b", { k: "bool" }], ["in", { k: "array", elem: NUM, readonly: true }]].map(([name, type]) => ({ name: name as string, type: type as typeof NUM, optional: false, readonly: true })), span }]), externals: [], assumptions: [], constants: [], functions }) as unknown as TsirModule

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

  it("a constructor that takes an object of its class as `self`, and a static method that takes one by another name, need no object", () => {
    const table = translate([module([fn("Rect.constructor", true, [selfOf("Rect")]), fn("Rect.same", true, [{ ...selfOf("Rect"), id: "l:other", name: "other" }])])], { root: DEFAULT_LEAN_ROOT }).oracle
    expect(table.map((e) => [e.name, e.exported, e.made])).toEqual([["Rect.constructor", true, undefined], ["Rect.same", true, undefined]])
  })

  it("an external and the clock count for the entry, in the constructor and in the member", () => {
    const now = { k: "libCall", model: "lib:es/DateConstructor#now", receiver: null, form: "Date.now", args: [], type: NUM, span }
    const out = { k: "extCall", ext: "x:test#out", args: [], type: NUM, span }
    const entries = (made: object, member: object) => {
      const { oracle, files } = translate([module([fn("Rect.constructor", true, [X], made), fn("Rect.area", true, [selfOf("Rect")], member)])], { root: DEFAULT_LEAN_ROOT })
      const entry = oracle.find((e) => e.made !== undefined)!
      const text = Object.entries(files).find(([name]) => name.endsWith("Shapes/Oracle.lean"))![1]
      return [entry.refused, entry.reachesExternal, entry.readsClock ?? false, /onMade \S+ (\w+)/.exec(text)?.[1], [...text.matchAll(/fun self =>\s+TsLean\.Oracle\.observe \S+ \S+ (\w+)/g)].at(-1)?.[1], (text.match(/Clock\.epoch/g) ?? []).length]
    }
    expect(entries({}, {})).toEqual([null, false, false, "false", "false", 0])
    expect(entries({ value: out }, {})).toEqual([null, true, false, "true", "false", 0])
    expect(entries({}, { value: out })).toEqual([null, true, false, "false", "true", 0])
    // The entry of the constructor, and the one over a given record, have the clock too.
    expect(entries({ value: now }, {})).toEqual([null, false, true, "false", "false", 2])
    expect(entries({}, { value: now })).toEqual([null, false, true, "false", "false", 2])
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
      fn("Rect.constructor", true), fn("Rect.set", true, [selfOf("Rect"), X], { writes: ["l:x"] }), fn("Rect.run", true, [selfOf("Rect")], { result: EFFECT, value: SUCCEED }),
      fn("Fail.constructor", true, [X], { throws: selfOf("Low").type }), fn("Fail.area", true, [selfOf("Fail")], { throws: selfOf("Bare").type }), fn("Fail.low", true, [selfOf("Fail")]),
      fn("Rect.of", true, [selfOf("Bare")]),
    ])], { root: DEFAULT_LEAN_ROOT }).oracle.filter((e) => e.made !== undefined)
    expect(table.map((e) => [e.name, e.exported, e.refused, e.throws])).toEqual([
      ["Bare.area", true, "the model has no constructor of Bare, and the TSIR does not say that `new` gives its fields no value, so no object to call the member on", null],
      ["Fail.area", true, "the constructor and the member throw values of two types, and an answer has one", selfOf("Low").type],
      ["Fail.low", true, null, selfOf("Low").type],
      ["Low.area", true, "the constructor or the member writes an object that it is given, and the answer has no post-state for that", null],
      ["Rect.run", true, "the member gives an Effect, whose run is asked for a module function only", null],
      ["Rect.set", true, "the constructor or the member writes an object that it is given, and the answer has no post-state for that", null],
    ])
  })

  it("where `new` gives the fields no value, the entry takes a record of the class, with its keys in their order (T-P6-659)", () => {
    const held = module([fn("Many.area", true, [selfOf("Many"), X], { throws: selfOf("Low").type }), fn("Bare.area", true, [selfOf("Bare")])])
    const marked = { ...held, types: held.types.map((decl) => (decl.name === "Many" ? { ...decl, noConstruction: true } : decl)) } as unknown as TsirModule
    const { oracle, files } = translate([marked], { root: DEFAULT_LEAN_ROOT })
    const [bare, many] = oracle.filter((e) => e.made !== undefined)
    expect(many).toMatchObject({ made: { member: `v:${path}#Many.area`, args: 1, filled: ["n", "s", "b", "in"] }, exportName: "Many.area", exported: true, params: [selfOf("Many").type, NUM], throws: selfOf("Low").type, refused: null })
    expect([bare!.made!.filled, bare!.refused]).toEqual([undefined, expect.stringContaining("the TSIR does not say that `new` gives its fields no value")])
    const text = Object.entries(files).find(([name]) => name.endsWith("Shapes/Oracle.lean"))![1]
    expect(text).toMatch(/on an object whose fields are filled \(T-P6-659\)\. -\/\ndef \S+ : \S+\n  \| \[a0, a1\] => .*\n(?: +let .*\n){2} +pure \(TsLean\.Oracle\.observe \S+ (?!TsLean\.Oracle\.encEmpty)\S+ false \(\S+ x0 x1\)\)/)
    expect(text).not.toContain("onMade")
  })

  it("what the translator refuses, in the constructor or in the member, refuses the entry", () => {
    const refused = { value: { k: "var", ref: "l:nowhere", type: selfOf("Low").type, span } }
    const reason = (made: object, member: object) => translate([module([fn("Rect.constructor", true, [X], made), fn("Rect.area", true, [selfOf("Rect")], member)])], { root: DEFAULT_LEAN_ROOT }).oracle.find((e) => e.made !== undefined)!.refused
    expect([reason({}, {}), reason(refused, {}), reason({}, refused)]).toEqual([null, expect.stringContaining("the translator refused it"), expect.stringContaining("the translator refused it")])
  })
})

describe("a parameter that is a function (T-P6-610)", () => {
  const STR = { k: "str" }
  const RECT = selfOf("Rect").type
  const MANY = selfOf("Many").type
  const list = (elem: object, readonly: boolean) => ({ k: "array", elem, readonly })
  const f = (params: readonly object[], result: object = STR, more: object = {}) => ({ k: "fn", params, result, throws: null, ...more })
  const three = (answer: object) => ({ k: "tuple", elems: [answer, answer, answer, STR], readonly: true })
  const BIG = { k: "bigint" }
  const entryOf = (type: object) => translate([module([fn("run", true, [X, { id: "l:f", name: "f", type }])])], { root: DEFAULT_LEAN_ROOT }).oracle[0]!
  const plan = { param: 1, arity: 1, drops: false, optional: false, objects: false, writes: [] }

  it.each([
    ["it goes by every argument", f([list(NUM, true), STR, NUM]), three(STR), { arity: 3, takes: [list(NUM, true), STR, NUM], objects: true }],
    ["a field of a record, which the function can write", f([RECT], NUM), three(NUM), { takes: [RECT], objects: true, writes: [{ arg: 0, field: "w" }] }],
    ["a list that it can write", f([NUM, list(NUM, false)]), three(STR), { arity: 2, takes: [NUM, list(NUM, false)], objects: true, writes: [{ arg: 1 }] }],
    ["an argument with no codec decides nothing", f([BIG, NUM]), three(STR), { arity: 2, takes: [null, NUM] }],
    ["no argument that has a codec", f([BIG]), STR, { takes: null }],
    ["no argument", f([]), STR, { arity: 0, takes: null }],
    ["a function that gives nothing", f([NUM], { k: "void" }), NUM, { takes: null, drops: true }],
    ["a rest list, and any number of arguments", f([STR, list(NUM, true)], STR, { rest: true }), three(STR), { arity: null, takes: [STR, list(NUM, true)] }],
    ["the objects of a rest list", f([list(RECT, true)], STR, { rest: true }), three(STR), { arity: null, takes: [list(RECT, true)], objects: true }],
    ["the objects of a list before a rest list", f([list(NUM, true), list(NUM, true)], STR, { rest: true }), three(STR), { arity: null, takes: [list(NUM, true), list(NUM, true)], objects: true }],
    ["the fields of a record that are a number, a text or a boolean", f([MANY]), three(STR), { takes: [MANY], objects: true, writes: [{ arg: 0, field: "n" }, { arg: 0, field: "s" }, { arg: 0, field: "b" }] }],
    ["a function or undefined, of a number or undefined", { k: "option", some: f([{ k: "option", some: NUM, none: "undef" }]), none: "undef" }, { k: "option", some: three(STR), none: "undef" }, { takes: [{ k: "option", some: NUM, none: "undef" }], optional: true }],
  ] as const)("%s", (_, type, held, more) => {
    const entry = entryOf(type)
    expect([entry.refused, entry.params, entry.callbacks]).toEqual([null, [NUM, held], [{ ...plan, ...more }]])
  })

  it("no table: a function that an Effect function takes", () => {
    const entry = translate([module([fn("run", true, [{ id: "l:f", name: "f", type: f([NUM]) }], { result: EFFECT, value: SUCCEED })])], { root: DEFAULT_LEAN_ROOT }).oracle[0]!
    expect([entry.refused, entry.callbacks]).toEqual(["a function value cannot cross the oracle boundary", undefined])
  })

  it.each([
    ["a list of functions", list(f([NUM]), true)],
    ["a function that gives a function", f([NUM], f([NUM]))],
    ["a function or null", { k: "option", some: f([NUM]), none: "null" }],
  ] as const)("no table: %s", (_, type) => {
    expect(entryOf(type).refused).not.toBeNull()
  })
})
