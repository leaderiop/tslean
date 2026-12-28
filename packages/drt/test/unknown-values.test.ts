import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import { UNKNOWN_TYPE, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { arbitraryFor, argumentsArbitrary, correlate, correlateKeys } from "../src/arbitrary.ts"
import type { KeyTie, LiteralPools, Tie } from "../src/arbitrary.ts"

/* T-P6-412: the generator of a value typed `unknown`: every kind of value a caller may pass and the wire can carry, as trees, with
 * strings of the same case that name its keys, and its values met by the other `unknown`s of the case. A fixed seed (PROTOCOL §11.5). */

const SEED = 20261227
const RUNS = 1500
const STR: TsirType = { k: "str" }
const NUM: TsirType = { k: "num" }
const LIST: TsirType = { k: "array", elem: UNKNOWN_TYPE, readonly: true } as TsirType
const DICTIONARY: TsirType = { k: "map", key: STR, value: UNKNOWN_TYPE, plain: true } as TsirType
const codec = valueCodec(typeTable(new Map() as never))
const pools: LiteralPools = { strings: [".", "*", "name"], numbers: [7], compared: ["*"], fields: {}, params: {} }

const plain = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v)

/** Every value in `v`, itself included. */
const within = (v: unknown): readonly unknown[] => [v, ...(v !== null && typeof v === "object" ? Object.values(v).flatMap(within) : [])]

const KINDS: readonly (readonly [string, (v: unknown) => boolean])[] = [
  ["undefined", (v) => v === undefined],
  ["null", (v) => v === null],
  ["true", (v) => v === true],
  ["false", (v) => v === false],
  ["an integer", (v) => Number.isInteger(v)],
  ["-0", (v) => Object.is(v, -0)],
  ["a fraction", (v) => typeof v === "number" && Number.isFinite(v) && !Number.isInteger(v)],
  ["NaN", (v) => Number.isNaN(v)],
  ["Infinity", (v) => v === Infinity],
  ["-Infinity", (v) => v === -Infinity],
  ["a string", (v) => typeof v === "string"],
  ["a literal of the module", (v) => v === "name" || v === 7],
  ["an empty list", (v) => Array.isArray(v) && v.length === 0],
  ["a list in a list", (v) => Array.isArray(v) && v.some(Array.isArray)],
  ["an object in a list", (v) => Array.isArray(v) && v.some(plain)],
  ["an empty object", (v) => plain(v) && Object.keys(v).length === 0],
  ["an object in an object", (v) => plain(v) && Object.values(v).some(plain)],
  ["a list in an object", (v) => plain(v) && Object.values(v).some(Array.isArray)],
  ["an own key that holds undefined", (v) => plain(v) && Object.values(v).includes(undefined)],
  ...["__proto__", "constructor", "toString", "0", "10", "name"].map((k) => [`the own key ${k}`, (v: unknown) => plain(v) && Object.hasOwn(v, k)] as const),
  ["several keys", (v) => plain(v) && Object.keys(v).length > 2],
]

describe("the generator of a value typed `unknown` (T-P6-412)", () => {
  it.each([["alone", UNKNOWN_TYPE], ["in a list", LIST], ["in a dictionary", DICTIONARY]] as const)("%s: draws every kind of value, each one a value of the type", (_name, type) => {
    const samples = fc.sample(arbitraryFor(type, codec, { literals: pools }), { seed: SEED, numRuns: RUNS })
    const all = samples.flatMap(within)
    expect(KINDS.filter(([, is]) => !all.some(is)).map(([kind]) => kind)).toEqual([])
    for (const v of samples) {
      const encoded = codec.encode(v, type)
      expect(codec.inhabits(encoded, type)).toBeNull()
      expect(codec.encode(codec.decode(encoded, type), type)).toEqual(encoded)
    }
  })

  it("a dictionary has the same keys: short names that two draws share, and the names of the module", () => {
    const keys = fc.sample(arbitraryFor(DICTIONARY, codec, { literals: pools }), { seed: SEED, numRuns: RUNS }).flatMap((v) => Object.keys(v as object))
    expect(keys.filter((k) => ["a", "b", "id"].includes(k)).length / keys.length).toBeGreaterThan(0.25)
    expect(keys.filter((k) => ["name", "*", "."].includes(k)).length / keys.length).toBeGreaterThan(0.1)
  })

  it("is nested on both sides of a small bound, and bounded", () => {
    const depth = (v: unknown): number => (v !== null && typeof v === "object" ? 1 + Math.max(0, ...Object.values(v).map(depth)) : 0)
    const depths = new Set(fc.sample(arbitraryFor(UNKNOWN_TYPE, codec), { seed: SEED, numRuns: RUNS }).map(depth))
    expect([...depths].sort()).toEqual([0, 1, 2, 3, 4])
  })

  it("no case holds one object twice, across the arguments too", () => {
    for (const args of fc.sample(argumentsArbitrary([UNKNOWN_TYPE, UNKNOWN_TYPE, STR], codec, { literals: pools }), { seed: SEED, numRuns: RUNS })) {
      const objects = args.flatMap(within).filter((v) => v !== null && typeof v === "object")
      expect(new Set(objects).size).toBe(objects.length)
    }
  })

  it("most reads by a string of the case find their key", () => {
    const reads = (literals: LiteralPools | undefined, path: (s: string) => readonly string[]): number => {
      const cases = fc.sample(argumentsArbitrary([UNKNOWN_TYPE, STR], codec, literals === undefined ? {} : { literals }), { seed: SEED, numRuns: RUNS }).filter(([v]) => plain(v) && Object.keys(v).length > 0)
      const found = cases.filter(([v, s]) => plain(v) && Object.hasOwn(v, path(s as string)[0]!))
      return found.length / cases.length
    }
    expect(reads(undefined, (s) => [s])).toBeGreaterThan(0.5)
    expect(reads(pools, (s) => s.split("."))).toBeGreaterThan(0.5)
  })

  /** A type that holds another at one place: the value typed `unknown`, or the string that names a key of it. */
  const HOLDERS: readonly (readonly [string, (held: TsirType) => readonly [TsirType, readonly object[]]])[] = [
    ["a field of a record", (held) => [ref("R"), [record("R", held)]]],
    ["a variant of a union", (held) => [ref("U"), [{ k: "union", id: "t:u#U", name: "U", tagField: "tag", variants: [{ tag: "only", record: "t:u#R" }] }, record("R", held)]]],
    ["a tuple", (held) => [{ k: "tuple", elems: [NUM, held], readonly: true }, []]],
    ["a list", (held) => [{ k: "array", elem: held, readonly: true }, []]],
    ["an optional", (held) => [{ k: "option", some: held, none: "undef" }, []]],
    ["a dictionary", (held) => [{ k: "map", key: STR, value: held, plain: true } as TsirType, []]],
    ["an alias", (held) => [ref("A"), [{ k: "alias", id: "t:u#A", name: "A", target: held }]]],
    ["the record of a union of a primitive and it", (held) => [ref("T"), [{ k: "typeofUnion", id: "t:u#T", name: "T", members: [NUM, ref("R")] }, record("R", held)]]],
  ]
  const ref = (name: string): TsirType => ({ k: "ref", decl: `t:u#${name}` }) as TsirType
  const record = (name: string, held: TsirType): object => ({ k: "record", id: `t:u#${name}`, name, exact: true, fields: [{ name: "held", type: held, optional: false }] })

  it.each(HOLDERS)("a string names a key also where one of the two stands in %s (T-P6-448)", (_name, holding) => {
    const named = (inner: TsirType, params: (holder: TsirType) => readonly TsirType[]): number => {
      const [type, decls] = holding(inner)
      const own = valueCodec(typeTable(decls as unknown as readonly TsirTypeDecl[]))
      const cases = fc.sample(argumentsArbitrary(params(type), own), { seed: SEED, numRuns: RUNS }).map((args) => args.flatMap(within))
      const both = cases.map((all) => ({ keys: new Set(all.filter(plain).flatMap(Object.keys).filter((key) => key !== "held" && key !== "tag")), strings: all.filter((v) => typeof v === "string") })).filter(({ keys, strings }) => keys.size > 0 && strings.length > 0)
      return both.filter(({ keys, strings }) => strings.some((s) => keys.has(s))).length / both.length
    }
    const rates = [named(UNKNOWN_TYPE, (holder) => [holder, STR]), named(STR, (holder) => [UNKNOWN_TYPE, holder])]
    // At most 0.12 where the holder is not looked into; each place has 0.24 or more.
    expect(Math.min(...rates)).toBeGreaterThan(0.2)
  })

  it("a list and a value of one case meet: `xs.includes(x)` is true now and then", () => {
    const lists = fc.sample(argumentsArbitrary([UNKNOWN_TYPE, UNKNOWN_TYPE], codec), { seed: SEED, numRuns: RUNS }).filter(([xs]) => Array.isArray(xs) && xs.some((e) => e === null || typeof e !== "object"))
    expect(lists.filter(([xs, x]) => (xs as readonly unknown[]).includes(x)).length / lists.length).toBeGreaterThan(0.1)
  })

  it.each<readonly [string, (xs: readonly unknown[], x: unknown) => boolean]>([
    ["NaN is in the list", (xs, x) => Number.isNaN(x) && xs.includes(x)],
    ["undefined, and only null in the list", (xs, x) => x === undefined && xs.includes(null) && !xs.includes(undefined)],
    ["null, and only undefined in the list", (xs, x) => x === null && xs.includes(undefined) && !xs.includes(null)],
    ["a number in the list, and its text asked for", (xs, x) => typeof x === "string" && !xs.includes(x) && xs.some((e) => typeof e === "number" && String(e) === x)],
  ])("a list and a value that a wrong comparison confuses: %s", (_name, is) => {
    const cases = fc.sample(argumentsArbitrary([UNKNOWN_TYPE, UNKNOWN_TYPE], codec), { seed: SEED, numRuns: 5800 })
    expect(cases.filter(([xs, x]) => Array.isArray(xs) && is(xs, x)).length).toBeGreaterThan(3)
  })
})

describe("a string of the case becomes a way into one of its values", () => {
  const read = (over: Partial<KeyTie>): KeyTie => ({ target: 0, holder: 0, picks: [0, 0, 0], end: "own", pick: 0, again: false, ...over })
  const VALUE = { a: { b: { c: 1 } }, d: 2 }
  const of = (r: KeyTie, literals?: LiteralPools, value: unknown = VALUE): unknown => correlateKeys([value, "zz"], [UNKNOWN_TYPE, STR], codec, [r], literals)[1]

  it("a path where the module has a separator, one name where it has none", () => {
    expect(of(read({}), pools)).toBe("a.b.c")
    expect(of(read({ picks: [0, 0] }), pools)).toBe("a.b")
    expect(of(read({ picks: [1, 0] }), pools)).toBe("d")
    expect(of(read({}))).toBe("a")
    // The mark a module compares with is no separator.
    expect(of(read({}), { ...pools, strings: ["*"] })).toBe("a")
    // Nor is a mark outside ASCII, such as the end marker of a prefix search.
    expect(of(read({}), { ...pools, strings: ["\uffff"] })).toBe("a")
  })

  it("the last name: there, not there, or a literal the module compares with", () => {
    expect(of(read({ end: "missing" }), pools)).toBe("a.b.c_")
    expect(of(read({ end: "literal" }), pools)).toBe("a.b.*")
    expect(of(read({ end: "literal", picks: [1] }), pools)).toBe("d.*")
    expect(of(read({ end: "literal" }), { ...pools, strings: [] })).toBe("*")
    expect(of(read({ end: "literal" }), { ...pools, compared: [] })).toBe("a.b.c")
  })

  it("a name past the end of a way, where the module has a separator", () => {
    expect(of(read({ end: "missing", target: 1 }), pools)).toBe("a.b.c._")
    expect(of(read({ end: "missing", target: 1 }))).toBe("a_")
  })

  it("two strings that share the start of a way, the second with a literal at its end", () => {
    const strings: TsirType = { k: "array", elem: STR, readonly: true } as TsirType
    const both = (again: Partial<KeyTie>, literals = pools): unknown => correlateKeys([VALUE, ["p", "q"]], [UNKNOWN_TYPE, strings], codec, [read({}), read({ again: true, ...again })], literals)[1]
    expect(both({ pick: 0 })).toEqual(["a.b.c", "*"])
    expect(both({ pick: 1 })).toEqual(["a.b.c", "a.*"])
    expect(both({ pick: 2 })).toEqual(["a.b.c", "a.b.*"])
    // Without a literal, a way before it or a second string it is a read like any other.
    expect(both({}, { ...pools, compared: [] })).toEqual(["a.b.c", "q"])
    expect(of(read({ again: true }), pools)).toBe("a.b.c")
    expect(correlateKeys([VALUE, "zz"], [UNKNOWN_TYPE, STR], codec, [read({}), read({ again: true, picks: [1] })], pools)[1]).toBe("d")
  })

  it("starts at the outermost object, or at any", () => {
    expect(of(read({ holder: 7 }), pools)).toBe("b.c")
    expect(of(read({}), pools, [[], { x: 1 }])).toBe("x")
  })

  it("leaves the strings inside the value, and a case with no key", () => {
    expect(correlateKeys([{ a: "zz" }, "zz"], [UNKNOWN_TYPE, STR], codec, [read({ target: 1 })])).toEqual([{ a: "zz" }, "a"])
    expect(of(read({}), pools, [1, {}])).toBe("zz")
    expect(correlateKeys([VALUE], [UNKNOWN_TYPE], codec, [read({})])).toEqual([VALUE])
  })

  it("reaches the strings of a list and the keys of a dictionary, and changes no argument in place", () => {
    const args = [{ a: 1 }, ["p", "q"]]
    const strings: TsirType = { k: "array", elem: STR, readonly: true } as TsirType
    expect(correlateKeys(args, [DICTIONARY, strings], codec, [read({ target: 1 })])).toEqual([{ a: 1 }, ["p", "a"]])
    expect(args).toEqual([{ a: 1 }, ["p", "q"]])
  })
})

describe("ties of a value typed `unknown`", () => {
  const tie = (over: Partial<Tie>): Tie => ({ group: 0, target: 0, source: 0, delta: 0, all: false, ...over })
  it("a number in it is a position of a number, and a copy never shares an object", () => {
    // The groups in order of first mention: `unknown` (8 of 12 choices), then the numbers.
    expect(correlate([[1], 9], [UNKNOWN_TYPE, NUM], codec, [tie({ group: 8, target: 1, source: 1, all: false })])).toEqual([[1], 1])
    const [xs, x] = correlate([[{ a: 1 }], 5], [UNKNOWN_TYPE, UNKNOWN_TYPE], codec, [tie({ target: 4 })]) as [unknown[], unknown]
    expect(x).toEqual({ a: 1 })
    expect(x).not.toBe(xs[0])
  })

  it.each<readonly [unknown, 1 | -1, unknown]>([
    [null, 1, undefined], [undefined, -1, null], [true, 1, 1], [false, 1, 0], [false, -1, true], [7, 1, 8], [7, -1, "7"], [Number.NaN, -1, "NaN"], ["7", 1, 7], ["a", 1, "a"], [[1], 1, [1]],
  ])("a value next to %j (%i) is %j", (value, delta, expected) => {
    expect(correlate([[value], 5], [UNKNOWN_TYPE, UNKNOWN_TYPE], codec, [tie({ delta })])).toEqual([[value], expected])
  })

  it("a list keeps its elements while the other value can take the copy", () => {
    for (let target = 0; target < 12; target += 4) expect(correlate([[1, 2], 5], [UNKNOWN_TYPE, UNKNOWN_TYPE], codec, [tie({ target })])).toEqual([[1, 2], 1])
    // One tie of four may take any place, the list too.
    expect(correlate([[1], 5], [UNKNOWN_TYPE, UNKNOWN_TYPE], codec, [tie({ target: 3 })])).toEqual([1, 5])
  })
})
