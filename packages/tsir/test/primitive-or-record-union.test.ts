import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { DATE_VALUE_TYPE } from "../src/builtins/index.ts"
import { typeTable } from "../src/decls.ts"
import { declarationGroups, isRecursive } from "../src/groups.ts"
import { MEMBER_KINDS, TYPEOF_TAGS, decodeTsirModule, decodeTsirProgram, memberKindOf, typeofOfKind } from "../src/schema.ts"
import type { TsirType, TsirTypeDecl, TypeId } from "../src/schema.ts"
import { SCHEMA_VERSION, TSIR_0_17, TSIR_0_18, versionAtLeast } from "../src/version.ts"
import { FORM_REFUSALS, valueCodec } from "../src/value.ts"

/** T-P6-108 (`tsir/0.18`, CCR-EL-376): one member of a `typeofUnion` may be a record (`string | Options`, `string | Date |
 * Options`, `Date | Options`), last and never beside an array. Such a union has no tsl-value/0 form. */

const sampleDoc = () => JSON.parse(readFileSync(join(import.meta.dirname, "sample.tsir.json"), "utf8")) as Record<string, unknown> & { modules: Record<string, unknown>[] }
const PATH = String(sampleDoc().modules[0]!["path"])
const id = (name: string): TypeId => `t:${PATH}#${name}` as TypeId
const ref = (name: string): TsirType => ({ k: "ref", decl: id(name) })
const str: TsirType = { k: "str" }
const num: TsirType = { k: "num" }
const strings: TsirType = { k: "array", elem: str, readonly: false }
const record = (name: string, field: TsirType): TsirTypeDecl => ({ k: "record", id: id(name), name, fields: [{ name: "f", type: field, optional: false }], exact: true }) as TsirTypeDecl
const union = (members: readonly TsirType[], name = "U"): TsirTypeDecl => ({ k: "typeofUnion", id: id(name), name, members })
const COLOR: TsirTypeDecl = { k: "enum", id: id("Color"), name: "Color", members: ["red"] }
const DECLS = [record("Options", str), record("Other", num), COLOR]
const moduleOf = (members: readonly TsirType[], decls: readonly TsirTypeDecl[] = DECLS): Record<string, unknown> => {
  const m = sampleDoc().modules[0]!
  return { ...m, types: [...(m["types"] as unknown[]), ...decls, union(members)] }
}
const decode = (members: readonly TsirType[], version: string = TSIR_0_18): unknown => decodeTsirProgram({ ...sampleDoc(), schemaVersion: version, modules: [moduleOf(members), ...sampleDoc().modules.slice(1)] })

describe("the member rule: a `ref` to a record is the record member (T-P6-108)", () => {
  it("is a kind of its own, whose `typeof` is `object`; every other kind is its `typeof` tag", () => {
    const kinds = new Map<string, TsirTypeDecl["k"]>([...DECLS, union([str, num])].map((d) => [d.id, d.k]))
    const kindOf = (t: TsirType) => memberKindOf(t, (i) => kinds.get(i))
    expect([str, num, ref("Color"), strings, DATE_VALUE_TYPE, ref("Options")].map(kindOf)).toEqual(["string", "number", "string", "object", "object", "record"])
    expect([ref("U"), ref("Missing"), { k: "option", some: ref("Options"), none: "undef" } as TsirType].map(kindOf)).toEqual([undefined, undefined, undefined])
    expect([...MEMBER_KINDS]).toEqual([...TYPEOF_TAGS, "record"])
    expect(MEMBER_KINDS.map(typeofOfKind)).toEqual([...TYPEOF_TAGS, "object"])
  })
})

describe("the decoder accepts the record member from tsir/0.18 on (T-P6-108)", () => {
  it("producers write tsir/0.18 or later", () => {
    expect(versionAtLeast(SCHEMA_VERSION, TSIR_0_18)).toBe(true)
  })

  it("a tsir/0.18 document carries it beside a primitive, a `Date`, both, or an enum; a tsir/0.17 one is refused by its version", () => {
    for (const members of [[str, ref("Options")], [DATE_VALUE_TYPE, ref("Options")], [str, num, DATE_VALUE_TYPE, ref("Options")], [ref("Color"), ref("Options")]]) {
      expect(() => decode(members), JSON.stringify(members)).not.toThrow()
      expect(() => decode(members, TSIR_0_17), JSON.stringify(members)).toThrow(/does not carry a record member of a typeofUnion \(tsir\/0\.18\)/)
    }
    expect(() => decode([str, DATE_VALUE_TYPE], TSIR_0_17)).not.toThrow()
  })

  it("two records, a record before another member, beside an array, alone, or an undeclared one are refused", () => {
    expect(() => decode([str, ref("Options"), ref("Other")])).toThrow(/distinct and in the order string, number, bigint, boolean, object, record/)
    expect(() => decode([ref("Options"), str])).toThrow(/distinct and in the order/)
    expect(() => decode([ref("Options"), DATE_VALUE_TYPE])).toThrow(/distinct and in the order/)
    expect(() => decode([str, strings, ref("Options")])).toThrow(/a record member and an array member have one typeof tag/)
    expect(() => decode([ref("Options")])).toThrow(/at least two members/)
    expect(() => decode([str, ref("Missing")])).toThrow(/has no fixed typeof tag/)
  })

  it("a module decoded alone may name a record it was not given, as it may an enum in the first place", () => {
    expect(() => decodeTsirModule(TSIR_0_18, moduleOf([str, ref("Missing")]))).not.toThrow()
    expect(() => decodeTsirModule(TSIR_0_18, moduleOf([ref("Missing"), num]))).not.toThrow()
    expect(() => decodeTsirModule(TSIR_0_18, moduleOf([ref("Missing"), ref("Options")]))).not.toThrow()
    expect(() => decodeTsirModule(TSIR_0_18, moduleOf([str, ref("Missing")]), { types: [{ ...union([str, num]), id: id("Missing") }] })).toThrow(/has no fixed typeof tag/)
  })
})

describe("what the union is made of (T-P6-108)", () => {
  it("a record that holds the union it is a member of is a recursive group with it", () => {
    const decls = new Map<string, TsirTypeDecl>([record("Tree", ref("U")), union([str, ref("Tree")]), record("Options", str)].map((d) => [d.id, d]))
    const groups = declarationGroups(decls)
    expect(groups.get(id("U"))).toEqual([id("Tree"), id("U")])
    expect(isRecursive(decls, groups, id("U"))).toBe(true)
    expect(isRecursive(decls, groups, id("Options"))).toBe(false)
  })

  it("has no tsl-value/0 form, alone, in a record that holds it, and in its own family", () => {
    const codec = valueCodec(typeTable([...DECLS, union([str, ref("Options")]), record("Holder", ref("U")), record("Tree", ref("V")), union([num, ref("Tree")], "V")]))
    const refused = { refused: FORM_REFUSALS.noCodec("U", FORM_REFUSALS.recordMember) }
    expect(codec.form(ref("U"))).toEqual(refused)
    expect(codec.form({ k: "array", elem: ref("U"), readonly: true })).toEqual(refused)
    expect(codec.form(ref("Holder"))).toEqual({ refused: FORM_REFUSALS.noCodec("Holder", `field f: ${refused.refused}`) })
    expect(codec.form(ref("Tree"))).toMatchObject({ refused: expect.stringContaining(FORM_REFUSALS.recordMember) })
    expect(codec.form(ref("Options"))).toMatchObject({ form: { k: "record" } })
  })
})
