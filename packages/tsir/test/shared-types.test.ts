import { describe, expect, it } from "vitest"
import {
  SCHEMA_VERSION, SHARED_TYPE_MIN, asWritten, canonicalJson, closeSharedTypes, contentHash, decodeTsirModule, findNode, forEachNode, mentionsText, metAgain, moduleHash, openSharedTypes,
  declEdges, sharedTypeIdentity, sharedTypeName, someType, toCanonicalJson, typeKey, typeTable, valueCodec, writtenOf,
} from "../src/index.ts"
import type { TsirModule, TsirType, TsirTypeDecl, TypeId } from "../src/index.ts"

/** T-P6-382: a tuple or a function type that repeats a part is written once in the text of a program, and is one object in memory. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const tuple = (...elems: readonly TsirType[]): TsirType => ({ k: "tuple", elems, readonly: true })
const fn = (params: readonly TsirType[], result: TsirType, throws: TsirType | null = null): TsirType => ({ k: "fn", params, result, throws })
/** `levels` types, each a pair of the next one. */
const pairs = (levels: number, leaf: TsirType = NUM, of = (t: TsirType): TsirType => tuple(t, t)): TsirType => Array.from({ length: levels }).reduce<TsirType>((t) => of(t), leaf)
const span = (start: number) => ({ file: "a.ts", start, end: start + 5, line: start, column: 1 })
const record = (name: string, type: TsirType, start?: number): TsirTypeDecl => ({
  k: "record", id: `t:a.ts#${name}`, name, exact: true, fields: [{ name: "f", type, optional: false }], ...(start === undefined ? {} : { span: span(start) }),
}) as TsirTypeDecl
const moduleOf = (...types: readonly TsirTypeDecl[]): TsirModule => ({ path: "a.ts", types, functions: [], constants: [], externals: [], assumptions: [] })
const aliasesOf = (m: TsirModule) => m.types.flatMap((d) => (d.k === "alias" ? [d] : []))
const nodesIn = (value: unknown): number => {
  let nodes = 0
  forEachNode(JSON.parse(JSON.stringify(value)), () => void nodes++)
  return nodes
}

describe("which types are written once", () => {
  it("a pair of pairs from 16 nodes on: 15 keep their text", () => {
    expect(SHARED_TYPE_MIN).toBe(16)
    expect(sharedTypeName(pairs(3))).toBeUndefined()
    // 15 nodes, and the sixteenth.
    expect(sharedTypeName(tuple(pairs(2), pairs(2), NUM))).toMatch(/^Tuple-[0-9a-f]{12}$/)
    expect(sharedTypeName(pairs(4))).toMatch(/^Tuple-[0-9a-f]{12}$/)
    const small = moduleOf(record("R", pairs(3)))
    expect(closeSharedTypes(small)).toBe(small)
  })

  it("a type that repeats no part keeps its text, however large it is; a part without parts of its own is no repetition", () => {
    expect(sharedTypeName(tuple(...Array.from({ length: 40 }, () => NUM)))).toBeUndefined()
    const chain = Array.from({ length: 40 }).reduce<TsirType>((t, _, i) => tuple(t, i % 2 === 0 ? NUM : STR), NUM)
    expect(sharedTypeName(chain)).toBeUndefined()
    // The same chain, with one of its parts a second time.
    expect(sharedTypeName(tuple(chain, tuple(NUM, NUM), { k: "array", elem: tuple(NUM, NUM), readonly: true }))).toBeDefined()
  })

  it("function types, by their parameters, their result and their thrown type, and the repetition may be inside a list, an option, a map or a library type", () => {
    expect(sharedTypeName(pairs(4, NUM, (t) => fn([t], t)))).toMatch(/^Function-[0-9a-f]{12}$/)
    expect(sharedTypeName(pairs(4, NUM, (t) => fn([], t, t)))).toMatch(/^Function-/)
    const inside: readonly ((t: TsirType) => TsirType)[] = [
      (t) => tuple({ k: "array", elem: t, readonly: true }, { k: "option", some: t, none: "undef" }),
      (t) => tuple({ k: "map", key: STR, value: t }, { k: "set", elem: t }),
      (t) => tuple({ k: "lib", model: "pkg:effect/Effect#Effect", args: [t, STR] }, t),
    ]
    // A named level is one node of the next one, so it is not always the last level that has one.
    for (const of of inside) expect([1, 2, 3, 4].map((levels) => sharedTypeName(pairs(levels, NUM, of))).filter((name) => name !== undefined)).toContainEqual(expect.stringMatching(/^Tuple-/))
  })

  it("a library type with two arguments or more; one with a single argument grows by one node a level (T-P6-672)", () => {
    const lib = (...args: readonly TsirType[]): TsirType => ({ k: "lib", model: "pkg:effect/Result#Result", args })
    expect(sharedTypeName(pairs(3, NUM, (t) => lib(t, t)))).toBeUndefined()
    expect(sharedTypeName(pairs(4, NUM, (t) => lib(t, t)))).toMatch(/^Library-[0-9a-f]{12}$/)
    expect(sharedTypeName(pairs(3, NUM, (t) => lib(t, STR, t)))).toMatch(/^Library-/)
    expect(sharedTypeName(lib(tuple(pairs(3), pairs(3))))).toBeUndefined()
    // 16 nodes that repeat a part, below one argument.
    expect(sharedTypeName(lib(pairs(3)))).toBeUndefined()
    // Another library is another type.
    expect(typeKey(pairs(4, NUM, (t) => lib(t, t)))).not.toBe(typeKey(pairs(4, NUM, (t) => ({ k: "lib", model: "pkg:effect/Effect#Effect", args: [t, t] }))))
    // Written once, and read back as it was; a chain of 30 levels too.
    const module = moduleOf(record("R", pairs(30, NUM, (t) => lib(t, t))))
    const closed = closeSharedTypes(module)
    expect(aliasesOf(closed).map(({ name }) => name)).toEqual(Array.from({ length: aliasesOf(closed).length }, () => expect.stringMatching(/^Library-/)))
    expect(nodesIn(closed)).toBeLessThan(400)
    expect(typeKey((openSharedTypes(closed).types[0] as Extract<TsirTypeDecl, { k: "record" }>).fields[0]!.type)).toBe(typeKey((module.types[0] as Extract<TsirTypeDecl, { k: "record" }>).fields[0]!.type))
  })

  it("a repetition anywhere in it counts, one of a named part too", () => {
    const nums = Array.from({ length: 13 }, () => NUM)
    const small = pairs(2)
    expect(sharedTypeName(small)).toBeUndefined()
    // The pair is twice in the first member, and nothing is twice in the outer type.
    expect(sharedTypeName(tuple(small, ...nums))).toMatch(/^Tuple-/)
    expect(sharedTypeName(tuple(tuple(NUM, NUM), ...nums))).toBeUndefined()
    const named = pairs(4)
    expect(sharedTypeName(tuple(named, named, ...nums))).toMatch(/^Tuple-/)
    expect(sharedTypeName(tuple(named, ...nums, NUM))).toBeUndefined()
  })

  it("a named part counts as one node", () => {
    const named = pairs(4)
    expect(sharedTypeName(tuple(named, named))).toBeUndefined()
    expect(sharedTypeName(pairs(3, named))).toBeUndefined()
    expect(sharedTypeName(pairs(4, named))).toBeDefined()
    // Seen as a part, it is repeated.
    expect(writtenOf("k", [{ nodes: 1, parts: new Set(["a"]), repeats: false }, { nodes: 1, parts: new Set(["a"]), repeats: false }]).repeats).toBe(true)
  })
})

describe("the name", () => {
  it("is a function of the type: not of the module, of the order, of the declarations beside it, or of how the objects are shared", () => {
    const name = sharedTypeName(pairs(4))
    expect(sharedTypeName(JSON.parse(JSON.stringify(pairs(4))) as TsirType)).toBe(name)
    const alone = aliasesOf(closeSharedTypes(moduleOf(record("R", pairs(4)))))
    const beside = aliasesOf(closeSharedTypes(moduleOf(record("Q", pairs(5, STR)), record("R", pairs(4)))))
    expect(alone.map((a) => a.name)).toEqual([name])
    expect(beside.map((a) => a.name)).toContain(name)
    const other = closeSharedTypes({ ...moduleOf(record("R", pairs(4))), path: "b.ts" })
    expect(aliasesOf(other).map((a) => a.id)).toEqual([`t:b.ts#${name}`])
  })

  it("tells apart types that differ in anything, `readonly` too", () => {
    const loose = pairs(4, NUM, (t) => ({ k: "tuple", elems: [t, t], readonly: false }))
    const all = [pairs(4), pairs(4, STR), loose, pairs(4, NUM, (t) => fn([t], t)), pairs(4, NUM, (t) => fn([], t, t))]
    expect(new Set(all.map(sharedTypeName)).size).toBe(all.length)
    expect(typeKey(pairs(4))).not.toBe(typeKey(loose))
    expect(typeKey(pairs(4), true)).toBe(typeKey(loose, true))
    expect(typeKey(pairs(3), true)).toBe(typeKey(pairs(3, NUM, (t) => ({ k: "tuple", elems: [t, t], readonly: false })), true))
  })

  // Found in 70 s by a search over the last member (T-P6-382, F1).
  const loosely = (...elems: readonly TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false })
  const PAIR = loosely(NUM, NUM)
  const twin = (sixth: TsirType, last: string): TsirType => loosely(PAIR, PAIR, PAIR, PAIR, PAIR, sixth, { k: "lit", value: last })
  const [one, other] = [twin(NUM, "q26751642"), twin(STR, "q18052250")]

  it("is shared by two types, which stay two in every comparison", () => {
    expect([one, other].map(sharedTypeName)).toEqual(["Tuple-11c199a254ae", "Tuple-11c199a254ae"])
    expect(sharedTypeIdentity(one)).toMatch(/^Tuple-11c199a254ae[0-9a-f]{52}$/)
    expect(sharedTypeIdentity(other)).toMatch(/^Tuple-11c199a254ae[0-9a-f]{52}$/)
    expect(sharedTypeIdentity(one)).not.toBe(sharedTypeIdentity(other))
    expect(sharedTypeIdentity(PAIR)).toBeUndefined()
    expect(typeKey(one)).not.toBe(typeKey(other))
    expect(typeKey(tuple(one))).not.toBe(typeKey(tuple(other)))
    // Two different parts are no repetition.
    const nums = Array.from({ length: 13 }, () => NUM)
    expect(sharedTypeName(tuple(one, other, ...nums))).toBeUndefined()
    expect(sharedTypeName(tuple(one, one, ...nums))).toBeDefined()
    expect(typeKey(one, true)).not.toBe(typeKey(other, true))
  })

  it("two types of one name are not written in one module, and are in two", () => {
    expect(() => closeSharedTypes(moduleOf(record("R", one), record("S", other)))).toThrow("TSL-E108: t:a.ts#Tuple-11c199a254ae: two different types have the same identity digest")
    expect(() => toCanonicalJson({ modules: [moduleOf(record("R", tuple(one, other)))] })).toThrow("TSL-E108")
    // The same type twice, as two objects.
    expect(aliasesOf(closeSharedTypes(moduleOf(record("R", one), record("S", JSON.parse(JSON.stringify(one)) as TsirType))))).toHaveLength(1)
    const apart = asWritten({ modules: [moduleOf(record("R", one)), { ...moduleOf(record("R", other)), path: "b.ts" }] })
    expect(apart.modules.map((m) => aliasesOf(m).length)).toEqual([1, 1])
  })

  it("a document that declares such a type twice is not read", () => {
    const written = closeSharedTypes(moduleOf(record("R", one)))
    const [alias] = aliasesOf(written)
    const twice = { ...written, types: [...written.types, { ...alias!, target: aliasesOf(closeSharedTypes(moduleOf(record("R", other))))[0]!.target }] }
    expect(() => decodeTsirModule(SCHEMA_VERSION, JSON.parse(JSON.stringify(twice)))).toThrow("type t:a.ts#Tuple-11c199a254ae in a.ts is declared twice")
  })

  it("a key does not depend on the order of the properties", () => {
    expect(canonicalJson({ b: 1, a: [{ d: undefined, c: null }] })).toBe('{"a":[{"c":null}],"b":1}')
  })
})

describe("the written form and the form in memory", () => {
  const mixed = moduleOf(
    record("R", pairs(9)), record("S", pairs(6, STR, (t) => tuple(t, { k: "array", elem: t, readonly: true }))), record("T", pairs(9, NUM, (t) => fn([t], t))),
    record("Small", pairs(2)), record("Again", pairs(5)),
  )

  it("are each other's inverse", () => {
    const written = closeSharedTypes(mixed)
    expect(aliasesOf(written).length).toBeGreaterThan(5)
    expect(openSharedTypes(written)).toEqual(mixed)
    expect(decodeTsirModule(SCHEMA_VERSION, JSON.parse(toCanonicalJson(mixed)))).toEqual(mixed)
    expect(closeSharedTypes(written)).toEqual(written)
    expect(toCanonicalJson(written)).toBe(toCanonicalJson(mixed))
    expect(asWritten({ modules: [mixed] })).toEqual({ modules: [written] })
    expect(openSharedTypes(moduleOf(record("R", pairs(2)))).types).toHaveLength(1)
  })

  it("the declarations come last, each with the parts it names before it, and the module's own keep their place", () => {
    const { types } = closeSharedTypes(mixed)
    expect(types.slice(0, 5).map((d) => d.name)).toEqual(["R", "S", "T", "Small", "Again"])
    const seen = new Set<string>()
    for (const alias of types.slice(5)) {
      expect(alias.k).toBe("alias")
      someType((alias as Extract<TsirTypeDecl, { readonly k: "alias" }>).target, (t) => {
        if (t.k === "ref") expect(seen).toContain(t.decl)
        return false
      })
      seen.add(alias.id)
    }
  })

  it("the hashes are those of the text, so they do not depend on the form", () => {
    expect(moduleHash(closeSharedTypes(mixed))).toBe(moduleHash(mixed))
    const program = (m: TsirModule) => ({ schemaVersion: "x", modules: [m] }) as unknown as Parameters<typeof contentHash>[0]
    expect(contentHash(program(closeSharedTypes(mixed)))).toBe(contentHash(program(mixed)))
  })

  it("a declaration has the span of the first one in the source that leads to it", () => {
    const inner = `t:a.ts#${sharedTypeName(pairs(4))}`
    const deep = `t:a.ts#${sharedTypeName(pairs(8))}`
    const written = closeSharedTypes(moduleOf(record("Late", pairs(4), 40), record("First", pairs(8), 10), record("Middle", pairs(8), 20), record("Nowhere", pairs(4))))
    const spanOf = (id: string) => aliasesOf(written).find((a) => a.id === id)?.span
    expect(spanOf(deep)).toEqual(span(10))
    expect(spanOf(inner)).toEqual(span(10))
    expect(aliasesOf(closeSharedTypes(moduleOf(record("Nowhere", pairs(4)))))[0]).not.toHaveProperty("span")
  })

  it("a document in which such a type holds itself is refused, and an alias of another name is not touched", () => {
    const id = "t:a.ts#Tuple-0123456789ab" as TypeId
    const loop = { k: "alias", id, name: "Tuple-0123456789ab", target: tuple({ k: "ref", decl: id }, NUM) } as TsirTypeDecl
    expect(() => openSharedTypes(moduleOf(record("R", { k: "ref", decl: id }), loop))).toThrow("holds itself")
    const own = moduleOf({ k: "alias", id: "t:a.ts#Pair", name: "Pair", target: pairs(2) } as TsirTypeDecl, record("R", { k: "ref", decl: "t:a.ts#Pair" as TypeId }))
    expect(openSharedTypes(own)).toBe(own)
  })

  it("30 levels are written, read and hashed, and the text grows by a constant for each level", () => {
    const text = (levels: number): string => toCanonicalJson(moduleOf(record("R", pairs(levels))))
    expect(text(30).length - text(26).length).toBe(text(14).length - text(10).length)
    expect(nodesIn(asWritten(moduleOf(record("R", pairs(30)))))).toBeLessThan(400)
    const read = decodeTsirModule(SCHEMA_VERSION, JSON.parse(text(30)))
    expect(toCanonicalJson(read)).toBe(text(30))
    // One object for every mention of a named type, so a walk ends; what stands inside a name is a tree of fewer than 16 nodes.
    let met = 0
    forEachNode(read, (node) => void (node["k"] === "tuple" && met++))
    expect(met).toBeLessThan(30 * SHARED_TYPE_MIN / 4)
  })
})

describe("the walks", () => {
  it("the codec of a tuple is built once, and what a scan of a recursive group assumes of its records is not kept", () => {
    const codecOf = (...types: readonly TsirTypeDecl[]) => valueCodec(typeTable(types))
    const deep = codecOf().form(pairs(30))
    expect("form" in deep && deep.form.k === "tuple" && deep.form.elems[0] === deep.form.elems[1]).toBe(true)
    const ref = (name: string): TsirType => ({ k: "ref", decl: `t:a.ts#${name}` as TypeId })
    const maybe = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
    const both = tuple(ref("S"), NUM)
    const codec = codecOf(record("R", both), { ...record("S", maybe(ref("R"))), fields: [{ name: "r", type: maybe(ref("R")), optional: false }, { name: "bad", type: fn([], NUM), optional: false }] } as TsirTypeDecl)
    expect(["refused" in codec.form(ref("R")), "refused" in codec.form(both), "refused" in codec.form(ref("S"))]).toEqual([true, true, true])
  })

  it("meet a type of several paths once, any other object on each path, parents first and in the order of the keys", () => {
    const shared = tuple(NUM, STR)
    const order: unknown[] = []
    forEachNode({ a: shared, b: [shared, NUM, NUM] }, (node) => void order.push(node["k"]))
    expect(order).toEqual([undefined, "tuple", "num", "str", "num", "num"])
    expect(findNode([{ k: "x", n: 1 }, { k: "x", n: 2 }], (node) => node["k"] === "x")).toEqual({ k: "x", n: 1 })
    expect(findNode([NUM], (node) => node["k"] === "x")).toBeUndefined()
    const met = new Set<object>()
    expect([metAgain(shared, met), metAgain(shared, met), metAgain(NUM, met), metAgain(NUM, met)]).toEqual([false, true, false, false])
  })

  it("a type that a record holds by itself and as a value of a map gives both edges, the open one and the blocked one", () => {
    const deep = pairs(5, { k: "ref", decl: "t:a.ts#Self" as TypeId })
    const map: TsirType = { k: "map", key: STR, value: deep }
    const blocked = (type: TsirType): readonly boolean[] => [...new Set(declEdges(record("Self", type)).map((edge) => edge.blocked))]
    expect([blocked(deep), blocked(map), blocked(tuple(deep, map)), blocked(tuple(map, deep))]).toEqual([[false], [true], [false, true], [true, false]])
  })

  it("`mentionsText` reads a string anywhere, inside a type that is written once and in a list of strings too", () => {
    const deep = pairs(6, { k: "ref", decl: "t:spec.ts#Inner" as TypeId })
    expect(mentionsText({ k: "lit", type: deep }, "spec.ts")).toBe(true)
    expect(mentionsText({ k: "lit", names: ["a", "in spec.ts"] }, "spec.ts")).toBe(true)
    expect(mentionsText({ k: "lit", type: pairs(30), n: 1, "spec.ts": null }, "spec.ts")).toBe(false)
  })

  it("`someType` looks into every part of a type and not through a reference", () => {
    const holds = (type: TsirType): boolean => someType(type, (t) => t.k === "bigint")
    const it: TsirType = { k: "bigint" }
    const holders: readonly TsirType[] = [
      it, tuple(NUM, it), fn([it], NUM), fn([], it), fn([], NUM, it), { k: "array", elem: it, readonly: true }, { k: "set", elem: it }, { k: "option", some: it, none: "null" },
      { k: "map", key: it, value: NUM }, { k: "map", key: NUM, value: it }, { k: "lib", model: "lib:m", args: [NUM, it] },
    ]
    expect(holders.map(holds)).toEqual(holders.map(() => true))
    expect(holds({ k: "ref", decl: "t:a.ts#bigint" as TypeId })).toBe(false)
    expect(holds(pairs(30))).toBe(false)
  })
})
