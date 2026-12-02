import * as fc from "fast-check"
import { describe, expect, it } from "vitest"

import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { arbitraryFor, correlate } from "../src/arbitrary.ts"
import { compareValues, undeclaredFields } from "../src/compare.ts"

/* T-P6-14: DRT generates values of a union discriminated by a boolean literal property (`success: true | false`,
 * tsir/0.8) with the boolean itself in the tag field, so every value inhabits the union and both variants are drawn; a
 * correlation tie reads a position's variant by its boolean tag; the comparer names a `{variant}` by its tag's name
 * (`"true"`). Recorded per PROTOCOL §11.5: a fixed seed. */

const SEED = 20261214
const RUNS = 300

const id = (name: string): string => `t:demo#${name}`
const ref = (name: string): TsirType => ({ k: "ref", decl: id(name) }) as TsirType
const decls = [
  { k: "record", id: id("Ok"), name: "Ok", fields: [{ name: "data", type: { k: "num" }, optional: false }], exact: true },
  { k: "record", id: id("Err"), name: "Err", fields: [{ name: "error", type: { k: "str" }, optional: false }], exact: true },
  { k: "union", id: id("Safe"), name: "Safe", tagField: "success", variants: [{ tag: true, record: id("Ok") }, { tag: false, record: id("Err") }] },
] as unknown as TsirTypeDecl[]
const codec = valueCodec(typeTable(decls))

const inhabits = (x: unknown, ty: TsirType): boolean => {
  const encoded = codec.encodeAt(x, ty)
  return encoded.ok && codec.inhabits(encoded.value, ty) === null
}

describe("DRT values of a boolean-tagged union (T-P6-14)", () => {
  it("draws both variants, the tag a boolean, and every value inhabits the union", () => {
    const samples = fc.sample(arbitraryFor(ref("Safe"), codec), { numRuns: RUNS, seed: SEED }) as Record<string, unknown>[]
    for (const x of samples) expect(inhabits(x, ref("Safe")), JSON.stringify(x)).toBe(true)
    expect(new Set(samples.map((x) => x["success"]))).toEqual(new Set([true, false]))
  })

  it("a correlation tie keeps each position inside its variant's record", () => {
    const params = [ref("Safe"), ref("Safe"), { k: "num" }] as TsirType[]
    const args = fc.sample(fc.tuple(arbitraryFor(params[0]!, codec), arbitraryFor(params[1]!, codec), arbitraryFor(params[2]!, codec)), { numRuns: 100, seed: SEED })
    const ties = fc.sample(fc.array(fc.record({ group: fc.nat(), target: fc.nat(), source: fc.nat(), all: fc.boolean(), delta: fc.constantFrom(-1, 0, 1) }), { minLength: 1, maxLength: 3 }), { numRuns: 100, seed: SEED })
    for (const [i, a] of args.entries()) {
      const tied = correlate(a, params, codec, ties[i] as never)
      tied.forEach((x, k) => expect(inhabits(x, params[k]!), `${JSON.stringify(a)} -> ${JSON.stringify(tied)}`).toBe(true))
    }
  })

  it("the comparer reads a `{variant}` by its tag's name, and a Node value's variant by its boolean tag", () => {
    const types = typeTable(decls)
    const ok = codec.encode({ success: true, data: 1 }, ref("Safe"))
    expect(compareValues(ok, ok, ref("Safe"), types)).toBeNull()
    expect(compareValues(ok, codec.encode({ success: true, data: 2 }, ref("Safe")), ref("Safe"), types)).toMatch(/<true>/)
    expect(undeclaredFields({ success: false, error: "e" }, ref("Safe"), types)).toEqual([])
    expect(undeclaredFields({ success: false, error: "e", extra: 1 }, ref("Safe"), types)).toEqual(["$.extra: undeclared field on the Node value"])
  })
})
