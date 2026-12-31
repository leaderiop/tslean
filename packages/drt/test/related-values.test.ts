import { readFileSync } from "node:fs"
import { join } from "node:path"
import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import { UNKNOWN_TYPE, decodeTsirModule, programTypeTable, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { DEPTH_LIMIT, correlateAsked, correlateKeys, textWeight } from "../src/arbitrary.ts"
import type { Asked, KeyTie, LiteralPools } from "../src/arbitrary.ts"
import { caseArbitrary, functionSeed } from "../src/run.ts"
import { literalPools } from "../src/pools.ts"
import type { DrtFunction } from "../src/run.ts"

/* T-P6-696: values of one call that are related to each other and to what the source asks. Drawn one by one they meet in one case of some
 * hundred, so that the pr profile, 200 cases, missed 15 mistakes of `.reports/tsl/drt/mutation.json` that the nightly one finds. */

const plainObject = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x)
const STR: TsirType = { k: "str" }
const NUM: TsirType = { k: "num" }
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:u#${name}` }) as TsirType
const field = (name: string, type: TsirType, optional = false) => ({ name, type, optional })
const record = (name: string, ...fields: readonly object[]): object => ({ k: "record", id: `t:u#${name}`, name, exact: true, fields })
const codecOf = (...decls: readonly object[]) => valueCodec(typeTable(decls as readonly TsirTypeDecl[]))

const v = (name: string): object => ({ k: "var", ref: `l:${name}` })
const lit = (value: unknown): object => ({ k: "lit", value })
const asks = (of: string, name: string, value: unknown, more: object = {}): object => ({ k: "eq", l: { k: "field", obj: v(of), name }, r: lit(value), negate: false, ...more })
const and = (l: object, r: object): object => ({ k: "logic", op: "and", l, r })
const when = (cond: object, then: readonly object[], otherwise: readonly object[] = []): object => ({ k: "if", cond, then, else: otherwise })
const lib = (model: string, ...args: readonly object[]): object => ({ k: "libCall", model, receiver: null, args })
/** A module of one function `f` of `params`. */
const moduleOf = (body: readonly object[], types: readonly object[] = [], params: readonly TsirType[] = [STR]): TsirModule =>
  ({ path: "p.ts", constants: [], externals: [], assumptions: [], types, functions: [{ k: "function", id: "v:p.ts#f", name: "f", params: params.map((type, i) => ({ id: `l:p${i}`, name: `p${i}`, type })), result: NUM, body }] }) as unknown as TsirModule

describe("the literals that one branch asks of several fields of one value", () => {
  const together = (...body: readonly object[]): unknown => literalPools(moduleOf(body)).together
  const PAIR = [{ tag: "compare", op: "Gte" }, { tag: "compare", op: "" }]

  it("a question below another one, and what is left after it", () => {
    expect(together(when(asks("s", "tag", "compare"), [when(asks("s", "op", "Gte"), [])]))).toEqual(PAIR)
    expect(together(when(asks("s", "tag", "compare"), [when(asks("s", "op", "Gte"), []), when(asks("s", "op", "Eq"), [])]))).toEqual([...PAIR, { tag: "compare", op: "Eq" }])
  })
  it("two questions of one condition, at a statement, in a value and in a conditional", () => {
    const both = and(asks("s", "tag", "compare"), asks("s", "op", "Gte"))
    expect(together(when(both, []))).toEqual(PAIR)
    expect(together({ k: "return", value: both })).toEqual(PAIR)
    expect(together({ k: "return", value: { k: "cond", test: asks("s", "tag", "compare"), then: asks("s", "op", "Gte"), else: lit(false) } })).toBeUndefined()
    expect(together({ k: "return", value: { k: "cond", test: asks("s", "tag", "compare"), then: { k: "cond", test: asks("s", "op", "Gte"), then: lit(1), else: lit(2) }, else: lit(3) } })).toEqual(PAIR)
  })
  it("a number, compared as one", () => {
    const level = { k: "num", op: "eq", args: [{ k: "field", obj: v("s"), name: "level" }, lit(3)] }
    expect(together(when(asks("s", "tag", "a"), [when(level, [])]))).toEqual([{ tag: "a", level: 3 }])
  })
  it("not of two values, not below `else`, not of an unequal one, and not of one field twice", () => {
    expect(together(when(asks("s", "tag", "a"), [when(asks("t", "op", "b"), [])]))).toBeUndefined()
    expect(together(when(asks("s", "tag", "a"), [], [when(asks("s", "op", "b"), [])]))).toBeUndefined()
    expect(together(when(asks("s", "tag", "a", { negate: true }), [when(asks("s", "op", "b"), [])]))).toBeUndefined()
    expect(together(when(asks("s", "tag", "a"), [when(asks("s", "tag", "b"), [])]))).toBeUndefined()
  })
  it("1,000 questions in one condition, and a type that many places share", () => {
    const chain = Array.from({ length: 1_000 }).reduce<object>((l) => and(l, asks("s", "tag", "a")), asks("s", "op", "b"))
    expect(together({ k: "return", value: chain })).toEqual([{ op: "b", tag: "a" }, { op: "b", tag: "" }])
    // Written out this type would have 2^40 parts.
    const type = Array.from({ length: 40 }).reduce<object>((t) => ({ k: "tuple", elems: [t, t] }), STR)
    expect(together({ k: "return", value: { ...and(asks("s", "tag", "compare"), asks("s", "op", "Gte")), type } })).toEqual(PAIR)
  })

  it("the last eight of a long chain, so its cost does not grow with the square of it", () => {
    const pairs = together({ k: "return", value: Array.from({ length: 3_000 }, (_, i) => asks("s", `f${i}`, i)).reduce(and) }) as readonly Readonly<Record<string, number>>[]
    expect(pairs).toHaveLength(2_999)
    expect(pairs[2]).toEqual({ f0: 0, f1: 1, f2: 2, f3: 3 })
    expect(pairs.at(-1)).toEqual(Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`f${2_992 + i}`, 2_992 + i])))
  })

  const NODE = record("Node", field("tag", STR), field("op", STR), field("inner", { k: "option", some: ref("Node"), none: "undef" }, true))
  const codec = codecOf(NODE, record("Other", field("tag", STR), field("op", NUM)), { k: "enum", id: "t:u#Kind", name: "Kind", members: ["Gte", "Lt"] }, record("Closed", field("tag", STR), field("op", ref("Kind"))))
  const literals: LiteralPools = { together: [{ tag: "compare", op: "Gte" }, { tag: "compare", op: "" }] }
  const apply = (value: unknown, type: TsirType, holder = 0, pick = 0): unknown => correlateAsked([value], [type], codec, { fields: { holder, pick }, number: null }, literals)[0]

  it("are written into the outermost record that takes them, or into any", () => {
    const deep = { tag: "x", op: "y", inner: { tag: "z", op: "w" } }
    expect(apply(deep, ref("Node"))).toEqual({ tag: "compare", op: "Gte", inner: { tag: "z", op: "w" } })
    expect(apply(deep, ref("Node"), 7)).toEqual({ tag: "x", op: "y", inner: { tag: "compare", op: "Gte" } })
    expect(apply(deep, ref("Node"), 3, 1)).toEqual({ tag: "compare", op: "", inner: { tag: "z", op: "w" } })
    expect(deep.tag).toBe("x")
  })
  it("only where the type of each field has the literal", () => {
    expect(apply({ tag: "x", op: 1 }, ref("Other"))).toEqual({ tag: "x", op: 1 })
    expect(apply({ tag: "x", op: "Lt" }, ref("Closed"))).toEqual({ tag: "compare", op: "Gte" })
    expect(apply({ tag: "x", op: "Lt" }, ref("Closed"), 0, 1)).toEqual({ tag: "x", op: "Lt" })
  })
})

describe("one number that is not finite beside the others", () => {
  const asked = (target: number, value = Infinity): Asked => ({ fields: null, number: { target, value } })
  const codec = codecOf()
  it("where the module asks for that and the case has two numbers", () => {
    expect(correlateAsked([1, 2], [NUM, NUM], codec, asked(1), { asksFinite: true })).toEqual([1, Infinity])
    expect(correlateAsked([1, 2], [NUM, NUM], codec, asked(2, Number.NaN), { asksFinite: true })).toEqual([Number.NaN, 2])
    expect(correlateAsked([1, 2], [NUM, NUM], codec, asked(1), {})).toEqual([1, 2])
    expect(correlateAsked([1], [NUM], codec, asked(0), { asksFinite: true })).toEqual([1])
  })
  const asksIt = (model: string, type: TsirType, arg: TsirType = NUM): boolean | undefined =>
    literalPools(moduleOf([{ k: "return", value: { ...lib(`lib:es/${model}`, { ...v("p0"), type: arg }), type } }], [], [arg])).asksFinite
  const BOOL: TsirType = { k: "bool" }
  it.each(["NumberConstructor#isFinite", "NumberConstructor#isNaN", "NumberConstructor#isInteger", "NumberConstructor#isSafeInteger", "globalThis#isNaN", "globalThis#isFinite"])("%s asks for it", (model) => {
    expect(asksIt(model, BOOL)).toBe(true)
  })
  it("a member that answers with a number, one of another object, and a question about a text do not", () => {
    expect(asksIt("NumberConstructor#parseInt", NUM)).toBeUndefined()
    expect(asksIt("Array#prototype.includes", BOOL)).toBeUndefined()
    expect(asksIt("NumberConstructor#isFinite", BOOL, STR)).toBeUndefined()
  })
})

describe("the texts of a string that is read as JSON", () => {
  const read = (type: TsirType, ...types: readonly object[]): readonly string[] | undefined =>
    literalPools(moduleOf([{ k: "let", id: "l:x", init: { k: "assumeCast", arg: { ...lib("lib:es/JSON#parse", v("p0")), type }, to: type, type } }], types)).params?.["v:p.ts#f"]?.[0]?.texts
  it("one of each kind where no type says what it is", () => {
    const value = literalPools(moduleOf([{ k: "return", value: { ...lib("lib:es/JSON#parse", v("p0")), type: UNKNOWN_TYPE } }]))
    expect(value.params?.["v:p.ts#f"]?.[0]?.texts).toEqual(['""', "0", "[]", "[null]", "null", "true", "{}", '{"a":null}'].sort())
  })
  it("a record: each field in each form, the others plain", () => {
    const S = record("S", field("n", { k: "option", some: NUM, none: "null" }), field("t", STR), field("b", { k: "bool" }, true))
    expect(read(ref("S"), S)).toEqual(['{"n":0,"t":"a","b":true}', '{"n":1,"t":"","b":true}', '{"n":1,"t":"a","b":false}', '{"n":1,"t":"a","b":true}', '{"n":1,"t":"a"}', '{"n":null,"t":"a","b":true}'])
  })
  it("a list, a name of an enum, an alias, and none of a type that JSON has not", () => {
    expect(read({ k: "array", elem: STR, readonly: true })).toEqual(['["a"]', "[]"])
    expect(read(ref("E"), { k: "enum", id: "t:u#E", name: "E", members: ["x", "y"] })).toEqual(['"x"', '"y"'])
    expect(read(ref("A"), { k: "alias", id: "t:u#A", name: "A", target: NUM })).toEqual(["0", "1"])
    expect(read({ k: "option", some: NUM, none: "undef" })).toEqual(["0", "1"])
    expect(read({ k: "map", key: STR, value: NUM })).toBeUndefined()
    expect(read(ref("R"), record("R", field("m", { k: "map", key: STR, value: NUM })))).toBeUndefined()
  })
  it("a type within itself ends, and a wide one gives a bounded number", () => {
    expect(read(ref("L"), record("L", field("next", { k: "option", some: ref("L"), none: "null" })))?.length).toBeLessThanOrEqual(12)
    expect(read(ref("W"), record("W", ...Array.from({ length: 40 }, (_, i) => field(`f${i}`, NUM))))).toHaveLength(12)
  })
  it("a string that no parameter is has none", () => {
    expect(literalPools(moduleOf([{ k: "return", value: { ...lib("lib:es/JSON#parse", v("other")), type: UNKNOWN_TYPE } }])).params).toEqual({})
    expect(literalPools(moduleOf([{ k: "return", value: { ...lib("lib:es/JSON#stringify", v("p0")), type: STR } }])).params).toEqual({})
  })
  it("are drawn as often as said, and random texts too", () => {
    const fn = { key: "v:p.ts#f", module: "p.ts", params: [STR] } as unknown as DrtFunction
    for (const [count, percent] of [[2, 8], [10, 40], [12, 40]] as const) {
      const texts = Array.from({ length: count }, (_, i) => `{"n":${i}}`)
      const drawn = fc.sample(caseArbitrary(fn, codecOf(), { params: { "v:p.ts#f": [{ texts }] } }), { seed: 1, numRuns: 4000 }).map(([s]) => s as string)
      expect(textWeight(count)).toBe(percent)
      expect(Math.abs(drawn.filter((s) => texts.includes(s)).length / 40 - percent)).toBeLessThan(2.5)
    }
  })
})

describe("a key of the object becomes a literal of the module, and a string asks for it", () => {
  const pools: LiteralPools = { strings: [".", "*", "name"], numbers: [7], compared: ["*"], fields: {}, params: {} }
  const read = (over: Partial<KeyTie>): KeyTie => ({ target: 0, holder: 0, picks: [0], end: "key", pick: 0, again: false, ...over })
  const of = (value: unknown, r: KeyTie, literals = pools): unknown => correlateKeys([value, "zz"], [UNKNOWN_TYPE, STR], codecOf(), [r], literals)

  it("the key of an object if there is one, in its place among the others", () => {
    const [value, text] = of({ x: 1, a: { b: 2 }, y: 3 }, read({})) as [object, string]
    expect(value).toEqual({ x: 1, "*": { b: 2 }, y: 3 })
    expect(Object.keys(value)).toEqual(["x", "*", "y"])
    expect(text).toBe("*")
    expect(of({ x: 1, a: { b: 2 } }, read({ picks: [3] }))).toEqual([{ x: 1, "*": { b: 2 } }, "*"])
    expect(of({ x: 1, a: { b: 2 } }, read({ picks: [7] }))).toEqual([{ x: 1, "*": { b: 2 } }, "*"])
    expect(of({ x: 1, y: 0, a: { b: 2 } }, read({ picks: [3] }))).toEqual([{ "*": 1, y: 0, a: { b: 2 } }, "*"])
  })
  it("an object is put behind it where there is none, but not always", () => {
    expect(of({ x: 1 }, read({}))).toEqual([{ "*": { a: 1 } }, "*"])
    expect(of({ x: 1 }, read({ picks: [3] }))).toEqual([{ "*": 1 }, "*"])
    const [value] = of({ x: 1 }, read({}), { ...pools, compared: ["__proto__"] }) as [object]
    expect(Object.keys(value)).toEqual(["__proto__"])
    expect(Object.getPrototypeOf(value)).toBe(Object.prototype)
  })
  it("no object is put behind it where the value would be deeper than one is drawn", () => {
    const deep = Array.from({ length: DEPTH_LIMIT - 2 }).reduce<unknown>((x) => [x], 1)
    for (const [levels, wrapped] of [[deep, false], [[1], true]] as const) {
      const [value] = of({ x: levels }, read({})) as [{ readonly "*": unknown }]
      expect(plainObject(value["*"])).toBe(wrapped)
    }
  })
  it("a second literal behind it where the module has a separator", () => {
    expect(of({ a: { b: 2 } }, read({ picks: [0, 0] }))).toEqual([{ "*": { b: 2 } }, "*.*"])
    expect(of({ a: { b: 2 } }, read({ picks: [0, 3] }))).toEqual([{ "*": { b: 2 } }, "*"])
    expect(of({ a: { b: 2 } }, read({ picks: [0, 0] }), { ...pools, strings: [] })).toEqual([{ "*": { b: 2 } }, "*"])
  })
  it("a key that is there already stays, and a module that compares with no text changes none", () => {
    expect(of({ "*": 5, a: { b: 2 } }, read({}))).toEqual([{ "*": 5, a: { b: 2 } }, "*"])
    expect(of({ a: { b: 2 } }, read({}), { ...pools, compared: [] })).toEqual([{ a: { b: 2 } }, "a"])
  })
  it("the literal alone, one value of the object null in every other case", () => {
    expect(of({ a: 1, b: 2 }, read({ end: "alone" }))).toEqual([{ a: null, b: 2 }, "*"])
    expect(of({ a: 1, b: 2 }, read({ end: "alone", picks: [1] }))).toEqual([{ a: 1, b: 2 }, "*"])
  })
  it("a name that an object of the outermost one has not, and no literal", () => {
    const past = (value: unknown, picks: readonly number[], literals = pools): unknown => of(value, read({ end: "past", picks }), literals)
    expect(past({ x: 1, a: { b: 2 } }, [0])).toEqual([{ x: 1, a: { b: 2 } }, "a._"])
    expect(past({ x: 1, a: { b: { c: 3 } } }, [5, 0, 0])).toEqual([{ x: 1, a: { b: { c: 3 } } }, "a._"])
    expect(past({ x: 1 }, [0])).toEqual([{ x: 1 }, "x._"])
    expect(past({ a: { b: 2 } }, [0], { ...pools, strings: [] })).toEqual([{ a: { b: 2 } }, "a_"])
  })
  it("is the last read of the case, and those before it stay", () => {
    const strings: TsirType = { k: "array", elem: STR, readonly: true }
    const both = (...reads: readonly KeyTie[]): unknown => correlateKeys([{ a: { b: 2 } }, ["p", "q"]], [UNKNOWN_TYPE, strings], codecOf(), reads, pools)[1]
    expect(both(read({}), read({ end: "own", target: 1 }))).toEqual(["*", "q"])
    expect(both(read({ end: "own", target: 1 }), read({}))).toEqual(["*", "a"])
  })
})

/** The seed of `ts-lean drt`. */
const DEFAULT_SEED = 0x5eed4050
/** What a case must hold for a mistake of the corpus to show in it. */
describe("200 cases hold what each of these mistakes needs, with nearly every seed of 24 and with that of the gate", () => {
  const DIR = join(import.meta.dirname, "../../../fixtures/golden/tsir")
  const { schemaVersion } = JSON.parse(readFileSync(join(DIR, "manifest.json"), "utf8")) as { schemaVersion: string }
  const modules = ["field-path-project", "json-parse", "number-guard-erasure", "predicate-tree"].map((name) => decodeTsirModule(schemaVersion, JSON.parse(readFileSync(join(DIR, `apps__${name}.tsir.json`), "utf8"))))
  const codec = valueCodec(programTypeTable(modules))
  /** No spec gives the whole object away, which would end the function before its question. */
  const isOpen = (specs: readonly string[]): boolean => !specs.includes("**")
  const exact = (x: number): boolean => !Number.isFinite(x) || Number.isInteger(x)
  type Node = { readonly tag: string; readonly op: string; readonly bound: number }
  const NEEDS: readonly (readonly [string, string, (...args: never[]) => boolean])[] = [
    ["the object behind the key * is asked for by *", "apps/field-path-project.ts#project", (data: Record<string, unknown>, specs: readonly string[]) => isOpen(specs) && specs.includes("*") && plainObject(data["*"]) && Object.keys(data["*"]).length > 0],
    ["the key ** is asked for by a path, and nothing else gives it", "apps/field-path-project.ts#project", (data: Record<string, unknown>, specs: readonly string[]) => isOpen(specs) && !specs.includes("*") && Object.hasOwn(data, "**") && specs.some((s) => s === "**.*" || s === "**.**")],
    ["a path past an object, and no literal asked for", "apps/field-path-project.ts#project", (data: Record<string, unknown>, specs: readonly string[]) => specs.every((s) => s !== "" && !s.includes("*")) && specs.some((s) => {
      const [first, ...rest] = s.split(".")
      return rest.length > 0 && plainObject(data[first!]) && specs.every((other) => other === s || other.split(".")[0] !== first) && !Object.hasOwn(data[first!] as object, rest[0]!)
    })],
    ["a null beside a *", "apps/field-path-project.ts#project", (data: Record<string, unknown>, specs: readonly string[]) => isOpen(specs) && specs.includes("*") && Object.entries(data).some(([key, x]) => x === null && !specs.some((s) => s.split(".")[0] === key))],
    ["the text null", "apps/json-parse.ts#entryCount", (text: string) => text.trim() === "null"],
    ["a score that is null", "apps/json-parse.ts#scoreOf", (text: string) => /^\s*\{\s*"score"\s*:\s*null\s*\}\s*$/.test(text)],
    ["an infinite value above a finite bound", "apps/number-guard-erasure.ts#isBoundedValue", (value: number, bound: number) => value === Infinity && Number.isInteger(bound)],
    ["a Gte whose two numbers differ", "apps/predicate-tree.ts#evalTreeDirect", ({ tag, op, bound }: Node, x: number) => tag === "compare" && op === "Gte" && exact(bound) && exact(x) && (bound < x || bound > x)],
  ]
  it.each(NEEDS)("%s", (_, name, holds) => {
    const module = modules.find((m) => name.startsWith(`${m.path}#`))!
    const key = `v:${name}`
    const params = module.functions.find((f) => f.id === key)!.params.map((p) => p.type)
    const drawn = caseArbitrary({ key, module: module.path, params } as unknown as DrtFunction, codec, literalPools(module, codec.types))
    const counts = Array.from({ length: 24 }, (_, i) => fc.sample(drawn, { seed: functionSeed(i === 0 ? DEFAULT_SEED : i, key), numRuns: 200 }).filter((args) => (holds as (...xs: unknown[]) => boolean)(...args)).length)
    expect(counts.filter((count) => count === 0).length, counts.join(" ")).toBeLessThanOrEqual(3)
    expect(counts[0]).toBeGreaterThan(0)
  })
})
