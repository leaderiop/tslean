import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { typeTable } from "../src/decls.ts"
import { decodeTsirProgram } from "../src/schema.ts"
import { SCHEMA_VERSION, TSIR_0_14, TSIR_0_15, versionAtLeast } from "../src/version.ts"
import type { TsirType } from "../src/schema.ts"
import { fromJson, toJson, TslValueError, valueCodec } from "../src/value.ts"

/** T-P6-56: `T | null | undefined` (the option whose `none` is `both`) has a tsl-value/0 form, `nilable`: `{undef}`,
 * `{null}` or the payload's own encoding (spec 009 §1). `T | null` alone and `null` are {null} too (T-P6-632). */

const num: TsirType = { k: "num" }
const both: TsirType = { k: "option", some: num, none: "both" }
const undef: TsirType = { k: "option", some: num, none: "undef" }
const nullOpt: TsirType = { k: "option", some: num, none: "null" }
const codec = valueCodec(typeTable([]))

describe("tsl-value/0: the two nils of `T | null | undefined` (T-P6-56)", () => {
  it("the form is `nilable` over the payload's; `T | null` alone is `nullable`", () => {
    expect(codec.form(both)).toEqual({ form: { k: "nilable", some: { k: "num" } } })
    expect(codec.form(undef)).toEqual({ form: { k: "option", some: { k: "num" } } })
    expect(codec.form(nullOpt)).toEqual({ form: { k: "nullable", some: { k: "num" } } })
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

  it("`{null}` inhabits only a type that names `null`, and its payload must be `true`", () => {
    expect(codec.inhabits({ k: "null" }, both)).toBeNull()
    expect(codec.inhabits({ k: "undef" }, both)).toBeNull()
    expect(codec.inhabits({ k: "null" }, undef)).not.toBeNull()
    expect(codec.inhabits({ k: "null" }, num)).not.toBeNull()
    expect(codec.inhabits({ k: "null" }, nullOpt)).toBeNull()
    expect(codec.inhabits({ k: "undef" }, nullOpt)).not.toBeNull()
    expect(codec.inhabits({ k: "null" }, { k: "null" })).toBeNull()
    expect(codec.inhabits({ k: "undef" }, { k: "null" })).not.toBeNull()
    expect(codec.inhabits({ k: "null" }, { k: "undef" })).not.toBeNull()
    expect(() => fromJson({ null: false })).toThrow(TslValueError)
  })

  it("`T | null` holds `null` and no `undefined`, `T | undefined` the reverse, and an untyped `null` has no encoding (T-P6-632)", () => {
    expect(codec.encodeAt(null, undef).ok).toBe(false)
    expect(codec.encodeAt(undefined, nullOpt).ok).toBe(false)
    for (const v of [null, 0, -4]) expect(codec.decode(codec.encode(v, nullOpt), nullOpt)).toBe(v)
    expect(codec.encode(null, nullOpt)).toEqual({ k: "null" })
    expect(codec.decode(codec.encode(null, { k: "null" }), { k: "null" })).toBeNull()
    expect(() => codec.encodeUntyped(null)).toThrow(TslValueError)
  })
})

describe("producers of the option of both nils write tsir/0.15 (T-P6-56, CCR-EL-346)", () => {
  const withBoth = (version: string): Record<string, unknown> => {
    const doc = JSON.parse(readFileSync(join(import.meta.dirname, "sample.tsir.json"), "utf8")) as { modules: { functions: { params: { type: unknown }[] }[] }[] } & Record<string, unknown>
    doc.modules[0]!.functions[0]!.params[0]!.type = both
    return { ...doc, schemaVersion: version }
  }

  it("a tsir/0.15 document carries it, and it survives the decode", () => {
    const decoded = decodeTsirProgram(withBoth(SCHEMA_VERSION))
    // Producers write tsir/0.15 or later (tsir/0.16, T-P6-22, still carries it).
    expect(versionAtLeast(SCHEMA_VERSION, TSIR_0_15)).toBe(true)
    expect(decoded.modules[0]!.functions[0]!.params[0]!.type).toEqual(both)
  })

  it("a tsir/0.14 document reads the same spelling (schema-valid in every version: no key, node or kind was added)", () => {
    expect(decodeTsirProgram(withBoth(TSIR_0_14)).modules[0]!.functions[0]!.params[0]!.type).toEqual(both)
  })
})
