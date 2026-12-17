import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { TSIR_0_13, TSIR_0_14, decodeTsirModule, decodeTsirProgram, toJson, typeTable, valueCodec } from "../src/index.ts"
import type { TsirType, TslValue } from "../src/index.ts"

/* T-P2-158: the TSIR `map` type carries `plain: true` when its value is a string-keyed plain object (`Record<string, V>`,
 * an index signature `{ [k: string]: V }`), and nothing for an ES `Map`. (1) The marker is a `tsir/0.14` key: a
 * `tsir/0.13` document carrying it is refused, and a plain object's key is a string in every version. (2) The value codec
 * encodes a plain object by its own enumerable string keys in [[OwnPropertyKeys]] order (ECMA-262 §10.1.11.1: array-index
 * names first, ascending, then the others in creation order) and decodes it back to a plain object; an ES `Map` keeps the
 * `Map` form. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const PLAIN: TsirType = { k: "map", key: STR, value: NUM, plain: true }
const MAP: TsirType = { k: "map", key: STR, value: NUM }
const codec = valueCodec(typeTable([]))

const sample = (): Record<string, unknown> => JSON.parse(readFileSync(new URL("sample.tsir.json", import.meta.url), "utf8")) as Record<string, unknown>

/** The committed sample with its `T12` alias (`Record`-like `map` of `str` to `num`) given `marker` and `key`. */
function sampleWith(version: string, key: TsirType = STR): Record<string, unknown> {
  const doc = sample()
  const modules = doc.modules as Array<{ types: Array<Record<string, unknown>> }>
  const alias = modules[0]!.types.find((t) => t.id === "t:src/sample.ts#T12")!
  expect(alias.target).toEqual(MAP)
  alias.target = { k: "map", key, value: NUM, plain: true }
  return { ...doc, schemaVersion: version }
}

describe("the plain-object marker is a tsir/0.14 key (T-P2-158)", () => {
  it("a tsir/0.14 document carries it, and it survives the decode", () => {
    const program = decodeTsirProgram(sampleWith(TSIR_0_14))
    const alias = program.modules[0]!.types.find((t) => t.id === "t:src/sample.ts#T12")
    expect(alias).toMatchObject({ k: "alias", target: PLAIN })
  })

  it("a tsir/0.13 document that carries it is refused, as a program and as a module", () => {
    expect(() => decodeTsirProgram(sampleWith(TSIR_0_13))).toThrow(/a tsir\/0\.13 document does not carry the plain-object marker on a `map` type \(tsir\/0\.14\)/)
    const module = (sampleWith(TSIR_0_13).modules as unknown[])[0]
    expect(() => decodeTsirModule(TSIR_0_13, module)).toThrow(/plain-object marker/)
    expect(decodeTsirModule(TSIR_0_14, module).types.find((t) => t.id === "t:src/sample.ts#T12")).toMatchObject({ target: PLAIN })
  })

  it("a plain object's key is a string: `str` or a string literal; a number key is refused in every version", () => {
    expect(() => decodeTsirProgram(sampleWith(TSIR_0_14, NUM))).toThrow(/a plain-object `map` type \(`plain: true`\) has a string key/)
    expect(() => decodeTsirProgram(sampleWith(TSIR_0_14, { k: "lit", value: 1 }))).toThrow(/has a string key/)
    expect(() => decodeTsirProgram(sampleWith(TSIR_0_14, { k: "lit", value: "a" }))).not.toThrow()
  })

  it("the marker is `true` or absent: `plain: false` is refused by the strict decode", () => {
    const doc = sampleWith(TSIR_0_14)
    const alias = (doc.modules as Array<{ types: Array<Record<string, unknown>> }>)[0]!.types.find((t) => t.id === "t:src/sample.ts#T12")!
    alias.target = { ...(alias.target as object), plain: false }
    expect(() => decodeTsirProgram(doc)).toThrow()
  })
})

const keysOf = (v: TslValue): unknown[] => (v.k === "map" ? v.entries.map(([k]) => (k.k === "str" ? k.value : k.k)) : [])

describe("the value codec: a plain object for a `plain` map, a `Map` otherwise (T-P2-158)", () => {
  it("encodes a plain object by its own keys in [[OwnPropertyKeys]] order (array-index names first, ascending)", () => {
    const o = { b: 1, 10: 2, a: 3, 2: 4, toString: 5, "01": 6, 4294967295: 7, 4294967294: 8 }
    const encoded = codec.encode(o, PLAIN)
    // `4294967295` (2³² − 1) and `01` are not array indices: they keep their creation order among the names.
    expect(keysOf(encoded)).toEqual(Object.keys(o))
    expect(keysOf(encoded)).toEqual(["2", "10", "4294967294", "b", "a", "toString", "01", "4294967295"])
    expect(toJson(codec.encode({ a: 1 }, PLAIN))).toEqual({ map: [["a", { int: "1" }]] })
  })

  it("decodes to a plain object whose prototype is `Object.prototype`, with every key an own data property (an own `__proto__` included)", () => {
    const encoded = codec.encode(Object.fromEntries([["__proto__", 1], ["constructor", 2], ["0", 3]]), PLAIN)
    expect(keysOf(encoded)).toEqual(["0", "__proto__", "constructor"])
    const decoded = codec.decode(encoded, PLAIN) as Record<string, number>
    expect(decoded).not.toBeInstanceOf(Map)
    expect(Object.getPrototypeOf(decoded)).toBe(Object.prototype)
    expect(Object.getOwnPropertyNames(decoded)).toEqual(["0", "__proto__", "constructor"])
    expect(decoded["__proto__"]).toBe(1)
    expect(decoded.constructor).toBe(2)
    // Round trip: decode then encode is the identity on a checked value.
    expect(toJson(codec.encode(decoded, PLAIN))).toEqual(toJson(encoded))
  })

  it("an ES `Map` keeps the `Map` form, in insertion order", () => {
    const m = new Map([["b", 1], ["10", 2], ["a", 3]])
    const encoded = codec.encode(m, MAP)
    expect(keysOf(encoded)).toEqual(["b", "10", "a"])
    expect(codec.decode(encoded, MAP)).toEqual(m)
    expect(codec.decode(encoded, MAP)).toBeInstanceOf(Map)
  })

  it("refuses a value of the other form: a `Map`, an array or a class instance for a plain object, a plain object for a `Map`", () => {
    expect(() => codec.encode(new Map([["a", 1]]), PLAIN)).toThrow(/expected a plain object/)
    expect(() => codec.encode([1], PLAIN)).toThrow(/expected a plain object/)
    expect(() => codec.encode(new (class Box { a = 1 })(), PLAIN)).toThrow(/expected a plain object/)
    expect(() => codec.encode(null, PLAIN)).toThrow(/expected a plain object/)
    expect(() => codec.encode({ a: 1 }, MAP)).toThrow(/expected a Map/)
    expect(codec.encode(Object.create(null) as object, PLAIN)).toEqual({ k: "map", entries: [] })
  })

  it("refuses a value outside the value type at its own path", () => {
    expect(() => codec.encode({ a: 1, b: "x" }, PLAIN)).toThrow(/expected a number/)
  })

  it("checks a plain object's entries: own keys in [[OwnPropertyKeys]] order, each once", () => {
    const entry = (k: string, n: number): readonly [TslValue, TslValue] => [{ k: "str", value: k }, { k: "int", digits: String(n) }]
    const ordered: TslValue = { k: "map", entries: [entry("1", 1), entry("b", 2), entry("a", 3)] }
    expect(() => codec.decode(ordered, PLAIN)).not.toThrow()
    // A `Map` has no key order to keep: the same entries out of the plain object's order are a `Map` value.
    const unordered: TslValue = { k: "map", entries: [entry("b", 2), entry("1", 1)] }
    expect(() => codec.decode(unordered, MAP)).not.toThrow()
    expect(() => codec.decode(unordered, PLAIN)).toThrow(/\[\[OwnPropertyKeys\]\] order/)
    const indices: TslValue = { k: "map", entries: [entry("10", 1), entry("2", 2)] }
    expect(() => codec.decode(indices, PLAIN)).toThrow(/\[\[OwnPropertyKeys\]\] order/)
    // Array indices are the canonical numerals up to 2³² − 2: `4294967295` and `01` are names, kept in creation order after
    // the indices, and an entry list that puts them first is out of order.
    const names: TslValue = { k: "map", entries: [entry("4294967294", 1), entry("b", 2), entry("4294967295", 3), entry("01", 4)] }
    expect(() => codec.decode(names, PLAIN)).not.toThrow()
    expect(() => codec.decode({ k: "map", entries: [entry("4294967295", 3), entry("4294967294", 1)] }, PLAIN)).toThrow(/\[\[OwnPropertyKeys\]\] order/)
    expect(() => codec.decode({ k: "map", entries: [entry("01", 4), entry("1", 1)] }, PLAIN)).toThrow(/\[\[OwnPropertyKeys\]\] order/)
    const twice: TslValue = { k: "map", entries: [entry("a", 1), entry("a", 2)] }
    expect(() => codec.decode(twice, PLAIN)).toThrow(/distinct keys/)
  })
})
