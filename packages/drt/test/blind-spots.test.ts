import { describe, expect, it } from "vitest"
import { typeTable, UNKNOWN_TYPE, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { calledWith, inputSituations, shareEqual } from "../src/as-called.ts"
import { effectCall, makeEffectCase } from "../src/effect-gate.ts"
import { hiddenKeys, holdsOpenObject } from "../src/own-keys.ts"
import { makeCase } from "../src/run.ts"
import type { DrtFunction } from "../src/run.ts"

/* T-P6-313: the ways a case calls Node which its request does not show. The defects that only they find are in
 * packages/cli/test/drt-blind-spots.test.ts, which needs Lean. */

const num: TsirType = { k: "num" }
const boxId = "t:m#Box" as TypeId
const Box = { k: "record", id: boxId, name: "Box", fields: [{ name: "n", type: num, optional: false, readonly: true }] } as unknown as TsirTypeDecl
const box: TsirType = { k: "ref", decl: boxId } as TsirType
const codec = valueCodec(typeTable([Box]))
/** `kindsKept`: which values are handed in as a function, a list or a text is in `other-kind.test.ts`. */
const fnOf = (params: readonly TsirType[], mutatesParams: readonly number[] = []): DrtFunction => ({ key: "v:m#f", name: "f", params, mutatesParams, kindsKept: true }) as unknown as DrtFunction
const called = (fn: DrtFunction, raw: readonly unknown[], index: number) => {
  const c = makeCase(fn, raw, index, codec)
  expect(c.illTypedReason).toBe(null)
  return calledWith(fn, c, codec)
}

describe("aliases: equal objects of a case are one object in every second Node call", () => {
  it("shares in the odd cases and leaves the even ones as they were decoded", () => {
    const fn = fnOf([box, box])
    const odd = called(fn, [{ n: 1 }, { n: 1 }], 1)
    expect(odd.args).toEqual([{ n: 1 }, { n: 1 }])
    expect(odd.args[0]).toBe(odd.args[1])
    expect(odd.situations).toEqual(["aliases"])
    const even = called(fn, [{ n: 1 }, { n: 1 }], 2)
    expect(even.args[0]).not.toBe(even.args[1])
    expect(even.situations).toEqual([])
  })

  it("counts no case in which no two objects are equal", () => {
    expect(called(fnOf([box, box]), [{ n: 1 }, { n: 2 }], 1).situations).toEqual([])
    expect(called(fnOf([num, num]), [1, 1], 1).situations).toEqual([])
  })

  it("says of a record of an untagged union, wherever it stands, that it may belong to no member (T-P6-610)", () => {
    const id = "t:m#UntaggedAB" as TypeId
    const decl = (exact: boolean) => ({ k: "record", id, name: "UntaggedAB", exact, fields: ["a", "b"].map((name) => ({ name, type: num, optional: true })) }) as unknown as TsirTypeDecl
    const situations = (exact: boolean, value: object) => {
      const of = valueCodec(typeTable([decl(exact)]))
      const fn = fnOf([{ k: "array", elem: { k: "ref", decl: id }, readonly: true }])
      return calledWith(fn, makeCase(fn, [[{ a: 1 }, value]], 0, of), of).situations
    }
    expect([situations(false, {}), situations(false, { b: 1 }), situations(true, {})]).toEqual([["untagged-union"], ["untagged-union"], []])
  })

  it("a function that is not there is in no situation (T-P6-610)", () => {
    const fn = { ...fnOf([{ k: "option", some: num, none: "undef" }]), callbacks: [{ param: 0, arity: 1, takes: null, drops: true, optional: true, objects: true, writes: [{ arg: 0 }] }] } as unknown as DrtFunction
    expect([called(fn, [1], 2).situations, called(fn, [undefined], 2).situations]).toEqual([["callback", "callback-value-for-void", "callback-writes"], []])
    // One with no argument to go by has one answer, so it cannot give another.
    const reads = (takes: unknown) => called({ ...fn, callbacks: [{ ...fn.callbacks![0]!, drops: false, takes }] } as unknown as DrtFunction, [1], 1).situations
    expect([reads(null), reads([num])]).toEqual([["callback"], ["callback", "callback-reads-more"]])
  })

  it("leaves an argument that the declaration writes unshared, inside and beside the others", () => {
    const boxes: TsirType = { k: "array", elem: box, readonly: true }
    const { args, situations } = called(fnOf([boxes, box], [0]), [[{ n: 1 }, { n: 1 }], { n: 1 }], 1)
    const [written, read] = args as [object[], object]
    expect(written[0]).not.toBe(written[1])
    expect(written).not.toContain(read)
    expect(situations).toEqual([])
  })

  it("calls an Effect function in the same ways", () => {
    const fn = { ...fnOf([box, box]), effect: { success: num, failure: { k: "never" }, ports: [] } } as unknown as Parameters<typeof effectCall>[0]
    const args = (index: number) => effectCall(fn, makeEffectCase(fn, { args: [{ n: 1 }, { n: 1 }], replies: [] }, index, codec), codec).args
    const [odd, even] = [args(1), args(2)]
    expect([odd, even]).toEqual([[{ n: 1 }, { n: 1 }], [{ n: 1 }, { n: 1 }]])
    expect([odd[0] === odd[1], even[0] === even[1]]).toEqual([true, false])
  })

  const shared = (...args: unknown[]): unknown[] => {
    shareEqual(args, [])
    return args
  }

  it("shares inside lists, objects, maps and sets, each of its own kind", () => {
    const [list, record, map] = shared([{ n: 1 }, { n: 1 }], { a: { n: 1 }, b: [1], c: [1] }, new Map([["x", { n: 1 }]])) as [object[], { a: object; b: object; c: object }, Map<string, object>]
    expect(list[0]).toBe(list[1])
    expect(record.a).toBe(list[0])
    expect(record.b).toBe(record.c)
    expect(map.get("x")).toBe(list[0])
    const [s1, s2] = shared(new Set([1]), new Set([1]))
    expect(s1).toBe(s2)
    const kinds = shared([], {}, new Map(), new Set())
    expect(new Set(kinds).size).toBe(4)
    expect(kinds).toEqual([[], {}, new Map(), new Set()])
  })

  it("tells apart what is not equal: the sign of zero, a text and a number, a name, an order, an own undefined", () => {
    for (const [a, b] of [
      [[0], [-0]], [[1], ["1"]], [[undefined], [null]], [[[1], 2], [1, [2]]], [[1, 2], [2, 1]],
      [{ a: 1 }, { b: 1 }], [{ a: 1, b: 2 }, { b: 2, a: 1 }], [{ a: undefined }, {}],
      [new Map([["a", 1]]), new Map([["b", 1]])], [new Map([[1, 2], [3, 4]]), new Map([[1, 2]])], [new Set([1, 2]), new Set([2, 1])],
    ]) {
      const [x, y] = shared(a, b)
      expect(x).not.toBe(y)
    }
    const [n1, n2, z1, z2] = shared([Number.NaN], [Number.NaN], [-0], [-0])
    expect(n1).toBe(n2)
    expect(z1).toBe(z2)
  })

  it("tells apart two lists of more leaves than ten", () => {
    const leaves = Array.from({ length: 12 }, (_, i) => `leaf ${i}`)
    const [, a, b] = shared(leaves, [leaves[1], leaves[11]], [leaves[11], leaves[1]])
    expect(a).not.toBe(b)
  })

  it("keeps the own key `__proto__` an own key", () => {
    const withProto = (): object => JSON.parse('{"__proto__":{"n":1}}') as object
    const [first, holder] = shared({ n: 1 }, withProto()) as [object, object]
    expect(Object.keys(holder)).toEqual(["__proto__"])
    expect(Object.getOwnPropertyDescriptor(holder, "__proto__")!.value).toBe(first)
    expect(Object.getPrototypeOf(holder)).toBe(Object.prototype)
  })

  it("needs no stack for a deep value", () => {
    const deep = (): unknown => {
      let v: unknown = 0
      for (let i = 0; i < 20_000; i += 1) v = [v]
      return v
    }
    const [a, b] = shared(deep(), deep())
    expect(a === b).toBe(true)
  })
})

describe("key order: every second record of a case has its keys the other way round, in half of the Node calls", () => {
  const pairId = "t:m#Pair" as TypeId
  const field = (name: string, type: TsirType, optional = false) => ({ name, type, optional, readonly: true })
  const declOf = (id: TypeId, name: string, ...fields: readonly unknown[]) => ({ k: "record", id, name, fields }) as unknown as TsirTypeDecl
  const pair: TsirType = { k: "ref", decl: pairId } as TsirType
  const outerId = "t:m#Outer" as TypeId
  const dict: TsirType = { k: "map", key: { k: "str" }, value: num, plain: true } as TsirType
  const pairs = valueCodec(typeTable([declOf(pairId, "Pair", field("a", num), field("b", num)), declOf(outerId, "Outer", field("p", pair), field("m", dict))]))
  const keys = (params: readonly TsirType[], raw: readonly unknown[], index: number) => {
    const fn = fnOf(params)
    const { args, situations } = calledWith(fn, makeCase(fn, raw, index, pairs), pairs)
    return { args, situations, text: args.map((arg) => JSON.stringify(arg)) }
  }
  const two = [{ a: 1, b: 2 }, { a: 3, b: 4 }]

  it("turns the first in some cases and the second in others, and none in the rest", () => {
    const seen = Array.from({ length: 8 }, (_, i) => keys([pair, pair], two, i))
    const plain = ['{"a":1,"b":2}', '{"a":3,"b":4}'], first = ['{"b":2,"a":1}', '{"a":3,"b":4}'], second = ['{"a":1,"b":2}', '{"b":4,"a":3}']
    expect(seen.map(({ text }) => text)).toEqual([plain, plain, first, first, plain, plain, second, second])
    expect(seen.map(({ situations }) => situations)).toEqual([[], [], ["key-order"], ["key-order"], [], [], ["key-order"], ["key-order"]])
    expect(seen.every(({ args }) => JSON.stringify(args.map((x) => (x as { a: number }).a)) === "[1,3]")).toBe(true)
  })

  it("the object that a member is called on is made anew, so only its parts are turned and shared (T-P6-659)", () => {
    const outer: TsirType = { k: "ref", decl: outerId } as TsirType
    const member = (raw: readonly unknown[], index: number, params: readonly TsirType[], filled: readonly string[]) => {
      const fn = { ...fnOf(params), name: "C.m", made: { args: 1, filled } } as unknown as DrtFunction
      const { args, situations } = calledWith(fn, makeCase(fn, raw, index, pairs), pairs)
      return { args, situations, text: JSON.stringify(args[0]) }
    }
    const same = { a: 1, b: 2 }
    // Every case of a turn: neither the object itself is turned, nor is it one with the equal argument beside it.
    for (let index = 0; index < 8; index++) {
      const { args, situations, text } = member([same, same], index, [pair, pair], ["a", "b"])
      expect([text, args[0] === args[1], situations.includes("aliases")], String(index)).toEqual(['{"a":1,"b":2}', false, false])
      expect(situations[0], String(index)).toBe("fields-filled")
    }
    const { args, situations } = member([{ p: same, m: {} }, same], 1, [outer, pair], ["p", "m"])
    expect((args[0] as { readonly p: object }).p).toBe(args[1])
    expect(situations).toEqual(["aliases", "fields-filled"])
    expect(Array.from({ length: 8 }, (_, i) => member([{ p: same, m: {} }], i, [outer], ["p", "m"])).some(({ text, situations: seen }) => text === '{"p":{"b":2,"a":1},"m":{}}' && seen.includes("key-order"))).toBe(true)
  })

  it("does not call two equal records of another order one object, and shares the others", () => {
    const { args, situations } = keys([pair, pair], [{ a: 1, b: 2 }, { a: 1, b: 2 }], 3)
    expect(args[0]).not.toBe(args[1])
    expect(situations).toEqual(["key-order"])
    const four = keys([pair, pair, pair], Array(3).fill({ a: 1, b: 2 }), 3)
    expect(four.args[0]).toBe(four.args[2])
    expect(four.situations).toEqual(["aliases", "key-order"])
  })

  it("turns a variant of a union, with its tag", () => {
    const circleId = "t:m#Circle" as TypeId, shapeId = "t:m#Shape" as TypeId
    const shapes = valueCodec(typeTable([declOf(circleId, "Circle", field("a", num), field("b", num)), { k: "union", id: shapeId, name: "Shape", tagField: "kind", variants: [{ tag: "circle", record: circleId }] } as unknown as TsirTypeDecl]))
    const fn = fnOf([{ k: "ref", decl: shapeId } as TsirType])
    const { args } = calledWith(fn, makeCase(fn, [{ kind: "circle", a: 1, b: 2 }], 2, shapes), shapes)
    expect(Object.keys(args[0] as object)).toEqual(["kind", "b", "a"])
  })

  it("leaves a dictionary as the request has it, turns a record in a record, and does not count a record of one key", () => {
    const outer: TsirType = { k: "ref", decl: outerId } as TsirType
    const raw = { p: { a: 1, b: 2 }, m: { x: 1, y: 2 } }
    // The inner record is the first of the two.
    expect(keys([outer], [raw], 2).text).toEqual(['{"p":{"b":2,"a":1},"m":{"x":1,"y":2}}'])
    expect(keys([outer], [raw], 6).text).toEqual(['{"m":{"x":1,"y":2},"p":{"a":1,"b":2}}'])
    expect(called(fnOf([box]), [{ n: 1 }], 2).situations).toEqual([])
  })
})

describe("what an input holds is counted", () => {
  const of = (...args: readonly unknown[]): readonly string[] => [...inputSituations(args.map((x) => codec.encodeUntyped(x)))].sort()

  it("names each kind of number, and no other", () => {
    expect(of(0.25)).toEqual(["fraction"])
    expect(of(-0.25)).toEqual(["fraction"])
    expect(of(5e-324)).toEqual(["subnormal"])
    expect(of(2 ** -1022)).toEqual(["fraction"])
    expect(of(-0)).toEqual(["negative-zero"])
    expect(of(2 ** 53)).toEqual(["unsafe-integer"])
    expect(of(0, 1, 2 ** 53 - 1, Number.NaN, Infinity, -Infinity, "0.5", true, undefined, [undefined])).toEqual([])
  })

  it("looks into lists, objects, maps and sets, and counts a key that holds undefined", () => {
    expect(of([{ a: [0.5] }])).toEqual(["fraction"])
    expect(of(new Map([[0.5, 1]]))).toEqual(["fraction"])
    expect(of(new Map([["a", 0.5]]), new Set([2 ** 53]))).toEqual(["fraction", "unsafe-integer"])
    expect(of({ a: undefined })).toEqual(["undefined-key"])
    expect(of(new Map([["a", undefined]]))).toEqual(["undefined-key"])
    expect([...inputSituations([{ k: "variant", tag: "A", value: { k: "rec", fields: [["a", { k: "undef" }]] } }])]).toEqual(["undefined-key"])
  })
})

describe("hidden keys (T-P6-839): the way through the types, which says whether a case may have one, and the way through the values, which gives it, are the same", () => {
  const dictionary: TsirType = { k: "map", key: { k: "str" }, value: num, plain: true }
  const ref = (id: string): TsirType => ({ k: "ref", decl: id as TypeId })
  const record = (id: string, type: TsirType) => ({ k: "record", id: id as TypeId, name: id.slice(4), fields: [{ name: "d", type, optional: false, readonly: true }] }) as unknown as TsirTypeDecl
  const types = typeTable([Box, record("t:m#Holder", dictionary), { k: "alias", id: "t:m#Alias" as TypeId, name: "Alias", target: dictionary } as unknown as TsirTypeDecl])
  const at = { a: 1 }

  it.each<[string, TsirType, unknown, boolean]>([
    ["a dictionary", dictionary, at, true],
    ["an unknown", UNKNOWN_TYPE, at, true],
    ["an option", { k: "option", some: dictionary, none: "undef" }, at, true],
    ["a list", { k: "array", elem: dictionary, readonly: true }, [at], true],
    ["a tuple", { k: "tuple", elems: [num, dictionary], readonly: true } as TsirType, [1, at], true],
    ["a set", { k: "set", elem: dictionary, readonly: true } as TsirType, new Set([at]), true],
    ["a map", { k: "map", key: num, value: dictionary }, new Map([[1, at]]), true],
    ["an alias", ref("t:m#Alias"), at, true],
    ["a record", ref("t:m#Holder"), { d: at }, true],
    ["a record without one", box, { n: 1 }, false],
    ["a list of numbers", { k: "array", elem: num, readonly: true }, [1], false],
    ["a map of numbers", { k: "map", key: { k: "str" }, value: num }, new Map([["a", 1]]), false],
  ])("%s", (_name, type, value, holds) => {
    expect(holdsOpenObject([num, type], types)).toBe(holds)
    expect(hiddenKeys([0, value], [num, type], types, ["k"])).toEqual(holds ? [{ of: at, names: ["k"], value: 2 }] : [])
  })
})
