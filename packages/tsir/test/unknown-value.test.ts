import { describe, expect, it } from "vitest"
import { UNKNOWN_TYPE, fromJson, toJson, typeTable, valueCodec } from "../src/index.ts"
import type { TslValue, TsirType, TsirTypeDecl } from "../src/index.ts"

/* T-P6-412: the tsl-value/0 form of a value typed `unknown` (EL-COMP-009 §1). A row for each kind of value a caller may pass, JSON or
 * not, in both directions; every kind the model holds only as `TsLean.Unknown.other` is refused by name. */

const HOLDER = "t:p.ts#Holder"
const decl = { k: "record", id: HOLDER, name: "Holder", exact: true, fields: [{ name: "value", type: UNKNOWN_TYPE, optional: false, readonly: true }, { name: "more", type: UNKNOWN_TYPE, optional: true, readonly: true }] } as unknown as TsirTypeDecl
const codec = valueCodec(typeTable(new Map([[HOLDER, decl]]) as never))

const own = (...entries: readonly (readonly [string, unknown])[]): unknown => Object.fromEntries(entries)

const ROWS: readonly (readonly [string, unknown, unknown])[] = [
  ["undefined", undefined, { undef: true }],
  ["null", null, { null: true }],
  ["a boolean", false, false],
  ["an integer", 3, { int: "3" }],
  ["-0", -0, { negZero: true }],
  ["a fraction", 0.5, { frac: "0.5" }],
  ["NaN", Number.NaN, "NaN"],
  ["Infinity", Infinity, "+Inf"],
  ["-Infinity", -Infinity, "-Inf"],
  ["a string", "a", "a"],
  ["a string spelled as a number", "NaN", { utf16: [78, 97, 78] }],
  ["a lone surrogate", "\uD800", { utf16: [0xd800] }],
  ["an empty list", [], { arr: [] }],
  ["a list in a list", [[undefined], null], { arr: [{ arr: [{ undef: true }] }, { null: true }] }],
  ["an empty object", {}, { map: [] }],
  ["an object in an object", { a: { b: [1] } }, { map: [["a", { map: [["b", { arr: [{ int: "1" }] }]] }]] }],
  ["an own key that holds undefined", { a: undefined }, { map: [["a", { undef: true }]] }],
  ["the key __proto__", own(["__proto__", { a: 1 }]), { map: [["__proto__", { map: [["a", { int: "1" }]] }]] }],
  ["the key constructor", { constructor: 1 }, { map: [["constructor", { int: "1" }]] }],
  ["index names first, ascending", own(["b", 1], ["10", 2], ["2", 3]), { map: [["2", { int: "3" }], ["10", { int: "2" }], ["b", { int: "1" }]] }],
  ["a key with a lone surrogate", { "\uDC00": 1 }, { map: [[{ utf16: [0xdc00] }, { int: "1" }]] }],
]

describe("a value typed `unknown` on the wire (T-P6-412)", () => {
  it.each(ROWS)("%s: encoded, checked and decoded", (_name, value, json) => {
    const encoded = codec.encode(value, UNKNOWN_TYPE)
    expect(toJson(encoded)).toEqual(json)
    expect(codec.inhabits(encoded, UNKNOWN_TYPE)).toBeNull()
    expect(codec.outside(encoded, UNKNOWN_TYPE)).toBeNull()
    const back = codec.decode(fromJson(json), UNKNOWN_TYPE)
    expect(back).toStrictEqual(value)
    if (typeof value === "number") expect(Object.is(back, value)).toBe(true)
    if (value !== null && typeof value === "object") {
      expect(Object.getPrototypeOf(back)).toBe(Object.getPrototypeOf(value))
      expect(Object.keys(back as object)).toEqual(Object.keys(value))
    }
  })

  it.each<readonly [string, unknown, string]>([
    ["a function", () => 1, "a function"],
    ["a symbol", Symbol("s"), "a symbol"],
    ["a bigint", 5n, "a bigint"],
    ["a Date", new Date(0), "an instance of Date"],
    ["a Map", new Map([["a", 1]]), "an instance of Map"],
    ["a Set", new Set([1]), "an instance of Set"],
    ["a class instance", new (class Point { x = 1 })(), "an instance of Point"],
    ["an object without a prototype", Object.create(null), "an object without a prototype"],
    ["one with a member on its prototype", Object.create({ x: 1 }), "an object with another prototype"],
    ["an instance of an unnamed class", new (class {})(), "an instance of an anonymous class"],
  ])("%s has no form: refused by name, inside a list and an object too", (_name, value, what) => {
    const reason = `${what} typed \`unknown\` has no tsl-value/0 encoding: the model keeps only its \`typeof\` (\`TsLean.Unknown.other\`, EL-COMP-009 §1)`
    expect(codec.encodeAt(value, UNKNOWN_TYPE)).toEqual({ ok: false, path: "$", reason })
    expect(codec.encodeAt([0, value], UNKNOWN_TYPE)).toEqual({ ok: false, path: "$[1]", reason })
    expect(codec.encodeAt({ a: value }, UNKNOWN_TYPE)).toEqual({ ok: false, path: "$[0].value", reason })
  })

  it("an object that holds itself is refused, one that is there twice is written twice", () => {
    const loop: unknown[] = []
    loop.push(loop)
    expect(codec.encodeAt(loop, UNKNOWN_TYPE)).toEqual({ ok: false, path: "$[0]", reason: "a cyclic value has no tsl-value/0 encoding" })
    const one = { a: 1 }
    const back = codec.decode(codec.encode([one, one], UNKNOWN_TYPE), UNKNOWN_TYPE) as readonly unknown[]
    expect(back).toEqual([one, one])
    expect(back[0]).not.toBe(back[1])
  })

  it.each<readonly [string, unknown, string]>([
    ["a record", { rec: [["a", true]] }, "$: expected a value typed `unknown`, got rec"],
    ["a Set", { arr: [{ set: ["a"] }] }, "$[0]: expected a value typed `unknown`, got set"],
    ["a variant", { map: [["a", { variant: ["A", true] }]] }, "$[0].value: expected a value typed `unknown`, got variant"],
    ["a key that is a number", { map: [[{ int: "1" }, true]] }, "$[0]: a key of kind str, got int"],
    ["a key that is there twice", { map: [["a", true], ["a", true]] }, "$[1]: distinct keys (SameValueZero), got a key twice"],
    ["keys in another order", { map: [["a", true], ["1", true]] }, '$[0]: the own keys of a plain object in [[OwnPropertyKeys]] order (array-index names first, ascending), got ["a","1"]'],
  ])("%s is no value typed `unknown`", (_name, json, reason) => {
    expect(codec.inhabits(fromJson(json), UNKNOWN_TYPE)).toBe(reason)
    expect(() => codec.decode(fromJson(json), UNKNOWN_TYPE)).toThrow()
  })

  it("has a form of its own at every position, and any other opaque or library type stays raw", () => {
    const unknown = { form: { k: "unknown" } }
    expect(codec.form(UNKNOWN_TYPE)).toEqual(unknown)
    expect(codec.form({ k: "array", elem: UNKNOWN_TYPE } as TsirType)).toEqual({ form: { k: "list", elem: { k: "unknown" } } })
    expect(codec.form({ k: "opaque", origin: { k: "lib", name: "es/Error" } } as TsirType)).toEqual({ form: { k: "raw" } })
    const ref = { k: "ref", decl: HOLDER } as unknown as TsirType
    const value: TslValue = codec.encode({ value: { a: null } }, ref)
    expect(toJson(value)).toEqual({ rec: [["value", { map: [["a", { null: true }]] }]] })
    expect(codec.decode(value, ref)).toStrictEqual({ value: { a: null } })
    expect(codec.encodeAt({ value: 1, more: 5n }, ref)).toMatchObject({ ok: false, path: "$.more" })
  })
})
