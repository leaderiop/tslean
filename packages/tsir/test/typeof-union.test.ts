import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import { SCHEMA_VERSION, TSIR_0_6, decodeTsirModule, decodeTsirProgram, encodeTsirProgram, toCanonicalJson, typeofTagOfMember } from "../src/index.ts"
import type { TsirType, TsirTypeDecl } from "../src/index.ts"
import { typeTable } from "../src/decls.ts"
import { declEdges } from "../src/groups.ts"
import { TslValueError, valueCodec } from "../src/value.ts"

/* T-P6-08 (CCR-EL-276, EL-COMP-005 §3 and §8.1, EL-COMP-009): the declaration kind `typeofUnion`, a union of members
 * of distinct primitive kinds discriminated by `typeof`. It belongs to `tsir/0.7`; it is well formed when it has at least
 * two members, each with a `typeof` tag (`str`, `num`, `bigint`, `bool`, a literal of one, a `ref` to a string enum), the
 * tags distinct and in the order string, number, bigint, boolean. Its value is the member's own encoding. */

const sample = (): Record<string, unknown> => JSON.parse(readFileSync(new URL("sample.tsir.json", import.meta.url), "utf8")) as Record<string, unknown>

const SN = "t:src/sample.ts#StringOrNumber"
const COLOR = "t:src/sample.ts#Color"
const REC = "t:src/sample.ts#Rec"
const union = (members: readonly TsirType[], id = SN): TsirTypeDecl => ({ k: "typeofUnion", id, name: id.slice(id.indexOf("#") + 1), members }) as TsirTypeDecl

/** The sample with `decls` added to its module, under `version`. */
function withDecls(decls: readonly TsirTypeDecl[], version: string = SCHEMA_VERSION): Record<string, unknown> {
  const doc = sample()
  const modules = doc.modules as Array<Record<string, unknown>>
  modules[0] = { ...modules[0], types: [...(modules[0]!.types as unknown[]), ...decls] }
  return { ...doc, schemaVersion: version }
}

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const BIGINT: TsirType = { k: "bigint" }

describe("the declaration kind typeofUnion (tsir/0.7)", () => {
  it("a current document carries it and round-trips it byte for byte", () => {
    const doc = withDecls([union([STR, NUM])])
    const decoded = decodeTsirProgram(doc)
    expect(decoded.modules[0]!.types.find((t) => t.id === SN)).toEqual(union([STR, NUM]))
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(doc))
  })

  it("a tsir/0.6 document does not carry it, as a program and as a module decoded alone", () => {
    expect(() => decodeTsirProgram(withDecls([union([STR, NUM])], TSIR_0_6))).toThrow(/a tsir\/0\.6 document does not carry the declaration kind `typeofUnion` \(tsir\/0\.7\)/)
    const module = (withDecls([union([STR, NUM])]).modules as unknown[])[0]
    expect(() => decodeTsirModule(TSIR_0_6, module)).toThrow(/does not carry the declaration kind `typeofUnion`/)
    expect(decodeTsirModule(SCHEMA_VERSION, module).types.some((t) => t.k === "typeofUnion")).toBe(true)
  })

  it.each<[string, readonly TsirType[], RegExp]>([
    ["one member", [STR], /at least two members/],
    ["no member", [], /at least two members/],
    ["two members of one kind", [STR, { k: "lit", value: "a" }], /distinct and in the order string, number, bigint, boolean/],
    ["members out of tag order", [NUM, STR], /distinct and in the order/],
    ["a record member before a primitive", [{ k: "ref", decl: REC }, STR], /distinct and in the order/],
    ["an option member", [STR, { k: "option", some: NUM, none: "undef" }], /has no fixed typeof tag/],
    ["an undefined member", [STR, { k: "undef" }], /has no fixed typeof tag/],
  ])("refuses %s", (_what, members, message) => {
    expect(() => decodeTsirProgram(withDecls([union(members)]))).toThrow(message)
  })

  it("accepts literal members, an enum member as the string kind, and all four kinds", () => {
    expect(() => decodeTsirProgram(withDecls([union([{ k: "lit", value: 1 }, { k: "lit", value: false }])]))).not.toThrow()
    expect(() => decodeTsirProgram(withDecls([union([{ k: "ref", decl: COLOR }, NUM])]))).not.toThrow()
    expect(() => decodeTsirProgram(withDecls([union([STR, NUM, BIGINT, BOOL])]))).not.toThrow()
  })

  it("an enum member must name an enum the program declares; a module decoded alone may name one it was not given", () => {
    const missing = "t:src/other.ts#Elsewhere"
    expect(() => decodeTsirProgram(withDecls([union([{ k: "ref", decl: missing }, NUM])]))).toThrow(/has no fixed typeof tag/)
    const module = (withDecls([union([{ k: "ref", decl: missing }, NUM])]).modules as unknown[])[0]
    expect(() => decodeTsirModule(SCHEMA_VERSION, module)).not.toThrow()
    // Given the declaration and it is neither an enum nor a record (`tsir/0.18`, T-P6-108: a record comes last): refused.
    const other: TsirTypeDecl = { k: "typeofUnion", id: missing, name: "Elsewhere", members: [STR, NUM] } as TsirTypeDecl
    expect(() => decodeTsirModule(SCHEMA_VERSION, module, { types: [other] })).toThrow(/has no fixed typeof tag/)
  })

  it("the member rule is one function: each primitive kind, a literal of it, an enum ref", () => {
    const isEnum = (id: string): boolean => id === COLOR
    expect([STR, NUM, BIGINT, BOOL].map((m) => typeofTagOfMember(m, isEnum))).toEqual(["string", "number", "bigint", "boolean"])
    expect([{ k: "lit", value: "x" }, { k: "lit", value: 2 }, { k: "lit", value: true }].map((m) => typeofTagOfMember(m as TsirType, isEnum))).toEqual(["string", "number", "boolean"])
    expect(typeofTagOfMember({ k: "ref", decl: COLOR } as TsirType, isEnum)).toBe("string")
    expect(typeofTagOfMember({ k: "ref", decl: REC } as TsirType, isEnum)).toBeUndefined()
    expect(typeofTagOfMember({ k: "null" }, isEnum)).toBeUndefined()
  })

  it("its members' declarations are edges of the declaration graph (an enum member orders before the union)", () => {
    expect(declEdges(union([{ k: "ref", decl: COLOR } as TsirType, NUM]))).toEqual([{ id: COLOR, blocked: false }])
    expect(declEdges(union([STR, NUM]))).toEqual([])
  })
})

describe("the tsl-value/0 encoding of a typeofUnion (EL-COMP-009)", () => {
  const color: TsirTypeDecl = { k: "enum", id: COLOR, name: "Color", members: ["red", "blue"] } as TsirTypeDecl
  const decls = [union([STR, NUM]), union([{ k: "ref", decl: COLOR } as TsirType, { k: "lit", value: 1 }, BOOL], "t:src/sample.ts#Mixed"), union([NUM, BIGINT], "t:src/sample.ts#Big"), color]
  const codec = valueCodec(typeTable(decls))
  const sn: TsirType = { k: "ref", decl: SN } as TsirType
  const mixed: TsirType = { k: "ref", decl: "t:src/sample.ts#Mixed" } as TsirType

  it("a value is its member's own encoding, the member chosen by the value's typeof", () => {
    expect(codec.encode("a", sn)).toEqual(codec.encode("a", STR))
    expect(codec.encode(-0, sn)).toEqual(codec.encode(-0, NUM))
    expect(codec.encode(Number.NaN, sn)).toEqual(codec.encode(Number.NaN, NUM))
    for (const x of ["", "a", 0, -0, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) expect(Object.is(codec.decode(codec.encode(x, sn), sn), x), String(x)).toBe(true)
    expect(codec.form(sn)).toEqual({ form: { k: "typeofUnion", decl: SN, members: [{ tag: "string", form: { k: "str" } }, { tag: "number", form: { k: "num" } }] } })
  })

  it("a value of no member's kind, or outside the member of its kind, has no encoding and does not inhabit", () => {
    expect(() => codec.encode(true, sn)).toThrow(TslValueError)
    expect(() => codec.encode(null, sn)).toThrow(TslValueError)
    expect(codec.inhabits(codec.encode(true, BOOL), sn)).not.toBeNull()
    // The enum member admits its members only, the literal member its one value.
    expect(codec.decode(codec.encode("red", mixed), mixed)).toBe("red")
    expect(() => codec.encode("green", mixed)).toThrow(TslValueError)
    expect(codec.decode(codec.encode(1, mixed), mixed)).toBe(1)
    expect(() => codec.encode(2, mixed)).toThrow(TslValueError)
    expect(codec.inhabits(codec.encode(2, NUM), mixed)).not.toBeNull()
    expect(codec.decode(codec.encode(false, mixed), mixed)).toBe(false)
  })

  it("a union with a bigint member has no form: bigint has no tsl-value/0 encoding", () => {
    expect(codec.form({ k: "ref", decl: "t:src/sample.ts#Big" } as TsirType)).toEqual({ refused: expect.stringMatching(/type Big has no codec: member bigint: `bigint` has no tsl-value\/0 encoding/) })
  })
})
