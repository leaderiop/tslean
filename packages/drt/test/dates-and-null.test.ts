import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import { MAX_TIME_VALUE, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { DATE_VALUE_TYPE } from "@ts-lean/tsir/builtins"
import { arbitraryFor, argumentsArbitrary } from "../src/arbitrary.ts"
import { calledWith } from "../src/as-called.ts"
import { compareValues, recordClassPaths } from "../src/compare.ts"
import { lastChanges, zoneOf } from "../src/zones.ts"
import { makeCase } from "../src/run.ts"
import type { DrtFunction } from "../src/run.ts"

/* T-P6-632: a `Date` and `null` are drawn, given to Node and compared, and what makes two of them different is seen. */

const NUM: TsirType = { k: "num" }
const NULL_OPTION: TsirType = { k: "option", some: NUM, none: "null" }
const SPAN = "t:m.ts#Span" as TypeId
const EITHER = "t:m.ts#Either" as TypeId
const types = typeTable([
  { k: "record", id: SPAN, name: "Span", exact: true, fields: [{ name: "at", type: DATE_VALUE_TYPE, optional: false }, { name: "n", type: NUM, optional: false }] },
  { k: "typeofUnion", id: EITHER, name: "Either", members: [{ k: "str" }, DATE_VALUE_TYPE] },
] as unknown as TsirTypeDecl[])
const codec = valueCodec(types)
const ref = (decl: TypeId): TsirType => ({ k: "ref", decl })
const fnOf = (params: readonly TsirType[]): DrtFunction => ({
  key: "v:m.ts#f", module: "m.ts", name: "f", kind: "function", exported: true, params, result: NUM, throws: null, refused: null, modulePath: "/nowhere/m.ts", mutatesParams: [], mutatesCaptures: false, async: false,
})

describe("a drawn `Date`", () => {
  const drawn = (fc.sample(arbitraryFor(DATE_VALUE_TYPE, codec), { numRuns: 1000, seed: 632 }) as Date[]).map((d) => d.getTime())

  it("is often the invalid one, and both ends of the range, dates before 1970 and the last millisecond of a day are among them", () => {
    const share = drawn.filter(Number.isNaN).length / drawn.length
    expect(share).toBeGreaterThan(0.06)
    expect(share).toBeLessThan(0.25)
    for (const t of [MAX_TIME_VALUE, -MAX_TIME_VALUE]) expect(drawn).toContain(t)
    expect(drawn.some((t) => t < 0)).toBe(true)
    expect(drawn.some((t) => t % 86_400_000 === 86_399_999)).toBe(true)
    expect(drawn.some((t) => new Date(t).getUTCMonth() === 1 && new Date(t).getUTCDate() === 29)).toBe(true)
  })

  it("is an object of its own in every place, and two of one case are often the same moment or one millisecond apart", () => {
    const cases = fc.sample(argumentsArbitrary([DATE_VALUE_TYPE, DATE_VALUE_TYPE, ref(SPAN)], codec), { numRuns: 1000, seed: 632 }) as [Date, Date, { at: Date }][]
    const apart = cases.map(([a, b]) => Math.abs(a.getTime() - b.getTime()))
    expect(apart.filter((ms) => ms === 0).length).toBeGreaterThan(20)
    expect(apart.filter((ms) => ms === 1).length).toBeGreaterThan(20)
    for (const [a, b, { at }] of cases) expect(new Set([a, b, at]).size).toBe(3)
  })
})

describe("a `Date` in a zone that changes its clock", () => {
  it("is often near its last changes: on either side of each, to the millisecond", async () => {
    const changes = lastChanges((await zoneOf("Europe/Paris")).table, 4)
    expect(changes.map((t) => new Date(t).toISOString())).toEqual(["2039-03-27T01:00:00.000Z", "2039-10-30T01:00:00.000Z", "2040-03-25T01:00:00.000Z", "2040-10-28T01:00:00.000Z"])
    const drawn = (fc.sample(arbitraryFor(DATE_VALUE_TYPE, codec, { literals: { instants: changes } }), { numRuns: 1000, seed: 632 }) as Date[]).map((d) => d.getTime())
    for (const at of changes) {
      const near = drawn.map((t) => t - at).filter((ms) => Math.abs(ms) <= 3 * 3600_000 + 1)
      expect(near.filter((ms) => ms < 0).length).toBeGreaterThan(20)
      expect(near.filter((ms) => ms >= 0).length).toBeGreaterThan(20)
    }
    for (const ms of [-1, 0]) expect(changes.some((at) => drawn.includes(at + ms))).toBe(true)
    expect(lastChanges((await zoneOf("UTC")).table, 4)).toEqual([])
  })
})

describe("`null`", () => {
  it("is what an absent `T | null` is drawn as, and `undefined` never is", () => {
    const drawn = fc.sample(arbitraryFor(NULL_OPTION, codec), { numRuns: 300, seed: 632 })
    expect(drawn).toContain(null)
    expect(drawn).not.toContain(undefined)
    expect(fc.sample(arbitraryFor({ k: "null" }, codec), { numRuns: 5, seed: 632 })).toEqual([null, null, null, null, null])
  })

  it("is not equal to `undefined`, at a type or without one", () => {
    for (const type of [NULL_OPTION, null]) {
      expect(compareValues({ k: "null" }, { k: "null" }, type, types)).toBeNull()
      expect(compareValues({ k: "undef" }, { k: "null" }, type, types)).not.toBeNull()
      expect(compareValues({ k: "null" }, { k: "undef" }, type, types)).not.toBeNull()
    }
  })
})

describe("the comparison of two dates", () => {
  it("sees one millisecond, and tells the invalid date from every other value", () => {
    const at = (time: string | null) => ({ k: "date", time }) as const
    expect(compareValues(at("5"), at("5"), DATE_VALUE_TYPE, types)).toBeNull()
    expect(compareValues(at(null), at(null), DATE_VALUE_TYPE, types)).toBeNull()
    for (const [a, b] of [[at("5"), at("6")], [at("0"), at(null)], [at(null), at("0")], [at("0"), { k: "int", digits: "0" }], [at(null), { k: "nan" }], [at(null), { k: "null" }]] as const) expect(compareValues(a, b, DATE_VALUE_TYPE, types), JSON.stringify([a, b])).not.toBeNull()
  })

  it("takes a `Date` for the value of the model only where the type says it is one", () => {
    expect([...recordClassPaths({ at: new Date(0), n: 1 }, ref(SPAN), types)]).toEqual([["$", "Span"], ["$.at", "Date"]])
    expect([...recordClassPaths([new Date(0)], { k: "array", elem: { k: "option", some: ref(EITHER), none: "null" }, readonly: true }, types)]).toEqual([["$[0]", "Date"]])
    for (const type of [NUM, { k: "opaque", origin: { k: "lib", name: "x" } } as TsirType, null]) expect(recordClassPaths(new Date(0), type, types).size).toBe(0)
    expect([...recordClassPaths({ at: 1, n: new Date(0) }, ref(SPAN), types).keys()]).toEqual(["$"])
  })
})

describe("the arguments of a case", () => {
  it("make one object of two dates only when they are the same moment", () => {
    const fn = fnOf([DATE_VALUE_TYPE, DATE_VALUE_TYPE, DATE_VALUE_TYPE])
    const given = (...times: number[]) => calledWith(fn, makeCase(fn, times.map((t) => new Date(t)), 1, codec), codec)
    const { args: [a, b, c], situations } = given(5, 6, 5)
    expect(situations).toEqual(["aliases"])
    expect([a === c, a === b]).toEqual([true, false])
    expect([a, b, c]).toEqual([new Date(5), new Date(6), new Date(5)])
    expect(given(1, 2, Number.NaN).situations).toEqual([])
  })
})
