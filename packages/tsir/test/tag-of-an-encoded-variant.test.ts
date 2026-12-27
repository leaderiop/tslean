import { describe, expect, it } from "vitest"
import { typeTable, valueCodec } from "../src/index.ts"
import type { TsirType, TsirTypeDecl } from "../src/index.ts"

/* T-P6-352: the record of a variant leaves its tag out, so its encoding cannot show that a value had another tag, or none. The codec
 * compares the tag wherever a value is read at such a record, and gives it back where one is made. */

const id = (name: string): string => `t:a.ts#${name}`
const ref = (name: string): TsirType => ({ k: "ref", decl: id(name) }) as unknown as TsirType
const NUM: TsirType = { k: "num" }
const field = (name: string, type: TsirType, optional = false) => ({ name, type, optional })
const record = (name: string, ...fields: unknown[]) => ({ k: "record", id: id(name), name, exact: true, fields })
const union = (name: string, tagField: string, ...variants: (readonly [string | boolean, string])[]) =>
  ({ k: "union", id: id(name), name, tagField, variants: variants.map(([tag, of]) => ({ tag, record: id(of) })) })
const decls = [
  record("A", field("v", NUM)), record("B", field("v", NUM)), union("U", "_tag", ["A", "A"], ["B", "B"]),
  record("Yes", field("v", NUM)), record("No", field("v", NUM)), union("R", "ok", [true, "Yes"], [false, "No"]),
  // `Io` is a variant of two unions: by one tag field in `P` and `Q`, by another in `S`.
  record("Io", field("e", NUM)), union("P", "kind", ["io", "Io"], ["b", "B"]), union("Q", "kind", ["io", "Io"]), union("S", "side", [false, "Io"]),
  record("Plain", field("v", NUM)), record("Holder", field("a", ref("A")), field("o", ref("A"), true)),
  // The tag of `Kept` is a field of its record too, as in a TSIR written by hand.
  record("Kept", field("_tag", { k: "str" }), field("v", NUM)), union("W", "_tag", ["K", "Kept"]),
  // Constants of the record itself: of no variant, and of one whose union says one of them again.
  { ...record("Own", field("v", NUM)), constants: [{ name: "live", value: false }, { name: "type", value: "own" }] },
  { ...record("Both", field("v", NUM)), constants: [{ name: "kind", value: "both" }, { name: "type", value: "own" }] }, union("X", "kind", ["both", "Both"]),
] as unknown as TsirTypeDecl[]
const codec = valueCodec(typeTable(decls))
const encoded = (x: unknown, ty: TsirType) => {
  const r = codec.encodeAt(x, ty)
  return r.ok ? "encoded" : `${r.path}: ${r.reason}`
}
const NODE_A = { _tag: "A", v: 1 }
const WRONG = [{ _tag: "Q", v: 1 }, { _tag: "B", v: 1 }, { v: 1 }, { _tag: true, v: 1 }, { _tag: undefined, v: 1 }]

describe("a value read at the record of a variant has the tag of the variant (T-P6-352)", () => {
  it("at the variant itself: its own tag encodes as before, any other tag and no tag do not", () => {
    expect(codec.encode(NODE_A, ref("A"))).toEqual({ k: "rec", fields: [["v", { k: "int", digits: "1" }]] })
    expect(WRONG.map((x) => encoded(x, ref("A")))).toEqual([
      '$._tag: expected the constant "A" of A, got "Q"',
      '$._tag: expected the constant "A" of A, got "B"',
      '$._tag: expected the constant "A" of A, got a undefined',
      '$._tag: expected the constant "A" of A, got true',
      '$._tag: expected the constant "A" of A, got a undefined',
    ])
  })

  const places: readonly (readonly [string, TsirType, (x: unknown) => unknown, string])[] = [
    ["a field", ref("Holder"), (x) => ({ a: x }), "$.a._tag"],
    ["an optional field", ref("Holder"), (x) => ({ a: NODE_A, o: x }), "$.o._tag"],
    ["an option", { k: "option", some: ref("A"), none: "undef" } as TsirType, (x) => x, "$._tag"],
    ["a list", { k: "array", elem: ref("A"), readonly: true } as TsirType, (x) => [NODE_A, x], "$[1]._tag"],
    ["a tuple", { k: "tuple", elems: [NUM, ref("A")], readonly: true } as TsirType, (x) => [1, x], "$[1]._tag"],
    ["a map", { k: "map", key: { k: "str" }, value: ref("A") } as TsirType, (x) => new Map([["k", x]]), "_tag"],
  ]
  for (const [where, ty, put, at] of places) {
    it(`in ${where}`, () => {
      expect(encoded(put(NODE_A), ty)).toBe("encoded")
      for (const x of WRONG) {
        expect(encoded(put(x), ty)).toContain('expected the constant "A" of A')
        expect(encoded(put(x), ty)).toContain(at)
      }
    })
  }

  it("a boolean tag is compared as a boolean, not by its text", () => {
    expect(encoded({ ok: false, v: 1 }, ref("No"))).toBe("encoded")
    for (const ok of [true, "false", undefined, 0]) expect(encoded({ ok, v: 1 }, ref("No"))).toContain("expected the constant false of No")
  })

  it("a variant of several unions has the tag of each", () => {
    expect(encoded({ kind: "io", side: false, e: 1 }, ref("Io"))).toBe("encoded")
    expect(encoded({ kind: "io", e: 1 }, ref("Io"))).toContain("$.side: expected the constant false")
    expect(encoded({ kind: "b", side: false, e: 1 }, ref("Io"))).toContain('$.kind: expected the constant "io"')
    expect(encoded({ side: false, e: 1 }, ref("Io"))).toContain("$.kind: expected the constant")
  })

  it("at a union, the tag tells the variant, and every other tag of its record is compared and given back", () => {
    const io = { kind: "io", side: false, e: 1 }
    const encoding = { k: "rec", fields: [["e", { k: "int", digits: "1" }]] }
    expect(codec.encode(io, ref("P"))).toEqual({ k: "variant", tag: "io", value: encoding })
    expect(codec.encode(io, ref("S"))).toEqual({ k: "variant", tag: "false", value: encoding })
    expect(encoded({ kind: "io", e: 1 }, ref("P"))).toBe("$.side: expected the constant false of Io, got a undefined")
    expect(encoded({ kind: "io", side: true, e: 1 }, ref("P"))).toBe("$.side: expected the constant false of Io, got true")
    expect(encoded({ kind: "b", side: false, e: 1 }, ref("S"))).toBe('$.kind: expected the constant "io" of Io, got "b"')
    // The other variant of `P` has no second tag beside the one of `U`.
    expect(encoded({ kind: "b", _tag: "B", v: 1 }, ref("P"))).toBe("encoded")
  })

  it("the constants of a record are compared and given back, whether or not it is a variant", () => {
    const own = { type: "own", live: false, v: 1 }
    const both = { type: "own", kind: "both", v: 1 }
    const encoding = { k: "rec", fields: [["v", { k: "int", digits: "1" }]] }
    expect(codec.encode(own, ref("Own"))).toEqual(encoding)
    expect(codec.encode(both, ref("Both"))).toEqual(encoding)
    expect(codec.encode(both, ref("X"))).toEqual({ k: "variant", tag: "both", value: encoding })
    expect(encoded({ ...own, live: true }, ref("Own"))).toBe("$.live: expected the constant false of Own, got true")
    expect(encoded({ live: false, v: 1 }, ref("Own"))).toBe('$.type: expected the constant "own" of Own, got a undefined')
    for (const at of ["Both", "X"]) expect(encoded({ ...both, type: "other" }, ref(at))).toBe('$.type: expected the constant "own" of Both, got "other"')
    for (const [x, at] of [[own, "Own"], [both, "Both"], [both, "X"]] as const) expect(codec.decode(codec.encode(x, ref(at)), ref(at))).toEqual(x)
  })

  it("a record that is no variant has no tag to compare, and the encoding holds a tag that is a field", () => {
    expect(encoded({ v: 1 }, ref("Plain"))).toBe("encoded")
    expect(codec.encode({ _tag: "Q", v: 1 }, ref("Kept"))).toEqual({ k: "rec", fields: [["_tag", { k: "str", value: "Q" }], ["v", { k: "int", digits: "1" }]] })
  })

  it("a value made at the variant has its tags, and encodes back to the same encoding", () => {
    for (const [x, ty] of [[NODE_A, ref("A")], [NODE_A, ref("U")], [{ ok: false, v: 1 }, ref("No")], [{ ok: false, v: 1 }, ref("R")], [{ e: 1, kind: "io", side: false }, ref("Io")], [{ e: 1, kind: "io", side: false }, ref("P")], [{ e: 1, kind: "io", side: false }, ref("S")], [{ a: NODE_A }, ref("Holder")], [{ v: 1 }, ref("Plain")]] as const) {
      expect(codec.decode(codec.encode(x, ty), ty)).toEqual(x)
    }
  })

  it("a table that cannot say which unions have a record gives no encoding of it", () => {
    const byId = new Map(decls.map((d) => [d.id as string, d]))
    expect(() => valueCodec(typeTable({ resolve: (of: string) => byId.get(of) })).encode({ v: 1 }, ref("Plain"))).toThrow("do not say whether Plain is a variant")
  })
})
