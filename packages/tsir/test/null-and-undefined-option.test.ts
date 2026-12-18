import { describe, expect, it } from "vitest"
import { typeTable } from "../src/decls.ts"
import type { TsirType } from "../src/schema.ts"
import { FORM_REFUSALS, fromJson, toJson, TslValueError, valueCodec } from "../src/value.ts"

/** T-P6-56: `T | null | undefined` (the option whose `none` is `both`) has a tsl-value/0 form, `nilable`: `{undef}`,
 * `{null}` or the payload's own encoding (spec 009 §1). `null` stays refused everywhere else. */

const num: TsirType = { k: "num" }
const both: TsirType = { k: "option", some: num, none: "both" }
const undef: TsirType = { k: "option", some: num, none: "undef" }
const nullOpt: TsirType = { k: "option", some: num, none: "null" }
const codec = valueCodec(typeTable([]))

describe("tsl-value/0: the two nils of `T | null | undefined` (T-P6-56)", () => {
  it("the form is `nilable` over the payload's; `T | null` alone keeps its refusal", () => {
    expect(codec.form(both)).toEqual({ form: { k: "nilable", some: { k: "num" } } })
    expect(codec.form(undef)).toEqual({ form: { k: "option", some: { k: "num" } } })
    expect(codec.form(nullOpt)).toEqual({ refused: FORM_REFUSALS.option("null") })
  })

  it("encodes and decodes `undefined`, `null` and a present value, each to its own wire form", () => {
    expect(codec.encode(undefined, both)).toEqual({ k: "undef" })
    expect(codec.encode(null, both)).toEqual({ k: "null" })
    expect(codec.encode(3, both)).toEqual({ k: "int", digits: "3" })
    expect(toJson({ k: "null" })).toEqual({ null: true })
    expect(fromJson({ null: true })).toEqual({ k: "null" })
    expect(codec.decode({ k: "null" }, both)).toBeNull()
    expect(codec.decode({ k: "undef" }, both)).toBeUndefined()
    expect(codec.decode({ k: "int", digits: "3" }, both)).toBe(3)
    for (const v of [undefined, null, 0, -4]) expect(codec.decode(codec.encode(v, both), both)).toBe(v)
  })

  it("`{null}` inhabits only the `T | null | undefined` option, and its payload must be `true`", () => {
    expect(codec.inhabits({ k: "null" }, both)).toBeNull()
    expect(codec.inhabits({ k: "undef" }, both)).toBeNull()
    expect(codec.inhabits({ k: "null" }, undef)).not.toBeNull()
    expect(codec.inhabits({ k: "null" }, num)).not.toBeNull()
    expect(() => fromJson({ null: false })).toThrow(TslValueError)
  })

  it("`null` has no encoding at `T | undefined`, at `T | null`, or untyped", () => {
    expect(codec.encodeAt(null, undef).ok).toBe(false)
    expect(codec.encodeAt(null, nullOpt).ok).toBe(false)
    expect(() => codec.encodeUntyped(null)).toThrow(TslValueError)
  })
})
