import { describe, expect, it } from "vitest"
import { DATE_VALUE_TYPE } from "../src/builtins/index.ts"
import { typeTable } from "../src/decls.ts"
import type { TsirType, TsirTypeDecl, TypeId } from "../src/schema.ts"
import { FORM_REFUSALS, fromJson, toJson, valueCodec } from "../src/value.ts"

/** T-P6-135: a union of primitives and one record (`string | Options`, `tsir/0.18`) has a tsl-value/0 form: a value is the
 * encoding of the member it is, a record its `{rec}`, chosen by the value's kind. The record is settled with the group
 * that mentions the union, so a record may hold the union it is a member of. */

const id = (name: string): TypeId => `t:m.ts#${name}` as TypeId
const ref = (name: string): TsirType => ({ k: "ref", decl: id(name) })
const str: TsirType = { k: "str" }
const num: TsirType = { k: "num" }
type Field = readonly [name: string, type: TsirType, optional?: boolean]
const record = (name: string, ...fields: readonly Field[]): TsirTypeDecl =>
  ({ k: "record", id: id(name), name, fields: fields.map(([field, type, optional = false]) => ({ name: field, type, optional })), exact: true }) as TsirTypeDecl
const union = (name: string, ...members: readonly TsirType[]): TsirTypeDecl => ({ k: "typeofUnion", id: id(name), name, members })

const DECLS: readonly TsirTypeDecl[] = [
  record("Options", ["text", str], ["size", num, true]),
  union("SO", str, ref("Options")),
  union("All", str, num, { k: "bool" }, ref("Options")),
  record("Tree", ["left", ref("ST")], ["right", ref("NL"), true]),
  union("ST", str, ref("Tree")),
  record("Leaf", ["up", { k: "array", elem: ref("NL"), readonly: true }]),
  union("NL", num, ref("Leaf")),
  union("SA", str, { k: "array", elem: str, readonly: false }),
]
const codec = valueCodec(typeTable(DECLS))
const wire = (x: unknown, type: string): unknown => toJson(codec.encode(x, ref(type)))

describe("the form of a union with a record member (T-P6-135)", () => {
  it("names each member's kind and form; the record is a reference, so a recursive family stays finite", () => {
    expect(codec.form(ref("SO"))).toEqual({ form: { k: "typeofUnion", decl: id("SO"), members: [{ tag: "string", form: { k: "str" } }, { tag: "record", form: { k: "record", decl: id("Options") } }] } })
    expect(codec.form(ref("ST"))).toMatchObject({ form: { members: [{ tag: "string" }, { tag: "record", form: { decl: id("Tree") } }] } })
    expect(codec.recordForm(id("Tree")).fields?.map((f) => f.form.k)).toEqual(["typeofUnion", "typeofUnion"])
    expect(codec.form({ k: "array", elem: ref("NL"), readonly: true })).toHaveProperty("form")
  })

  it("a value is its member's own encoding, and decodes back", () => {
    const rows: readonly (readonly [unknown, string, unknown])[] = [
      ["a", "SO", "a"],
      [{ text: "a" }, "SO", { rec: [["text", "a"]] }],
      [{ size: undefined, text: "NaN" }, "SO", { rec: [["text", { utf16: [78, 97, 78] }], ["size", { undef: true }]] }],
      [-0, "All", { negZero: true }],
      [["a"], "SA", { arr: ["a"] }],
      [true, "All", true],
      [{ text: "", size: 2 }, "All", { rec: [["text", ""], ["size", { int: "2" }]] }],
      [{ left: { left: "l" }, right: { up: [1, { up: [] }] } }, "ST", { rec: [["left", { rec: [["left", "l"]] }], ["right", { rec: [["up", { arr: [{ int: "1" }, { rec: [["up", { arr: [] }]] }] }]] }]] }],
    ]
    for (const [x, type, json] of rows) {
      expect(wire(x, type), JSON.stringify(x)).toEqual(json)
      expect(codec.inhabits(fromJson(json), ref(type)), JSON.stringify(json)).toBeNull()
      expect(codec.decode(fromJson(json), ref(type))).toEqual(x)
    }
  })

  it("a value of no member is refused on both sides, a wrong field at its own path", () => {
    for (const x of [1, null, undefined, ["a"], () => 1]) expect(codec.encodeAt(x, ref("SO")), String(x)).toMatchObject({ ok: false, path: "$", reason: expect.stringContaining("expected a string or object (SO)") })
    expect(codec.encodeAt({ size: 1 }, ref("SO"))).toEqual({ ok: false, path: "$", reason: "record Options is missing required field text" })
    expect(codec.encodeAt({ left: { left: 1 } }, ref("ST"))).toMatchObject({ ok: false, path: "$.left.left" })
    for (const json of [{ int: "1" }, true, { arr: ["a"] }, { undef: true }, { map: [] }, { variant: ["a", { rec: [] }] }]) expect(codec.inhabits(fromJson(json), ref("SO")), JSON.stringify(json)).toContain("$: expected a string or object (SO)")
    expect(codec.inhabits(fromJson({ rec: [["text", "a"], ["more", "b"]] }), ref("SO"))).toBe("$.more: no field more is declared")
    expect(codec.inhabits(fromJson({ rec: [] }), ref("SO"))).toContain("missing required field text")
    // The array member (T-P6-22) takes no record, and a record of such a union is no array.
    expect(codec.encodeAt({ text: "a" }, ref("SA"))).toMatchObject({ ok: false, reason: expect.stringContaining("expected a string or object (SA)") })
    expect(codec.inhabits(fromJson({ rec: [] }), ref("SA"))).toContain("expected a string or object (SA)")
  })
})

describe("what refuses the union (T-P6-135)", () => {
  const { noCodec, bigint, fn } = FORM_REFUSALS
  it("a `bigint` member beside the record; a `Date` member does not, and is told from the record (T-P6-632)", () => {
    const types = typeTable([...DECLS, union("SDO", str, DATE_VALUE_TYPE, ref("Options")), union("BO", { k: "bigint" }, ref("Options"))])
    const codec = valueCodec(types)
    for (const value of [new Date(1), { text: "a" }, "a"]) expect(codec.decode(codec.encode(value, ref("SDO")), ref("SDO"))).toEqual(value)
    expect(codec.encode(new Date(1), ref("SDO"))).toEqual({ k: "date", time: "1" })
    expect(codec.encode({ text: "a" }, ref("SDO")).k).toBe("rec")
    expect(valueCodec(types).form(ref("BO"))).toEqual({ refused: noCodec("BO", `member bigint: ${bigint}`) })
  })

  it("a record with no form, with one text whichever declaration is asked about first", () => {
    const BAD: TsirType = { k: "fn", params: [], result: num, throws: null } as TsirType
    // Bad holds a function; Holder and Loop reach it through the union only.
    const types = typeTable([record("Bad", ["f", BAD]), union("SB", str, ref("Bad")), record("Holder", ["of", ref("SB")]), record("Loop", ["next", ref("SL")], ["bad", ref("SB")]), union("SL", str, ref("Loop"))])
    const bad = noCodec("SB", `member record: ${noCodec("Bad", `field f: ${fn}`)}`)
    const loop = noCodec("Loop", `field bad: ${bad}`)
    const expected = { SB: bad, Holder: noCodec("Holder", `field of: ${bad}`), Loop: loop, SL: noCodec("SL", `member record: ${loop}`) }
    const names = Object.keys(expected) as (keyof typeof expected)[]
    for (const first of ["Bad", ...names]) {
      const fresh = valueCodec(types)
      fresh.form(ref(first))
      for (const name of names) expect(fresh.form(ref(name)), `${name} after ${first}`).toEqual({ refused: expected[name] })
    }
  })

  it("a refusal inside a recursive family reaches every declaration of it through the union", () => {
    const types = typeTable([record("A", ["b", ref("SB")]), union("SB", str, ref("B")), record("B", ["a", ref("SA")], ["n", { k: "bigint" }]), union("SA", num, ref("A"))])
    for (const name of ["A", "B", "SA", "SB"]) expect(valueCodec(types).form(ref(name)), name).toMatchObject({ refused: expect.stringContaining(bigint) })
  })
})
