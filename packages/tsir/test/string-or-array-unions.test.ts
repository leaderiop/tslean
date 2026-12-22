import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { typeTable } from "../src/decls.ts"
import { TYPEOF_TAGS, decodeTsirModule, decodeTsirProgram, isArrayMember, typeofTagOfMember } from "../src/schema.ts"
import type { TsirType, TsirTypeDecl, TypeId } from "../src/schema.ts"
import { SCHEMA_VERSION, TSIR_0_15, TSIR_0_16, versionAtLeast } from "../src/version.ts"
import { valueCodec } from "../src/value.ts"

/** T-P6-22 (`tsir/0.16`, CCR-EL-347): a `typeofUnion` may hold one array member, of tag `object`: an array whose element
 * is of tag `string` (`str`, a string literal, a string enum) or the `undefined` option of one (the match array). Its
 * value is the array's own encoding `{arr}`, chosen by the value's kind as for the primitive members. */

const str: TsirType = { k: "str" }
const strings: TsirType = { k: "array", elem: str, readonly: false }
const matched: TsirType = { k: "array", elem: { k: "option", some: str, none: "undef" }, readonly: false }
const noEnum = (): boolean => false
const SA = "t:m.ts#StringOrArray" as TypeId
const union = (members: readonly TsirType[]): TsirTypeDecl => ({ k: "typeofUnion", id: SA, name: "StringOrArray", members })

describe("the member rule: an array of strings is a member of tag `object` (T-P6-22)", () => {
  it("`object` is the last tag", () => {
    expect([...TYPEOF_TAGS]).toEqual(["string", "number", "bigint", "boolean", "object"])
  })

  it("an array of `str`, of a string literal, of a string enum, and of the `undefined` option of one, read-only or not", () => {
    const isEnum = (id: string): boolean => id === "t:m.ts#E"
    for (const elem of [str, { k: "lit", value: "a" }, { k: "ref", decl: "t:m.ts#E" }, { k: "option", some: str, none: "undef" }] as TsirType[]) {
      for (const readonly of [false, true]) expect(typeofTagOfMember({ k: "array", elem, readonly }, isEnum), JSON.stringify(elem)).toBe("object")
    }
  })

  it("no other array: of numbers, of `null`-options, of arrays, of a non-enum reference; nor a tuple", () => {
    const others: TsirType[] = [
      { k: "array", elem: { k: "num" }, readonly: false },
      { k: "array", elem: { k: "option", some: str, none: "null" }, readonly: false },
      { k: "array", elem: { k: "option", some: str, none: "both" }, readonly: false },
      { k: "array", elem: strings, readonly: false },
      { k: "array", elem: { k: "ref", decl: "t:m.ts#R" as TypeId }, readonly: false },
      { k: "tuple", elems: [str], readonly: false },
    ]
    for (const t of others) {
      expect(typeofTagOfMember(t, noEnum), JSON.stringify(t)).toBeUndefined()
      expect(isArrayMember(t, noEnum), JSON.stringify(t)).toBe(false)
    }
  })
})

describe("the decoder accepts the array member from tsir/0.16 on, once (T-P6-22)", () => {
  const sampleModule = (): Record<string, unknown> => {
    const doc = JSON.parse(readFileSync(join(import.meta.dirname, "sample.tsir.json"), "utf8")) as { modules: Record<string, unknown>[] }
    return doc.modules[0]!
  }
  const withMembers = (members: readonly TsirType[]): Record<string, unknown> => {
    const m = sampleModule()
    return { ...m, types: [...(m["types"] as unknown[]), { ...union(members), id: `t:${String(m["path"])}#StringOrArray` }] }
  }

  it("producers write tsir/0.16 or later (tsir/0.17, T-P6-57, still carries it)", () => {
    expect(versionAtLeast(SCHEMA_VERSION, TSIR_0_16)).toBe(true)
  })

  it("a tsir/0.16 module carries `string | string[]` and the match array's union", () => {
    expect(() => decodeTsirModule(TSIR_0_16, withMembers([str, strings]))).not.toThrow()
    expect(() => decodeTsirModule(TSIR_0_16, withMembers([str, matched]))).not.toThrow()
    expect(() => decodeTsirModule(TSIR_0_16, withMembers([{ k: "num" }, strings]))).not.toThrow()
  })

  it("a tsir/0.15 module with an array member is refused by its version", () => {
    expect(() => decodeTsirModule(TSIR_0_15, withMembers([str, strings]))).toThrow(/does not carry an array member of a typeofUnion \(tsir\/0\.16\)/)
  })

  it("two array members, an array before a primitive, and an array of numbers are refused", () => {
    expect(() => decodeTsirModule(TSIR_0_16, withMembers([str, strings, matched]))).toThrow(/distinct and in the order/)
    expect(() => decodeTsirModule(TSIR_0_16, withMembers([strings, str]))).toThrow(/distinct and in the order/)
    expect(() => decodeTsirModule(TSIR_0_16, withMembers([str, { k: "array", elem: { k: "num" }, readonly: false }]))).toThrow(/has no fixed typeof tag/)
  })

  it("a whole program document under tsir/0.16 reads it too", () => {
    const doc = JSON.parse(readFileSync(join(import.meta.dirname, "sample.tsir.json"), "utf8")) as Record<string, unknown> & { modules: Record<string, unknown>[] }
    const program = { ...doc, modules: [withMembers([str, strings]), ...doc.modules.slice(1)] }
    expect(() => decodeTsirProgram(program)).not.toThrow()
    expect(() => decodeTsirProgram({ ...program, schemaVersion: TSIR_0_15 })).toThrow(/tsir\/0\.16/)
  })
})

describe("tsl-value/0: the array member's value is the array's own encoding (T-P6-22)", () => {
  const codecFor = (members: readonly TsirType[]) => valueCodec(typeTable([union(members)]))
  const ref: TsirType = { k: "ref", decl: SA }

  it("the form lists the array member with its tag", () => {
    expect(codecFor([str, strings]).form(ref)).toEqual({ form: { k: "typeofUnion", decl: SA, members: [{ tag: "string", form: { k: "str" } }, { tag: "object", form: { k: "list", elem: { k: "str" } } }] } })
  })

  it("encodes a string and an array by their kinds, and decodes each back", () => {
    const codec = codecFor([str, strings])
    expect(codec.encode("ab", ref)).toEqual({ k: "str", value: "ab" })
    expect(codec.encode(["a", "b"], ref)).toEqual({ k: "arr", items: [{ k: "str", value: "a" }, { k: "str", value: "b" }] })
    for (const v of ["", "1.2", [], ["1", "2"]]) expect(codec.decode(codec.encode(v, ref), ref)).toEqual(v)
  })

  it("the match array's member keeps an absent capture", () => {
    const codec = codecFor([str, matched])
    expect(codec.encode(["1.2", undefined], ref)).toEqual({ k: "arr", items: [{ k: "str", value: "1.2" }, { k: "undef" }] })
    expect(codec.decode(codec.encode(["1.2", undefined], ref), ref)).toEqual(["1.2", undefined])
  })

  it("an object that is no array, `null`, and an array of another element have no encoding; a list inhabits only through the array member", () => {
    const codec = codecFor([str, strings])
    expect(codec.encodeAt({ length: 0 }, ref).ok).toBe(false)
    expect(codec.encodeAt(null, ref).ok).toBe(false)
    expect(codec.encodeAt([1], ref).ok).toBe(false)
    expect(codec.inhabits({ k: "arr", items: [] }, ref)).toBeNull()
    expect(codec.inhabits({ k: "arr", items: [{ k: "int", digits: "1" }] }, ref)).not.toBeNull()
    const primitive = codecFor([str, { k: "num" }])
    expect(primitive.encodeAt(["a"], ref).ok).toBe(false)
    expect(primitive.inhabits({ k: "arr", items: [] }, ref)).not.toBeNull()
  })
})
