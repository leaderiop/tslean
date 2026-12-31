import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirField, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { arbitraryFor, argumentsArbitrary } from "../src/arbitrary.ts"

/** T-P6-277: DRT calls a function with values its declared types allow. Under `exactOptionalPropertyTypes` a key `k?: T`
 * that is there holds a `T`; before, the generator gave it `undefined` in half the cases, and a spread of such a record was
 * reported as a divergence (Node copies the `undefined` over the earlier key, the model reads an absent one). The field's
 * marker `admitsUndefined` (`tsir/0.19`) says where a present `undefined` is a value of the type: there it is still drawn,
 * for it is what checks that the front refuses every construct that tells it from an absent key. Fixed seed (PROTOCOL
 * §11.5). */

const SEED = 0x277
const RUNS = 300

const NUM: TsirType = { k: "num" }
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:x.ts#${name}` })
const optional = (name: string, type: TsirType, admitsUndefined: boolean): TsirField => ({ name, type, optional: true, ...(admitsUndefined ? { admitsUndefined: true } : {}) })
const record = (name: string, ...fields: TsirField[]): TsirTypeDecl => ({ k: "record", id: `t:x.ts#${name}`, name, fields, exact: true })
/** A field whose type is a declaration is written as an option (`mapPropertyField`), with and without the marker. */
const orUndefined = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })

const DECLS: readonly TsirTypeDecl[] = [
  record("In", { name: "v", type: NUM, optional: false }),
  // The keys `e…` are exact, the keys `u…` admit `undefined`.
  record("Both", optional("e", NUM, false), optional("u", NUM, true), optional("eRef", orUndefined(ref("In")), false), optional("uRef", orUndefined(ref("In")), true),
    optional("eList", { k: "array", elem: NUM, readonly: true }, false), optional("uList", { k: "array", elem: NUM, readonly: true }, true)),
  record("Holder", { name: "inner", type: ref("Both"), optional: false }, { name: "list", type: { k: "array", elem: ref("Both"), readonly: true }, optional: false },
    { name: "pair", type: { k: "tuple", elems: [ref("Both"), NUM], readonly: false }, optional: false }, { name: "by", type: { k: "map", key: { k: "str" }, value: ref("Both"), plain: true }, optional: false },
    { name: "maybe", type: orUndefined(ref("Both")), optional: false }),
  record("ShapeA", optional("e", NUM, false), optional("u", NUM, true)),
  record("ShapeB", { name: "side", type: NUM, optional: false }),
  { k: "union", id: "t:x.ts#Shape", name: "Shape", tagField: "k", variants: [{ tag: "a", record: "t:x.ts#ShapeA" }, { tag: "b", record: "t:x.ts#ShapeB" }] },
  { k: "typeofUnion", id: "t:x.ts#NumOrBoth", name: "NumOrBoth", members: [NUM, ref("Both")] },
  // A list that ends by an absent key, and one that ends by a present `undefined` too.
  record("ExactList", { name: "v", type: NUM, optional: false }, optional("eNext", orUndefined(ref("ExactList")), false)),
  record("OpenList", { name: "v", type: NUM, optional: false }, optional("uNext", orUndefined(ref("OpenList")), true)),
  // No finite value: a required field holds the record itself.
  record("Endless", { name: "next", type: ref("Endless"), optional: false }),
  record("HoldsEndless", optional("e", orUndefined(ref("Endless")), false), optional("u", orUndefined(ref("Endless")), true)),
]
const codec = valueCodec(typeTable(DECLS))
const samples = (ty: TsirType): unknown[] => fc.sample(arbitraryFor(ty, codec), { numRuns: RUNS, seed: SEED })

/** Per key of every plain object in `value`: how often it holds `undefined`, how often a value. */
function count(value: unknown, into: Map<string, { undef: number; held: number }> = new Map()): Map<string, { undef: number; held: number }> {
  if (Array.isArray(value)) value.forEach((item) => count(item, into))
  else if (typeof value === "object" && value !== null) {
    for (const [key, held] of Object.entries(value)) {
      const seen = into.get(key) ?? { undef: 0, held: 0 }
      into.set(key, held === undefined ? { ...seen, undef: seen.undef + 1 } : { ...seen, held: seen.held + 1 })
      count(held, into)
    }
  }
  return into
}

/** Every key `e…` of the samples is never `undefined`, every key `u…` sometimes, and both hold values. */
function expectMarked(values: readonly unknown[], keys: readonly string[]): void {
  const seen = count(values)
  for (const key of keys) {
    const at = seen.get(key)
    expect(at?.held ?? 0, `${key} holds a value`).toBeGreaterThan(0)
    if (key.startsWith("e")) expect(at?.undef, `${key} is never undefined`).toBe(0)
    else expect(at?.undef ?? 0, `${key} is undefined sometimes`).toBeGreaterThan(0)
  }
}

describe("a present optional key holds `undefined` only where its type admits it (T-P6-277)", () => {
  it("at every type of a field: a primitive, a reference, a list", () => {
    const values = samples(ref("Both"))
    expectMarked(values, ["e", "u", "eRef", "uRef", "eList", "uList"])
    // An absent key stays a case of each.
    for (const key of ["e", "u", "eRef", "uRef", "eList", "uList"]) expect(values.some((v) => !(key in (v as object))), key).toBe(true)
  })

  it("wherever the record stands: a field, a list, a tuple, a plain object, an option, a union's variant, a `typeof` union", () => {
    expectMarked(samples(ref("Holder")), ["e", "u", "eRef", "uRef"])
    for (const at of [{ k: "array", elem: ref("Both"), readonly: true }, orUndefined(ref("Both")), ref("NumOrBoth")] as const) expectMarked(samples(at), ["e", "u", "eRef", "uRef"])
    expectMarked(samples(ref("Shape")), ["e", "u"])
  })

  it("in a recursive record, down to the depth bound", () => {
    expectMarked(samples(ref("ExactList")), ["eNext"])
    expectMarked(samples(ref("OpenList")), ["uNext"])
  })

  it("the ties that copy values between positions bring no `undefined` to an exact key", () => {
    const calls = fc.sample(argumentsArbitrary([ref("Both"), ref("Both"), ref("Holder")], codec), { numRuns: RUNS, seed: SEED })
    expectMarked(calls, ["e", "u", "eRef", "uRef", "eList", "uList"])
  })

  it("a key whose type has no finite value is absent, or `undefined` where the type admits it", () => {
    const seen = count(samples(ref("HoldsEndless")))
    expect(seen.has("e")).toBe(false)
    expect(seen.get("u")).toMatchObject({ held: 0 })
    expect(seen.get("u")!.undef).toBeGreaterThan(0)
  })

  it("every sample inhabits its type, and the encoding keeps an absent key and an `undefined` one apart", () => {
    for (const x of samples(ref("Holder"))) expect(codec.inhabits(codec.encode(x, ref("Holder")), ref("Holder"))).toBeNull()
  })
})

describe("an optional field of `T | null` (T-P6-766)", () => {
  const both = (some: TsirType): TsirType => ({ k: "option", some, none: "both" })
  const decls: readonly TsirTypeDecl[] = [
    record("In", { name: "v", type: NUM, optional: false }),
    record("Nullable", optional("e", both(NUM), false), optional("eRef", both(ref("In")), false), optional("u", both(NUM), true)),
    record("Tail", { name: "v", type: NUM, optional: false }, optional("eNext", both(ref("Tail")), false)),
  ]
  const nullable = valueCodec(typeTable(decls))
  const drawn = (name: string): readonly Record<string, unknown>[] => fc.sample(arbitraryFor(ref(name), nullable), { numRuns: RUNS, seed: SEED }) as Record<string, unknown>[]

  it("is drawn without the key, with `null` and with a value, and with `undefined` only where the type admits it", () => {
    const values = drawn("Nullable")
    for (const key of ["e", "eRef", "u"]) {
      expect(values.some((v) => !(key in v)), `${key} absent`).toBe(true)
      expect(values.some((v) => v[key] === null), `${key} null`).toBe(true)
      expect(values.some((v) => v[key] !== null && v[key] !== undefined), `${key} a value`).toBe(true)
      expect(values.some((v) => key in v && v[key] === undefined), `${key} undefined`).toBe(key === "u")
    }
    expect(drawn("Tail").some((v) => v["eNext"] === null)).toBe(true)
  })

  it("is encoded apart: the missing key, `null` and a value", () => {
    const type = ref("Nullable")
    const texts = [{}, { e: null }, { e: 1 }].map((value) => JSON.stringify(nullable.encode(value, type)))
    expect(new Set(texts).size).toBe(3)
    for (const x of drawn("Nullable")) expect(nullable.inhabits(nullable.encode(x, type), type)).toBeNull()
  })
})
