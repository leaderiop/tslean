import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TypeId } from "@ts-lean/tsir"
import { arbitraryFor } from "../src/arbitrary.ts"
import { compareValues } from "../src/compare.ts"

/** T-P6-22: the DRT generator draws both members of a union of a string and an array of strings (`tsir/0.16`): strings
 * and arrays (the match array's with absent captures), every one encodable and inhabiting the union; the comparator
 * tells a string from an array. */

const str: TsirType = { k: "str" }
const id = (name: string): TypeId => `t:m.ts#${name}` as TypeId
const types = typeTable([
  { k: "typeofUnion", id: id("SA"), name: "SA", members: [str, { k: "array", elem: str, readonly: false }] },
  { k: "typeofUnion", id: id("SM"), name: "SM", members: [str, { k: "array", elem: { k: "option", some: str, none: "undef" }, readonly: false }] },
])
const codec = valueCodec(types)
const SA: TsirType = { k: "ref", decl: id("SA") }
const SM: TsirType = { k: "ref", decl: id("SM") }

describe("DRT over a union of a string and an array of strings (T-P6-22)", () => {
  for (const [name, type] of [["string | string[]", SA], ["string | string[] | RegExpMatchArray", SM]] as const) {
    it(`draws strings and arrays of \`${name}\`, every one encodable and inhabiting the union`, () => {
      const xs = fc.sample(arbitraryFor(type, codec), { numRuns: 400, seed: 22 })
      expect(xs.some((x) => typeof x === "string")).toBe(true)
      expect(xs.some((x) => Array.isArray(x))).toBe(true)
      expect(xs.some((x) => Array.isArray(x) && x.length > 0)).toBe(true)
      for (const x of xs) {
        const encoded = codec.encodeAt(x, type)
        expect(encoded.ok, JSON.stringify(x)).toBe(true)
        if (encoded.ok) expect(codec.inhabits(encoded.value, type)).toBeNull()
      }
    })
  }

  it("the match array's member also draws an absent capture", () => {
    const xs = fc.sample(arbitraryFor(SM, codec), { numRuns: 600, seed: 22 })
    expect(xs.some((x) => Array.isArray(x) && x.includes(undefined))).toBe(true)
  })

  it("the comparator agrees on equal values and reports a string against an array as a mismatch", () => {
    const one = codec.encode(["a"], SA)
    expect(compareValues(one, codec.encode(["a"], SA), SA, types)).toBeNull()
    expect(compareValues(codec.encode("a", SA), codec.encode("a", SA), SA, types)).toBeNull()
    expect(compareValues(codec.encode("a", SA), one, SA, types)).not.toBeNull()
    expect(compareValues(one, codec.encode(["b"], SA), SA, types)).not.toBeNull()
  })
})
