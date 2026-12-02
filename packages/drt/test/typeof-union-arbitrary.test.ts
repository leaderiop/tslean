import * as fc from "fast-check"
import { describe, expect, it } from "vitest"

import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { arbitraryFor, correlate } from "../src/arbitrary.ts"

/* T-P6-08: DRT generates values of a union of primitive members (`typeofUnion`, tsir/0.7) by choosing a member and
 * generating that member's values; a correlation tie treats a position as one of the member its value's `typeof` names.
 * Every value inhabits the union (the arbitrary's invariant), every member kind is drawn, and a union with a `bigint`
 * member is refused with the codec's own text (no tsl-value/0 encoding). Recorded per PROTOCOL §11.5: a fixed seed. */

const SEED = 20261202
const RUNS = 300

const id = (name: string): string => `t:demo#${name}`
const ref = (name: string): TsirType => ({ k: "ref", decl: id(name) }) as TsirType
const decls = [
  { k: "typeofUnion", id: id("SN"), name: "SN", members: [{ k: "str" }, { k: "num" }] },
  { k: "typeofUnion", id: id("Mixed"), name: "Mixed", members: [ref("Color"), { k: "lit", value: 1 }, { k: "bool" }] },
  { k: "typeofUnion", id: id("Big"), name: "Big", members: [{ k: "num" }, { k: "bigint" }] },
  { k: "enum", id: id("Color"), name: "Color", members: ["red", "blue"] },
  { k: "record", id: id("Issue"), name: "Issue", fields: [{ name: "path", type: { k: "array", elem: ref("SN"), readonly: false }, optional: false }, { name: "label", type: ref("SN"), optional: true }], exact: true },
] as unknown as TsirTypeDecl[]
const codec = valueCodec(typeTable(decls))

const inhabits = (x: unknown, ty: TsirType): boolean => {
  const encoded = codec.encodeAt(x, ty)
  return encoded.ok && codec.inhabits(encoded.value, ty) === null
}

describe("DRT values of a union of primitive members (T-P6-08)", () => {
  it("draws every member kind, and every value inhabits the union", () => {
    const samples = fc.sample(arbitraryFor(ref("SN"), codec), { numRuns: RUNS, seed: SEED })
    for (const x of samples) expect(inhabits(x, ref("SN")), String(x)).toBe(true)
    expect(new Set(samples.map((x) => typeof x))).toEqual(new Set(["string", "number"]))
  })

  it("an enum member draws its members, a literal member its one value", () => {
    const samples = fc.sample(arbitraryFor(ref("Mixed"), codec), { numRuns: RUNS, seed: SEED })
    for (const x of samples) expect(inhabits(x, ref("Mixed")), String(x)).toBe(true)
    expect(new Set(samples)).toEqual(new Set(["red", "blue", 1, true, false]))
  })

  it("inside records and arrays (the zod issue `path: (string | number)[]` shape), both kinds appear", () => {
    const samples = fc.sample(arbitraryFor(ref("Issue"), codec, { maxLength: 4 }), { numRuns: RUNS, seed: SEED }) as { path: unknown[]; label?: unknown }[]
    for (const x of samples) expect(inhabits(x, ref("Issue"))).toBe(true)
    const kinds = new Set(samples.flatMap((x) => x.path.map((s) => typeof s)))
    expect(kinds).toEqual(new Set(["string", "number"]))
  })

  it("a correlation tie keeps each position inside its member's type", () => {
    const params = [ref("SN"), ref("SN"), { k: "str" }, ref("Mixed")] as TsirType[]
    const args = fc.sample(fc.tuple(arbitraryFor(params[0]!, codec), arbitraryFor(params[1]!, codec), arbitraryFor(params[2]!, codec), arbitraryFor(params[3]!, codec)), { numRuns: 100, seed: SEED })
    const ties = fc.sample(fc.array(fc.record({ group: fc.nat(), target: fc.nat(), source: fc.nat(), all: fc.boolean(), delta: fc.constantFrom(-1, 0, 1) }), { minLength: 1, maxLength: 3 }), { numRuns: 100, seed: SEED })
    for (const [i, a] of args.entries()) {
      const tied = correlate(a, params, codec, ties[i] as never)
      tied.forEach((x, k) => expect(inhabits(x, params[k]!), `${JSON.stringify(a)} -> ${JSON.stringify(tied)}`).toBe(true))
    }
  })

  it("a union with a bigint member has no generator: the codec's refusal", () => {
    expect(() => arbitraryFor(ref("Big"), codec)).toThrow(/type Big has no codec: member bigint: `bigint` has no tsl-value\/0 encoding/)
  })
})
