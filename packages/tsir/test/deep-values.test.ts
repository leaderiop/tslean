import { describe, expect, it } from "vitest"
import { typeTable } from "../src/decls.ts"
import { reportedData, reportedRequest, valueText } from "../src/reported-value.ts"
import type { TsirType, TsirTypeDecl, TypeId } from "../src/schema.ts"
import { UNKNOWN_TYPE } from "../src/unknown.ts"
import { CYCLIC, fromJson, isCanonical, jsonText, resolveShared, toJson, TOO_MANY_PARTS, valueCodec, type TslValue } from "../src/value.ts"

// T-P6-598: each of these walks used the stack for the depth of a value. A record in a record of 700 levels ended a run of `drt`.

/** More than any of the walks could bear, on every Node. */
const LEVELS = 10_000

const ref = (name: string): TsirType => ({ k: "ref", decl: `t:m#${name}` as TypeId })
const record = (name: string, fields: readonly { readonly name: string; readonly type: TsirType; readonly optional: boolean }[]): TsirTypeDecl => ({ k: "record", id: `t:m#${name}` as TypeId, name, exact: true, fields }) as unknown as TsirTypeDecl
const v = { name: "v", type: { k: "num" }, optional: false } as const
const decls: TsirTypeDecl[] = [
  record("Tree", [v, { name: "below", type: { k: "array", elem: ref("Tree"), readonly: true }, optional: false }]),
  record("Opt", [v, { name: "next", type: ref("Opt"), optional: true }]),
  record("Pair", [v, { name: "next", type: { k: "tuple", elems: [{ k: "option", some: ref("Pair"), none: "undef" }] } as unknown as TsirType, optional: false }]),
  record("Dict", [v, { name: "more", type: { k: "map", key: { k: "str" }, value: ref("Dict") } as unknown as TsirType, optional: false }]),
  record("Book", [v, { name: "more", type: { k: "map", key: { k: "str" }, value: ref("Book"), plain: true } as unknown as TsirType, optional: false }]),
  { k: "alias", id: "t:m#Kids" as TypeId, name: "Kids", target: { k: "array", elem: ref("Named"), readonly: true } } as unknown as TsirTypeDecl,
  record("Named", [v, { name: "below", type: ref("Kids"), optional: false }]),
  { k: "typeofUnion", id: "t:m#TextOr" as TypeId, name: "TextOr", members: [{ k: "str" }, ref("Held")] } as unknown as TsirTypeDecl,
  record("Held", [v, { name: "next", type: ref("TextOr"), optional: false }]),
  record("End", []),
  record("Link", [v, { name: "next", type: ref("Chain"), optional: false }]),
  { k: "union", id: "t:m#Chain" as TypeId, name: "Chain", tagField: "kind", variants: [{ tag: "end", record: "t:m#End" }, { tag: "link", record: "t:m#Link" }] } as unknown as TsirTypeDecl,
]
const codec = valueCodec(typeTable(decls))

const nest = (first: unknown, more: (inner: unknown, i: number) => unknown): unknown => {
  let out = first
  for (let i = 0; i < LEVELS; i += 1) out = more(out, i)
  return out
}

/** A type, and a value of it of {@link LEVELS} levels with `last` at the bottom. */
const shapes: readonly (readonly [string, TsirType, (last: unknown) => unknown])[] = [
  ["records in lists", ref("Tree"), (last) => nest({ v: last, below: [] }, (x, i) => ({ v: i, below: [x] }))],
  ["an optional field", ref("Opt"), (last) => nest({ v: last }, (x, i) => ({ v: i, next: x }))],
  ["an option in a tuple", ref("Pair"), (last) => nest({ v: last, next: [undefined] }, (x, i) => ({ v: i, next: [x] }))],
  ["records in maps", ref("Dict"), (last) => nest({ v: last, more: new Map() }, (x, i) => ({ v: i, more: new Map([["a", x]]) }))],
  ["records in plain objects", ref("Book"), (last) => nest({ v: last, more: {} }, (x, i) => ({ v: i, more: { a: x } }))],
  ["a union", ref("Chain"), (last) => nest({ kind: "link", v: last, next: { kind: "end" } }, (x, i) => ({ kind: "link", v: i, next: x }))],
  ["an alias of a list", ref("Named"), (last) => nest({ v: last, below: [] }, (x, i) => ({ v: i, below: [x] }))],
  ["a text or a record", ref("Held"), (last) => nest({ v: last, next: "end" }, (x, i) => ({ v: i, next: x }))],
  ["lists and objects typed unknown", UNKNOWN_TYPE, (last) => nest([last], (x) => ({ a: [x] }))],
]

describe(`values of ${LEVELS} levels`, () => {
  it.each(shapes)("%s: there and back through the codec and the JSON", (_, ty, make) => {
    const encoded = codec.encodeAt(make(7), ty)
    if (!encoded.ok) throw new Error(encoded.reason)
    expect(codec.inhabits(encoded.value, ty)).toBeNull()
    expect(codec.outside(encoded.value, ty)).toBeNull()
    const text = jsonText(toJson(encoded.value))
    expect(text.length).toBeGreaterThan(20 * LEVELS)
    expect(isCanonical(JSON.parse(text))).toBe(true)
    const back = resolveShared(fromJson(JSON.parse(text)))
    expect(jsonText(back)).toBe(jsonText(encoded.value))
    const again = codec.encodeAt(codec.decode(back, ty), ty)
    expect(again.ok && jsonText(again.value) === jsonText(encoded.value)).toBe(true)
  })

  it.each(shapes)("%s: what is wrong at the bottom is named with its place", (_, ty, make) => {
    const wrong = codec.encodeAt(make(ty === UNKNOWN_TYPE ? Symbol("x") : "seven"), ty)
    if (wrong.ok) throw new Error("it encodes")
    expect(wrong.reason).toMatch(ty === UNKNOWN_TYPE ? /^a symbol typed `unknown`/ : /^expected a number, got a string$/)
    expect(wrong.path.length).toBeGreaterThan(3 * LEVELS)
  })

  it("without a type: records, lists, maps, sets, and a cycle at the bottom", () => {
    const value = nest({ v: 1 }, (x, i) => (i % 4 === 0 ? [x] : i % 4 === 1 ? { x } : i % 4 === 2 ? new Map([["a", x]]) : new Set([x])))
    const encoded = codec.encodeUntyped(value)
    expect(jsonText(codec.encodeUntyped(codec.decode(encoded, { k: "opaque", origin: { k: "lib", name: "x" } })))).toBe(jsonText(encoded))
    const loop: { again?: unknown } = {}
    loop.again = nest(loop, (x) => [x])
    expect(() => codec.encodeUntyped(loop)).toThrow("a cyclic value has no tsl-value/0 encoding")
  })

  it("variants that no type declares are read", () => {
    const value = nest({ k: "undef" }, (x) => ({ k: "variant", tag: "a", value: x })) as TslValue
    let at = codec.decode(value, { k: "opaque", origin: { k: "lib", name: "x" } }) as { value?: unknown } | undefined
    let levels = 0
    for (; at !== undefined; at = at.value as typeof at) levels += 1
    expect(levels).toBe(LEVELS)
  })

  it("an object that is there twice, and no ancestor of itself, is no cycle", () => {
    const part = { v: 1 }
    expect(toJson(codec.encodeUntyped({ a: part, b: [part, part] }))).toEqual({ rec: [["a", { rec: [["v", { int: "1" }]] }], ["b", { arr: [{ rec: [["v", { int: "1" }]] }, { rec: [["v", { int: "1" }]] }] }]] })
    expect(codec.encodeAt([part, { part }], UNKNOWN_TYPE).ok).toBe(true)
  })

  it("the text for a reader, the data of a service and a request line", () => {
    const value = nest({ k: "undef" }, (x) => ({ k: "arr", items: [x] })) as TslValue
    expect(valueText(value)).toBe(`${"[".repeat(LEVELS)}undefined${"]".repeat(LEVELS)}`)
    const data = nest(1, (x) => ({ x }))
    expect(reportedData(data, 50)).toHaveProperty("cut.of", LEVELS * 6 + 1)
    const line = jsonText({ fn: "f", args: [toJson(value), data] })
    expect((JSON.parse(reportedRequest(line, 45_000)) as { args: unknown[] }).args).toMatchObject([{ shared: {} }, { cut: {} }])
    expect(reportedRequest(line, line.length - 1).length).toBeGreaterThan(line.length / 2)
  })
})

describe("a value that has no end when it is written out (T-P6-831)", () => {
  // With so low a limit a walk that does not see the cycle ends as well, with the other reason.
  const few = valueCodec(typeTable(decls), 1000)
  const opaque = { k: "opaque", origin: { k: "lib", name: "x" } } as const
  const loops: readonly (readonly [string, TsirType, () => unknown])[] = [
    ["a record in its own list", ref("Tree"), () => { const below: unknown[] = []; const x = { v: 1, below }; below.push({ v: 2, below: [x] }); return x }],
    ["a list in its own element", { k: "array", elem: ref("Tree"), readonly: true } as unknown as TsirType, () => { const list: unknown[] = []; list.push({ v: 1, below: list }); return list }],
    ["an optional field", ref("Opt"), () => { const x: Record<string, unknown> = { v: 1 }; x.next = x; return x }],
    ["a tuple", ref("Pair"), () => { const next: unknown[] = []; next.push({ v: 1, next }); return { v: 0, next } }],
    ["a map", ref("Dict"), () => { const more = new Map<string, unknown>(); more.set("a", { v: 1, more }); return { v: 0, more } }],
    ["a plain object", ref("Book"), () => { const more: Record<string, unknown> = {}; more.a = { v: 1, more }; return { v: 0, more } }],
    ["a union", ref("Chain"), () => { const x: Record<string, unknown> = { kind: "link", v: 1 }; x.next = { kind: "link", v: 2, next: x }; return x }],
    ["an alias of a list", ref("Named"), () => { const below: unknown[] = []; const x = { v: 1, below }; below.push(x); return x }],
    ["a text or a record", ref("Held"), () => { const x: Record<string, unknown> = { v: 1 }; x.next = x; return x }],
    ["typed unknown", UNKNOWN_TYPE, () => { const x: Record<string, unknown> = {}; x.a = [x]; return x }],
    ["without a type", opaque, () => { const x: Record<string, unknown> = {}; x.a = new Map([["b", new Set([x])]]); return x }],
  ]

  it.each(loops)("%s: it holds itself", (_, ty, make) => {
    const got = few.encodeAt(make(), ty)
    expect(got.ok ? got.value : got.reason).toBe(CYCLIC)
    // The next value of the same codec is not held to what the last one left.
    expect(few.encodeAt({ v: 1, below: [] }, ref("Tree")).ok).toBe(true)
  })

  it("a part that is there twice is written twice, up to the limit: 40 levels of two would be 2^40 parts", () => {
    const twice = (levels: number): unknown => {
      let x: unknown = { v: 0, below: [] }
      for (let i = 0; i < levels; i += 1) x = { v: i, below: [x, x] }
      return x
    }
    const small = few.encodeAt(twice(3), ref("Tree"))
    expect(small.ok && jsonText(toJson(small.value)).match(/"v"/g)).toHaveLength(15)
    for (const ty of [ref("Tree"), UNKNOWN_TYPE, opaque]) expect(few.encodeAt(twice(40), ty), ty.k).toMatchObject({ ok: false, reason: TOO_MANY_PARTS })
  })

  it("a tuple, a map, a plain object, a set or a record that stands twice beside itself does not hold itself", () => {
    const num: TsirType = { k: "num" }
    const str: TsirType = { k: "str" }
    for (const [ty, x] of [
      [{ k: "tuple", elems: [num] }, [1]],
      [{ k: "map", key: str, value: num }, new Map([["a", 1]])],
      [{ k: "map", key: str, value: num, plain: true }, { a: 1 }],
      [{ k: "set", elem: num }, new Set([1])],
      [{ k: "array", elem: num }, [1]],
      [ref("Tree"), { v: 1, below: [] }],
      [UNKNOWN_TYPE, [{ a: [1] }]],
      [opaque, new Map([["a", new Set([1])]])],
    ] as unknown as readonly (readonly [TsirType, unknown])[]) expect(few.encodeAt([x, x], { k: "array", elem: ty, readonly: true } as TsirType), ty.k).toMatchObject({ ok: true })
  })

  it.each([
    ["records, lists and numbers", ref("Tree"), { v: 1, below: [{ v: 2, below: [] }] }, 6],
    ["a list of numbers", { k: "array", elem: { k: "num" } }, [1, 2, 3], 4],
    ["a tuple", { k: "tuple", elems: [{ k: "num" }, { k: "str" }] }, [1, "a"], 3],
    ["a map", { k: "map", key: { k: "str" }, value: { k: "num" } }, new Map([["a", 1]]), 3],
    ["a plain object", { k: "map", key: { k: "str" }, value: { k: "num" }, plain: true }, { a: 1 }, 3],
    ["a set", { k: "set", elem: { k: "num" } }, new Set([1, 2, 3]), 3],
    ["typed unknown", UNKNOWN_TYPE, [1, { a: "x" }, null], 5],
    ["without a type", opaque, [1, { a: "x" }, undefined], 5],
  ] as readonly (readonly [string, TsirType, unknown, number])[])("%s: the limit is the number of parts", (_, ty, x, parts) => {
    expect(valueCodec(typeTable(decls), parts).encodeAt(x, ty).ok).toBe(true)
    expect(valueCodec(typeTable(decls), parts - 1).encodeAt(x, ty)).toMatchObject({ ok: false, reason: TOO_MANY_PARTS })
  })
})

it("jsonText writes what JSON.stringify writes, also where that has too little stack", () => {
  const data = { a: [1, -0, 1.5e300, NaN, null, true, undefined, "\ud800 \"\n"], "a \"b\"": {}, e: [], u: undefined, o: { x: [[]] } }
  const own = JSON.stringify
  const text = own(data)
  expect(jsonText(data)).toBe(text)
  // Node 22 ends so at some 1,400 records, Node 26 at no depth that a test can make.
  const failing = (message: string): string => {
    JSON.stringify = ((x: unknown) => {
      if (typeof x === "object" && x !== null) throw new RangeError(message)
      return own(x)
    }) as typeof own
    try {
      return jsonText(data)
    } finally {
      JSON.stringify = own
    }
  }
  expect(failing("Maximum call stack size exceeded")).toBe(text)
  expect(() => failing("Invalid string length")).toThrow("Invalid string length")
})
