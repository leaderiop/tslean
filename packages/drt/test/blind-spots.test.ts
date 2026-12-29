import { describe, expect, it } from "vitest"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { calledWith, shareEqual } from "../src/as-called.ts"
import { makeCase } from "../src/run.ts"
import type { DrtFunction } from "../src/run.ts"

/* T-P6-313: the ways a case calls Node which its request does not show. The defects that only they find are in
 * packages/cli/test/drt-blind-spots.test.ts, which needs Lean. */

const num: TsirType = { k: "num" }
const boxId = "t:m#Box" as TypeId
const Box = { k: "record", id: boxId, name: "Box", fields: [{ name: "n", type: num, optional: false, readonly: true }] } as unknown as TsirTypeDecl
const box: TsirType = { k: "ref", decl: boxId } as TsirType
const codec = valueCodec(typeTable([Box]))
const fnOf = (params: readonly TsirType[], mutatesParams: readonly number[] = []): DrtFunction => ({ key: "v:m#f", params, mutatesParams }) as unknown as DrtFunction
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

  it("leaves an argument that the declaration writes unshared, inside and beside the others", () => {
    const boxes: TsirType = { k: "array", elem: box, readonly: true }
    const { args, situations } = called(fnOf([boxes, box], [0]), [[{ n: 1 }, { n: 1 }], { n: 1 }], 1)
    const [written, read] = args as [object[], object]
    expect(written[0]).not.toBe(written[1])
    expect(written).not.toContain(read)
    expect(situations).toEqual([])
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
