import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { DATE_VALUE_TYPE, ERROR_VALUE_TYPE } from "../src/builtins/index.ts"
import { typeTable } from "../src/decls.ts"
import { decodeTsirModule, decodeTsirProgram, isDateMember, typeofTagOfMember } from "../src/schema.ts"
import type { TsirType, TsirTypeDecl, TypeId } from "../src/schema.ts"
import { SCHEMA_VERSION, TSIR_0_16, TSIR_0_17, versionAtLeast } from "../src/version.ts"
import { valueCodec } from "../src/value.ts"

/** T-P6-57 (`tsir/0.17`, CCR-EL-360): a `typeofUnion` may hold the ES-lib `Date` as its member of tag `object` (`string |
 * Date`), and a `typeTest` has the operation `instanceof`, whose constructor is `"Date"`. A union with a `Date` member has
 * a tsl-value/0 form (T-P6-632): `{date}` for that member. */

const str: TsirType = { k: "str" }
const strings: TsirType = { k: "array", elem: str, readonly: false }
const SD = "t:m.ts#StringOrDate" as TypeId
const union = (members: readonly TsirType[]): TsirTypeDecl => ({ k: "typeofUnion", id: SD, name: "StringOrDate", members })

const sampleDoc = () => JSON.parse(readFileSync(join(import.meta.dirname, "sample.tsir.json"), "utf8")) as Record<string, unknown> & { modules: Record<string, unknown>[] }
const withMembers = (members: readonly TsirType[]): Record<string, unknown> => {
  const m = sampleDoc().modules[0]!
  return { ...m, types: [...(m["types"] as unknown[]), { ...union(members), id: `t:${String(m["path"])}#StringOrDate` }] }
}

/** The sample's first module with every `typeTest` node made `patch`. */
function withTest(patch: Record<string, unknown>): Record<string, unknown> {
  let seen = 0
  const visit = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(visit)
    if (value === null || typeof value !== "object") return value
    const node = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, visit(v)]))
    if (node["k"] !== "typeTest") return node
    seen += 1
    return { ...node, ...patch }
  }
  const out = visit(sampleDoc().modules[0]!) as Record<string, unknown>
  expect(seen).toBeGreaterThan(0)
  return out
}

describe("the member rule: the ES-lib `Date` is a member of tag `object` (T-P6-57)", () => {
  it("by origin: no other opaque type, and no array", () => {
    const noEnum = (): boolean => false
    expect(isDateMember(DATE_VALUE_TYPE)).toBe(true)
    expect(typeofTagOfMember(DATE_VALUE_TYPE, noEnum)).toBe("object")
    const others: TsirType[] = [
      ERROR_VALUE_TYPE,
      { k: "opaque", origin: { k: "package", pkg: "es", module: "Date", export: "Date" } },
      { k: "ref", decl: SD },
      strings,
    ]
    for (const t of others) expect(isDateMember(t), JSON.stringify(t)).toBe(false)
    expect(typeofTagOfMember(ERROR_VALUE_TYPE, noEnum)).toBeUndefined()
  })
})

describe("the decoder accepts the `Date` member and the `instanceof` test from tsir/0.17 on (T-P6-57)", () => {
  it("producers write tsir/0.17 or later", () => {
    expect(versionAtLeast(SCHEMA_VERSION, TSIR_0_17)).toBe(true)
  })

  it("a tsir/0.17 module carries `string | Date`; a tsir/0.16 one is refused by its version", () => {
    expect(() => decodeTsirModule(TSIR_0_17, withMembers([str, DATE_VALUE_TYPE]))).not.toThrow()
    expect(() => decodeTsirModule(TSIR_0_17, withMembers([{ k: "num" }, DATE_VALUE_TYPE]))).not.toThrow()
    expect(() => decodeTsirModule(TSIR_0_16, withMembers([str, DATE_VALUE_TYPE]))).toThrow(/does not carry a `Date` member of a typeofUnion \(tsir\/0\.17\)/)
    // The array member keeps its own version.
    expect(() => decodeTsirModule(TSIR_0_16, withMembers([str, strings]))).not.toThrow()
  })

  it("a `Date` beside an array, before a primitive, or another opaque member are refused", () => {
    expect(() => decodeTsirModule(TSIR_0_17, withMembers([str, strings, DATE_VALUE_TYPE]))).toThrow(/distinct and in the order/)
    expect(() => decodeTsirModule(TSIR_0_17, withMembers([DATE_VALUE_TYPE, str]))).toThrow(/distinct and in the order/)
    expect(() => decodeTsirModule(TSIR_0_17, withMembers([str, ERROR_VALUE_TYPE]))).toThrow(/has no fixed typeof tag/)
  })

  it("the `instanceof` test names `Date`, in a tsir/0.17 document only, in a module and in a program", () => {
    const dated = withTest({ op: "instanceof", value: "Date" })
    expect(() => decodeTsirModule(TSIR_0_17, dated)).not.toThrow()
    expect(() => decodeTsirModule(TSIR_0_16, dated)).toThrow(/does not carry the `instanceof` type test \(tsir\/0\.17\)/)
    expect(() => decodeTsirModule(TSIR_0_17, withTest({ op: "instanceof", value: "RegExp" }))).toThrow(/its constructor is "RegExp", not "Date"/)
    expect(() => decodeTsirModule(TSIR_0_17, withTest({ op: "instanceof", value: null }))).toThrow(/its constructor is null, not "Date"/)
    const doc = sampleDoc()
    const program = { ...doc, modules: [dated, ...doc.modules.slice(1)] }
    expect(() => decodeTsirProgram({ ...program, schemaVersion: TSIR_0_17 })).not.toThrow()
    expect(() => decodeTsirProgram({ ...program, schemaVersion: TSIR_0_16 })).toThrow(/tsir\/0\.17/)
  })
})

describe("tsl-value/0: a union with a `Date` member (T-P6-57, T-P6-632)", () => {
  const codec = valueCodec(typeTable([union([str, DATE_VALUE_TYPE])]))
  const ref: TsirType = { k: "ref", decl: SD }

  it("each value goes to its own member and back, the invalid date too", () => {
    for (const [value, wire] of [["2020", { k: "str", value: "2020" }], [new Date(5), { k: "date", time: "5" }], [new Date(Number.NaN), { k: "date", time: null }]] as const) {
      expect(codec.encode(value, ref)).toEqual(wire)
      expect(codec.inhabits(wire, ref)).toBeNull()
      expect(codec.decode(wire, ref)).toEqual(value)
    }
  })

  it("a number, a list, a plain object and `null` are none of it", () => {
    for (const value of [5, [new Date(0)], {}, null]) expect(codec.encodeAt(value, ref)).toMatchObject({ ok: false, path: "$" })
    expect(codec.inhabits({ k: "arr", items: [] }, ref)).not.toBeNull()
    expect(codec.inhabits({ k: "rec", fields: [] }, ref)).not.toBeNull()
  })
})
