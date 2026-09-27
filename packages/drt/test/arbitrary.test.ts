import * as fc from "fast-check"
import { describe, expect, it } from "vitest"

import { decodeValue, encodeValue, fromJson, toJson } from "@ts-lean/tsir"
import type { TsirType, ValueTypeContext } from "@ts-lean/tsir"
import { arbitraryFor, heapShapedFor, SPECIAL_NUMBERS } from "../src/index.ts"

// Recorded per PROTOCOL §11.5: every run uses this fixed seed and logs it
// with its case count, so any failure is reproducible.
const SEED = 20260927
const RUNS = 400

const isSpecial = (x: number): boolean =>
  SPECIAL_NUMBERS.some((special) => Object.is(special, x) || special === x)

const numTy: TsirType = { k: "num" }
const strTy: TsirType = { k: "str" }

const listDecl = {
  k: "record",
  id: "t:demo#List",
  name: "List",
  fields: [
    { name: "value", type: numTy, optional: false },
    { name: "next", type: { k: "ref", decl: "t:demo#List" }, optional: true },
  ],
  exact: true,
} as const

const circleDecl = {
  k: "record",
  id: "t:demo#Circle",
  name: "Circle",
  fields: [{ name: "radius", type: numTy, optional: false }],
  exact: true,
} as const

const squareDecl = {
  k: "record",
  id: "t:demo#Square",
  name: "Square",
  fields: [{ name: "side", type: numTy, optional: false }],
  exact: true,
} as const

const shapeDecl = {
  k: "union",
  id: "t:demo#Shape",
  name: "Shape",
  tagField: "kind",
  variants: [
    { tag: "circle", record: "t:demo#Circle" },
    { tag: "square", record: "t:demo#Square" },
  ],
} as const

const userDecl = {
  k: "record",
  id: "t:demo#User",
  name: "User",
  fields: [
    { name: "id", type: numTy, optional: false },
    { name: "nick", type: strTy, optional: true },
  ],
  exact: true,
} as const

const ctx: ValueTypeContext = {
  resolve: (id) => {
    if (id === listDecl.id) return listDecl
    if (id === circleDecl.id) return circleDecl
    if (id === squareDecl.id) return squareDecl
    if (id === shapeDecl.id) return shapeDecl
    if (id === userDecl.id) return userDecl
    return undefined
  },
}

function chainDepth(value: unknown): number {
  let depth = 0
  let node = value
  while (typeof node === "object" && node !== null && "next" in node) {
    depth += 1
    node = (node as { next: unknown }).next
    if (typeof node !== "object" || node === null) break
  }
  return depth
}

describe("arbitraryFor number weighting", () => {
  it("samples at least 10% special and boundary numbers", () => {
    console.log(`[drt] number weighting seed=${SEED} cases=${RUNS}`)
    const samples = fc.sample(arbitraryFor(numTy, ctx), { numRuns: RUNS, seed: SEED })
    const specials = samples.filter((x): x is number => typeof x === "number" && isSpecial(x))
    expect(specials.length / RUNS).toBeGreaterThanOrEqual(0.1)
  })

  it("fires the negative-zero, NaN and infinity corners", () => {
    const samples = fc.sample(arbitraryFor(numTy, ctx), { numRuns: RUNS, seed: SEED })
    expect(samples.some((x) => Object.is(x, -0))).toBe(true)
    expect(samples.some((x) => typeof x === "number" && Number.isNaN(x))).toBe(true)
    expect(samples.includes(Infinity) || samples.includes(-Infinity)).toBe(true)
    const negZeroEncoded = encodeValue(-0, numTy, ctx)
    expect(negZeroEncoded).toEqual({ k: "negZero" })
    const nanEncoded = encodeValue(NaN, numTy, ctx)
    expect(nanEncoded).toEqual({ k: "nan" })
  })
})

describe("arbitraryFor recursive types", () => {
  it("respects the declared depth bound via fc.letrec", () => {
    const cases = 300
    console.log(`[drt] recursion depth seed=${SEED} cases=${cases}`)
    const samples = fc.sample(arbitraryFor({ k: "ref", decl: listDecl.id }, ctx, { maxDepth: 3 }), {
      numRuns: cases,
      seed: SEED,
    })
    const depths = samples.map(chainDepth)
    expect(Math.max(...depths)).toBeLessThanOrEqual(3)
    expect(depths.some((d) => d >= 2)).toBe(true)
  })
})

describe("arbitraryFor optional record fields", () => {
  it("generates both absent keys and undefined values", () => {
    const cases = 300
    const samples = fc.sample(
      arbitraryFor({ k: "ref", decl: userDecl.id }, ctx, { maxDepth: 2 }),
      { numRuns: cases, seed: SEED },
    )
    const records = samples.filter(
      (v): v is Record<string, unknown> => typeof v === "object" && v !== null,
    )
    const absent = records.filter((r) => !("nick" in r))
    const undefinedValued = records.filter((r) => "nick" in r && r.nick === undefined)
    expect(absent.length).toBeGreaterThan(0)
    expect(undefinedValued.length).toBeGreaterThan(0)
  })
})

describe("arbitraryFor discriminated unions", () => {
  it("fires every variant tag", () => {
    const samples = fc.sample(
      arbitraryFor({ k: "ref", decl: shapeDecl.id }, ctx, { maxDepth: 2 }),
      { numRuns: 200, seed: SEED },
    )
    const tags = samples.map((v) => (v as { kind: string }).kind)
    expect(tags).toContain("circle")
    expect(tags).toContain("square")
  })
})

describe("arbitraryFor round-trip oracle", () => {
  const matrix: ReadonlyArray<readonly [string, TsirType]> = [
    ["num", numTy],
    ["str", strTy],
    ["bool", { k: "bool" }],
    ["array of num", { k: "array", elem: numTy, readonly: false }],
    ["map str->num", { k: "map", key: strTy, value: numTy }],
    ["set of num", { k: "set", elem: numTy }],
    ["option num", { k: "option", some: numTy, none: "undef" }],
    ["tuple", { k: "tuple", elems: [numTy, strTy], readonly: false }],
    ["literal", { k: "lit", value: "fixed" }],
    ["record with optional", { k: "ref", decl: userDecl.id }],
    ["union", { k: "ref", decl: shapeDecl.id }],
  ]

  for (const [label, ty] of matrix) {
    it(`round-trips generated ${label} values through tsl-value/0`, () => {
      const arb = arbitraryFor(ty, ctx)
      const samples = fc.sample(arb, { numRuns: 100, seed: SEED })
      for (const value of samples) {
        const encodedFirst = toJson(encodeValue(value, ty, ctx))
        const text = JSON.stringify(encodedFirst)
        const decoded = decodeValue(fromJson(JSON.parse(text)), ty, ctx)
        const encodedSecond = toJson(encodeValue(decoded, ty, ctx))
        expect(JSON.stringify(encodedSecond)).toBe(text)
      }
    })
  }
})

describe("heap-shaped generation", () => {
  it("aliases array elements so identity handling is exercised", () => {
    const elemTy: TsirType = { k: "ref", decl: userDecl.id }
    const samples = fc.sample(heapShapedFor({ k: "array", elem: elemTy, readonly: false }, ctx), {
      numRuns: 200,
      seed: SEED,
    })
    const arrays = samples.filter((v): v is unknown[] => Array.isArray(v) && v.length >= 2)
    const aliased = arrays.filter(([first, second]) => Object.is(first, second))
    expect(aliased.length).toBeGreaterThan(0)
    for (const [first, second] of aliased) {
      expect(second).toBe(first)
    }
  })
})

describe("arbitraryFor refusals", () => {
  it("refuses function, library-model, opaque and bigint types", () => {
    expect(() => arbitraryFor({ k: "fn", params: [], result: numTy, throws: null }, ctx)).toThrow(
      /outside DRT generation/,
    )
    expect(() =>
      arbitraryFor({ k: "lib", model: "Effect" as never, args: [] }, ctx),
    ).toThrow(/outside DRT generation/)
    expect(() => arbitraryFor({ k: "opaque", origin: "unknown" as never }, ctx)).toThrow(
      /outside DRT generation/,
    )
    expect(() => arbitraryFor({ k: "bigint" }, ctx)).toThrow(/bigint/)
  })

  it("refuses unresolved declarations", () => {
    expect(() => arbitraryFor({ k: "ref", decl: "t:demo#Missing" }, ctx)).toThrow(/unresolved/)
  })
})
