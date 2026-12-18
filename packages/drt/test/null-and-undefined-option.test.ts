import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { arbitraryFor } from "../src/arbitrary.ts"
import { compareValues } from "../src/compare.ts"

/** T-P6-56: the DRT generator produces both nils of `T | null | undefined` (the option whose `none` is `both`) and
 * present values, each encodable at the type; the comparator keeps `null` and `undefined` apart. */

const num: TsirType = { k: "num" }
const both: TsirType = { k: "option", some: num, none: "both" }
const types = typeTable([])
const codec = valueCodec(types)

describe("DRT over `T | null | undefined` (T-P6-56)", () => {
  it("draws `undefined`, `null` and present values, every one encodable and inhabiting the type", () => {
    const xs = fc.sample(arbitraryFor(both, codec), { numRuns: 400, seed: 56 })
    expect(xs).toContain(undefined)
    expect(xs).toContain(null)
    expect(xs.some((x) => typeof x === "number")).toBe(true)
    for (const x of xs) {
      const encoded = codec.encodeAt(x, both)
      expect(encoded.ok).toBe(true)
      if (encoded.ok) expect(codec.inhabits(encoded.value, both)).toBeNull()
    }
  })

  it("a `T | undefined` option still draws no `null`", () => {
    const xs = fc.sample(arbitraryFor({ k: "option", some: num, none: "undef" }, codec), { numRuns: 400, seed: 56 })
    expect(xs).not.toContain(null)
    expect(xs).toContain(undefined)
  })

  it("the comparator agrees on the same nil and reports `null` against `undefined` as a mismatch", () => {
    expect(compareValues({ k: "null" }, { k: "null" }, both, types)).toBeNull()
    expect(compareValues({ k: "undef" }, { k: "undef" }, both, types)).toBeNull()
    expect(compareValues({ k: "null" }, { k: "undef" }, both, types)).not.toBeNull()
    expect(compareValues({ k: "undef" }, { k: "null" }, both, types)).not.toBeNull()
    expect(compareValues({ k: "null" }, { k: "int", digits: "0" }, both, types)).not.toBeNull()
  })
})
