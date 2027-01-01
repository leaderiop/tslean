import { describe, expect, it } from "vitest"

import { typeTable } from "../src/decls.ts"
import type { TsirField, TsirType, TsirTypeDecl } from "../src/schema.ts"
import { DATE_VALUE_TYPE } from "../src/builtins/index.ts"
import { FORM_REFUSALS, toJson, TslValueError, valueCodec } from "../src/value.ts"
import type { FormOutcome, TslValue } from "../src/value.ts"

// The typed codec (T-VAL-03, D-04 Decision 4): `form`, the probe regressions of D-04 Question 3,
// the `inhabits` table ported from drt/test/arbitrary.test.ts (T-P4-10/11), and `encodeAt`.

const ref = (decl: string): TsirType => ({ k: "ref", decl: decl as never })
const num: TsirType = { k: "num" }
const str: TsirType = { k: "str" }
const bool: TsirType = { k: "bool" }
const undef: TsirType = { k: "undef" }
const arr = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
const tup = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false })
const opt = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
const mapOf = (key: TsirType, value: TsirType): TsirType => ({ k: "map", key, value })
const setOf = (elem: TsirType): TsirType => ({ k: "set", elem })
const lit = (value: string | number | boolean): TsirType => ({ k: "lit", value })
const field = (name: string, type: TsirType, optional = false): TsirField => ({ name, type, optional })
const rec = (id: string, name: string, ...fields: TsirField[]): TsirTypeDecl => ({ k: "record", id: id as never, name, fields, exact: true })
const uni = (id: string, name: string, tagField: string, ...variants: [string, string][]): TsirTypeDecl =>
  ({ k: "union", id: id as never, name, tagField, variants: variants.map(([tag, record]) => ({ tag, record: record as never })) })
const enumDecl = (id: string, name: string, ...members: string[]): TsirTypeDecl => ({ k: "enum", id: id as never, name, members })
const alias = (id: string, name: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: id as never, name, target })

const i = (n: number | string): TslValue => ({ k: "int", digits: String(n) })
const s = (value: string): TslValue => ({ k: "str", value })
const frac = (decimal: string): TslValue => ({ k: "frac", decimal })
const arrV = (...items: TslValue[]): TslValue => ({ k: "arr", items })
const recV = (...fields: [string, TslValue][]): TslValue => ({ k: "rec", fields })

// --- one declaration table for the whole file -------------------------------------------------

const decls: TsirTypeDecl[] = [
  rec("t:m#R", "R", field("b", num), field("a", str)),
  alias("t:m#AR", "AR", ref("t:m#R")),
  alias("t:m#AAR", "AAR", ref("t:m#AR")),
  rec("t:m#Opts", "Opts", field("a", num, true), field("b", opt(num))),
  rec("t:m#VA", "VA", field("kind", lit("a")), field("x", num)),
  rec("t:m#VB", "VB", field("kind", lit("b")), field("y", str, true)),
  uni("t:m#U", "U", "kind", ["a", "t:m#VA"], ["b", "t:m#VB"]),
  enumDecl("t:m#E", "E", "a", "b"),
  rec("t:m#Node", "Node", field("v", num), field("next", ref("t:m#Node"), true)),
  rec("t:m#BadField", "BadField", field("n", { k: "bigint" })),
  rec("t:m#UsesBad", "UsesBad", field("inner", ref("t:m#BadField"))),
  // Three references away from what refuses it.
  rec("t:m#Far", "Far", field("next", ref("t:m#Farther"))),
  rec("t:m#Farther", "Farther", field("next", ref("t:m#UsesBad"))),
  uni("t:m#BadU", "BadU", "kind", ["a", "t:m#BadField"]),
  rec("t:m#P", "P", field("q", ref("t:m#Q")), field("bad", { k: "bigint" })),
  rec("t:m#Q", "Q", field("p", ref("t:m#P"), true)),
  rec("t:m#OptNull", "OptNull", field("o", { k: "option", some: num, none: "null" }, true)),
  rec("t:m#OptBoth", "OptBoth", field("o", { k: "option", some: num, none: "both" }, true)),
  // Alias cycles.
  alias("t:m#X", "X", ref("t:m#Y")),
  alias("t:m#Y", "Y", ref("t:m#X")),
  alias("t:m#Tree", "Tree", arr(ref("t:m#Tree"))),
  alias("t:m#OptA", "OptA", opt(ref("t:m#OptB"))),
  alias("t:m#OptB", "OptB", ref("t:m#OptA")),
]
const codec = valueCodec(typeTable(decls))
const U = ref("t:m#U")
const E = ref("t:m#E")
const R = ref("t:m#R")

const refused = (ty: TsirType): string => {
  const out = codec.form(ty)
  if (!("refused" in out)) throw new Error(`expected a refusal, got ${JSON.stringify(out)}`)
  return out.refused
}

it("a declaration three references away from what refuses it, asked first", () => {
  expect(valueCodec(typeTable(decls)).form(ref("t:m#Far"))).toEqual({ refused: "type Far has no codec: field next: type Farther has no codec: field next: type UsesBad has no codec: field inner: type BadField has no codec: field n: `bigint` has no tsl-value/0 encoding (EL-COMP-009 §1)" })
})

it("the reason of a long chain keeps its beginning and its end, and does not grow with the chain (T-P6-476)", () => {
  const chain = Array.from({ length: 3000 }, (_, at) => rec(`t:m#C${at}`, `C${at}`, field("next", at === 2999 ? { k: "bigint" } : ref(`t:m#C${at + 1}`))))
  const why = (at: number): string => (valueCodec(typeTable(chain)).form(ref(`t:m#C${at}`)) as { readonly refused: string }).refused
  expect(why(0)).toMatch(/^type C0 has no codec: field next: type C1 has no codec: .* … .*type C2999 has no codec: field next: `bigint` has no tsl-value\/0 encoding \(EL-COMP-009 §1\)$/)
  expect(why(0).length).toBeLessThan(1100)
  // Wherever the cut falls, no character of a name is cut in two.
  for (const shift of ["", "x"]) {
    const named = [rec("t:m#Long", shift + "\u{1F600}".repeat(600) + shift, field("next", { k: "bigint" }))]
    expect((valueCodec(typeTable(named)).form(ref("t:m#Long")) as { readonly refused: string }).refused.isWellFormed()).toBe(true)
    expect((valueCodec(typeTable([...named, rec("t:m#Holds", `H${shift}`, field("next", ref("t:m#Long")))])).form(ref("t:m#Holds")) as { readonly refused: string }).refused.isWellFormed()).toBe(true)
  }
  // Written out as long as it is short enough to read.
  expect(why(2980)).not.toContain("…")
  expect(why(2980).split("has no codec")).toHaveLength(21)
})

// --- form: one row per TsirType kind ----------------------------------------------------------

type FormRow = readonly [name: string, ty: TsirType, expected: FormOutcome]
const FORM_TABLE = {
  num: [["num", num, { form: { k: "num" } }]],
  bigint: [["bigint", { k: "bigint" }, { refused: "`bigint` has no tsl-value/0 encoding (EL-COMP-009 §1)" }]],
  str: [["str", str, { form: { k: "str" } }]],
  bool: [["bool", bool, { form: { k: "bool" } }]],
  undef: [["undef", undef, { form: { k: "undef" } }]],
  null: [["null", { k: "null" }, { form: { k: "null" } }]],
  void: [["void", { k: "void" }, { form: { k: "void" } }]],
  lit: [
    ["string literal", lit("x"), { form: { k: "strIn", members: ["x"] } }],
    ["number literal", lit(3), { form: { k: "numLit", value: 3 } }],
    ["boolean literal", lit(true), { form: { k: "boolLit", value: true } }],
  ],
  ref: [
    ["record, by id", R, { form: { k: "record", decl: "t:m#R" } }],
    ["union, by id", U, { form: { k: "union", decl: "t:m#U" } }],
    ["enum", E, { form: { k: "strIn", members: ["a", "b"] } }],
    ["alias chain of records", ref("t:m#AAR"), { form: { k: "record", decl: "t:m#R" } }],
    ["unknown id", ref("t:m#Nope"), { refused: "type t:m#Nope has no declaration" }],
    ["alias-only cycle", ref("t:m#X"), { refused: "type alias X is recursive through aliases only" }],
    ["alias recursive through a container (the oracle's rule)", ref("t:m#Tree"), { refused: "type alias Tree is recursive through aliases only" }],
    ["alias cycle through an option", ref("t:m#OptA"), { refused: "type alias OptA is recursive through aliases only" }],
    ["record with a field that has no form", ref("t:m#BadField"), { refused: "type BadField has no codec: field n: `bigint` has no tsl-value/0 encoding (EL-COMP-009 §1)" }],
    ["a reference to a refused record", ref("t:m#UsesBad"), { refused: "type UsesBad has no codec: field inner: type BadField has no codec: field n: `bigint` has no tsl-value/0 encoding (EL-COMP-009 §1)" }],
    ["union with a refused variant", ref("t:m#BadU"), { refused: "type BadU has no codec: variant a of BadU has no codec: field n: `bigint` has no tsl-value/0 encoding (EL-COMP-009 §1)" }],
    ["optional field of both nils (T-P6-766)", ref("t:m#OptBoth"), { form: { k: "record", decl: "t:m#OptBoth" } }],
    ["optional option-of-null field", ref("t:m#OptNull"), { refused: "type OptNull has no codec: field o is an option whose none is null" }],
  ],
  array: [["list", arr(num), { form: { k: "list", elem: { k: "num" } } }]],
  tuple: [
    ["tuple", tup(num, str), { form: { k: "tuple", elems: [{ k: "num" }, { k: "str" }], type: tup(num, str) } }],
    ["empty tuple", tup(), { form: { k: "tuple", elems: [], type: tup() } }],
  ],
  option: [
    ["option", opt(num), { form: { k: "option", some: { k: "num" } } }],
    ["option whose none is null", { k: "option", some: num, none: "null" }, { form: { k: "nullable", some: { k: "num" } } }],
    // `T | null | undefined` (T-P6-56): the form `nilable`, `{undef}`, `{null}` or the payload.
    ["option whose none is both", { k: "option", some: num, none: "both" }, { form: { k: "nilable", some: { k: "num" } } }],
  ],
  map: [
    ["num key", mapOf(num, str), { form: { k: "map", key: { k: "num" }, value: { k: "str" } } }],
    ["enum key", mapOf(E, num), { form: { k: "map", key: { k: "strIn", members: ["a", "b"] }, value: { k: "num" } } }],
    ["number literal key", mapOf(lit(2), num), { form: { k: "map", key: { k: "numIn", members: [2] }, value: { k: "num" } } }],
    ["key through an alias", mapOf(ref("t:m#AAR"), num), { form: { k: "map", key: { k: "any" }, value: { k: "num" } } }],
    ["a value with no form", mapOf(str, { k: "bigint" }), { refused: "`bigint` has no tsl-value/0 encoding (EL-COMP-009 §1)" }],
  ],
  set: [
    ["bool key", setOf(bool), { form: { k: "set", key: { k: "bool" } } }],
    ["boolean literal key", setOf(lit(false)), { form: { k: "set", key: { k: "boolIn", members: [false] } } }],
    ["string literal key", setOf(lit("z")), { form: { k: "set", key: { k: "strIn", members: ["z"] } } }],
  ],
  fn: [["fn", { k: "fn", params: [], result: num, throws: null }, { refused: "a function value cannot cross the oracle boundary" }]],
  lib: [["lib", { k: "lib", model: "lib:x/y#Z" as never, args: [] }, { form: { k: "raw" } }]],
  opaque: [
    ["opaque", { k: "opaque", origin: { k: "lib", name: "x" } }, { form: { k: "raw" } }],
    ["Date", DATE_VALUE_TYPE, { form: { k: "date" } }],
  ],
} satisfies Record<TsirType["k"], readonly FormRow[]>

describe("form: every TsirType kind", () => {
  for (const [kind, rows] of Object.entries(FORM_TABLE) as [string, readonly FormRow[]][]) {
    for (const [name, ty, expected] of rows) {
      it(`${kind}: ${name}`, () => {
        expect(codec.form(ty)).toEqual(expected)
      })
    }
  }

  it("is memoised and nests through wrappers without losing the refusal", () => {
    const ty = arr(opt(tup(num, { k: "bigint" })))
    expect(codec.form(ty)).toBe(codec.form(ty))
    expect(refused(ty)).toBe(FORM_REFUSALS.bigint)
  })

  it("a record that mentions a refused record in a cycle is refused too (closed over references)", () => {
    expect(refused(ref("t:m#P"))).toContain("field bad: `bigint` has no tsl-value/0 encoding")
    expect(refused(ref("t:m#Q"))).toContain("type P has no codec")
  })

  it("recursive records form by id and stay finite", () => {
    expect(codec.form(ref("t:m#Node"))).toEqual({ form: { k: "record", decl: "t:m#Node" } })
    const rf = codec.recordForm("t:m#Node" as never)
    expect(rf).toEqual({
      form: { k: "record", decl: "t:m#Node" },
      fields: [
        { name: "v", optional: false, form: { k: "num" } },
        { name: "next", optional: true, form: { k: "record", decl: "t:m#Node" } },
      ],
    })
    expect(codec.recordForm("t:m#Node" as never)).toBe(rf)
  })

  it("recordForm / unionForm carry the declaration's shape", () => {
    expect(codec.unionForm("t:m#U" as never)).toEqual({
      form: { k: "union", decl: "t:m#U" },
      tagField: "kind",
      variants: [{ tag: "a", record: "t:m#VA" }, { tag: "b", record: "t:m#VB" }],
    })
    expect("refused" in codec.recordForm("t:m#E" as never)).toBe(true)
    expect("refused" in codec.unionForm("t:m#R" as never)).toBe(true)
    expect(codec.recordForm("t:m#Nope" as never)).toEqual({ refused: "type t:m#Nope has no declaration" })
  })

  it("refusal texts are byte-equal to translate/src/oracle.ts", () => {
    expect(refused({ k: "bigint" })).toBe("`bigint` has no tsl-value/0 encoding (EL-COMP-009 §1)")
    expect(refused({ k: "fn", params: [], result: num, throws: null })).toBe("a function value cannot cross the oracle boundary")
    expect(refused(ref("t:m#Nope"))).toBe("type t:m#Nope has no declaration")
    expect(refused(ref("t:m#X"))).toBe("type alias X is recursive through aliases only")
  })
})

// --- the D-04 probe regressions (red through the pre-codec encoder and decoder) ----------------------

describe("probe regressions (D-04 Question 3)", () => {
  it("a Map encodes as {map}, not {rec: []}", () => {
    const v = codec.encode(new Map([["a", 1]]), mapOf(str, num))
    expect(v).toEqual({ k: "map", entries: [[s("a"), i(1)]] })
    expect(JSON.stringify(toJson(v))).toBe('{"map":[["a",{"int":"1"}]]}')
  })

  it("a Set encodes as {set}", () => {
    const v = codec.encode(new Set(["x"]), setOf(str))
    expect(JSON.stringify(toJson(v))).toBe('{"set":["x"]}')
    expect(codec.decode(v, setOf(str))).toEqual(new Set(["x"]))
  })

  it("a union inside T | undefined decodes to the union object, tag field restored", () => {
    const ty = opt(U)
    const wire: TslValue = { k: "variant", tag: "a", value: recV(["kind", s("a")], ["x", i(1)]) }
    expect(codec.decode(wire, ty)).toStrictEqual({ kind: "a", x: 1 })
    expect(codec.encode({ kind: "a", x: 1 }, ty)).toEqual(wire)
    expect(codec.decode({ k: "undef" }, ty)).toBeUndefined()
  })

  it("an alias-typed record keeps declaration order, at the root and under every wrapper", () => {
    const x = { a: "s", b: 2 } // JS order a, b; declared b, a
    const wire = recV(["b", i(2)], ["a", s("s")])
    expect(codec.encode(x, ref("t:m#AAR"))).toEqual(wire)
    expect(codec.encode([x], arr(ref("t:m#AR")))).toEqual(arrV(wire))
    expect(codec.encode(x, opt(ref("t:m#AAR")))).toEqual(wire)
    expect(codec.encode([1, x], tup(num, ref("t:m#AR")))).toEqual(arrV(i(1), wire))
    expect(codec.encode(new Map([["k", x]]), mapOf(str, ref("t:m#AR")))).toEqual({ k: "map", entries: [[s("k"), wire]] })
  })
})

// --- encode / decode details ---------------------------------------------------------------------

describe("encode and decode", () => {
  it("absent optional stays absent; undefined stays undefined (undefined is not missing)", () => {
    const ty = ref("t:m#Opts")
    expect(codec.encode({ b: undefined }, ty)).toEqual(recV(["b", { k: "undef" }]))
    expect(codec.encode({ a: undefined, b: 1 }, ty)).toEqual(recV(["a", { k: "undef" }], ["b", i(1)]))
    expect(codec.decode(recV(["b", { k: "undef" }]), ty)).toStrictEqual({ b: undefined })
    expect(codec.decode(recV(["a", { k: "undef" }], ["b", i(1)]), ty)).toStrictEqual({ a: undefined, b: 1 })
    expect(codec.decode(recV(["a", i(5)], ["b", i(1)]), ty)).toStrictEqual({ a: 5, b: 1 })
  })

  it("-0 encodes as negZero, which inhabits the literal 0 and decodes back to -0", () => {
    expect(codec.encode(-0, num)).toEqual({ k: "negZero" })
    expect(codec.encode(-0, lit(0))).toEqual({ k: "negZero" })
    expect(codec.inhabits({ k: "negZero" }, lit(0))).toBeNull()
    expect(Object.is(codec.decode({ k: "negZero" }, num), -0)).toBe(true)
  })

  it("strings are compared by code units: lone surrogates round-trip, nothing is normalised", () => {
    for (const x of ["\ud800", "a\udc00", "NaN", "+Inf", ""]) {
      expect(codec.decode(codec.encode(x, str), str)).toBe(x)
    }
  })

  it("encodes a union by its tag and rebuilds it with the tag field", () => {
    const x = { kind: "b", y: "hi" }
    const wire: TslValue = { k: "variant", tag: "b", value: recV(["kind", s("b")], ["y", s("hi")]) }
    expect(codec.encode(x, U)).toEqual(wire)
    expect(codec.decode(wire, U)).toStrictEqual(x)
  })

  it("decodes shared envelopes through the resolved root", () => {
    const shared: TslValue = { k: "shared", slots: [i(7)], root: arrV({ k: "ref", slot: 0 }, { k: "ref", slot: 0 }) }
    expect(codec.decode(shared, arr(num))).toEqual([7, 7])
    expect(codec.inhabits(shared, arr(str))).not.toBeNull()
    expect(codec.inhabits({ k: "shared", slots: [], root: s("a") }, E)).toBeNull()
  })

  it("decode throws a TslValueError with a path when the value does not inhabit", () => {
    try {
      codec.decode(recV(["b", i(1)], ["a", i(2)]), R)
      throw new Error("expected a throw")
    } catch (e) {
      expect(e).toBeInstanceOf(TslValueError)
      expect((e as TslValueError).path).toBe("$.a")
    }
  })

  it("raw positions pass through; encodeUntyped is structural", () => {
    const lib: TsirType = { k: "lib", model: "lib:x/y#Z" as never, args: [] }
    expect(codec.encode({ b: [1, undefined] }, lib)).toEqual(recV(["b", arrV(i(1), { k: "undef" })]))
    expect(codec.encodeUntyped(new Map([[1, new Set(["q"])]]))).toEqual({ k: "map", entries: [[i(1), { k: "set", values: [s("q")] }]] })
    expect(codec.inhabits(recV(["z", i(1)]), lib)).toBeNull()
    expect(codec.decode(recV(["z", i(1)]), lib)).toEqual({ z: 1 })
    expect(() => codec.encodeUntyped(null)).toThrow(TslValueError)
    expect(() => codec.encodeUntyped(1n)).toThrow(TslValueError)
    const cyc: Record<string, unknown> = {}
    cyc.self = cyc
    expect(() => codec.encodeUntyped(cyc)).toThrow(/cyclic/)
  })
})

// --- encodeAt: total ---------------------------------------------------------------------------------

describe("encodeAt never throws", () => {
  class DupSet extends Set<unknown> {
    override [Symbol.iterator](): SetIterator<unknown> {
      return [0, -0][Symbol.iterator]() as SetIterator<unknown>
    }
  }
  class DupMap extends Map<unknown, unknown> {
    override [Symbol.iterator](): MapIterator<[unknown, unknown]> {
      return [[0, 1], [-0, 2]][Symbol.iterator]() as MapIterator<[unknown, unknown]>
    }
  }
  const cases: readonly (readonly [string, unknown, TsirType, string, RegExp])[] = [
    ["a duplicate map key after SameValueZero", new DupMap(), mapOf(num, num), "$[1].key", /duplicate map key/],
    ["a bigint", 1n, { k: "bigint" }, "$", /bigint/],
    ["a bigint inside a field", { n: 1n }, ref("t:m#BadField"), "$", /bigint/],
    ["a function", () => 1, { k: "fn", params: [], result: num, throws: null }, "$", /function/],
    ["a function in raw position", { f: () => 1 }, { k: "opaque", origin: { k: "lib", name: "x" } }, "$.f", /function/],
    ["a missing required field", { b: 1 }, R, "$", /missing required field a/],
    ["a wrongly typed field", { b: "x", a: "y" }, R, "$.b", /expected a number/],
    ["an unknown union tag", { kind: "zz" }, U, "$.kind", /unknown tag/],
    ["a union value without a tag", {}, U, "$.kind", /tag field/],
    ["a non-member enum string", "zz", E, "$", /member of E/],
    ["a non-member enum in an array", ["a", "zz"], arr(E), "$[1]", /member of E/],
    ["a non-primitive map key", new Map([[{ k: 1 }, 1]]), mapOf(str, num), "$[0].key", /primitive/],
    ["a non-primitive set element", new Set([[1]]), setOf(num), "$[0]", /primitive/],
    ["a map key outside the key type", new Map([["zz", 1]]), mapOf(E, num), "$[0].key", /outside the key type/],
    ["a duplicate set key after SameValueZero", new DupSet(), setOf(num), "$[1]", /duplicate set key/],
    ["null where a number is expected", null, num, "$", /expected a number/],
    ["a tuple of the wrong length", [1], tup(num, num), "$", /tuple of 2/],
    ["undefined where the nil is null", undefined, { k: "option", some: num, none: "null" }, "$", /expected a number, got a undefined/],
    ["null where the nil is undefined", null, opt(num), "$", /expected a number, got null/],
    ["undefined where null is expected", undefined, { k: "null" }, "$", /expected null/],
    ["a number where a Date is expected", 0, DATE_VALUE_TYPE, "$", /expected a Date, got a number/],
    ["an object with the prototype of Date", Object.create(Date.prototype), DATE_VALUE_TYPE, "$", /expected a Date/],
    ["a Date where a record is expected", new Date(0), R, "$", /got a Date/],
    ["an alias cycle", 1, ref("t:m#X"), "$", /recursive through aliases only/],
    ["an unknown declaration", 1, ref("t:m#Nope"), "$", /has no declaration/],
  ]
  for (const [name, x, ty, path, reason] of cases) {
    it(name, () => {
      const out = codec.encodeAt(x, ty)
      expect(out.ok).toBe(false)
      if (!out.ok) {
        expect(out.path).toBe(path)
        expect(out.reason).toMatch(reason)
      }
      expect(() => codec.encode(x, ty)).toThrow(TslValueError)
    })
  }

  it("returns the encoding on success", () => {
    expect(codec.encodeAt(1, num)).toEqual({ ok: true, value: i(1) })
  })

  it("a deeply nested value encodes", () => {
    let deep: unknown = []
    for (let n = 0; n < 200_000; n += 1) deep = [deep]
    const ty: TsirType = { k: "opaque", origin: { k: "lib", name: "x" } }
    expect(codec.encodeAt(deep, ty).ok).toBe(true)
  })
})

// --- inhabits: the table ported from drt/test/arbitrary.test.ts:390-432 --------------------------------

describe("inhabits (ported from drt encodingInhabits, T-P4-10/11)", () => {
  type Row = readonly [source: string, name: string, v: TslValue, ty: TsirType, inhabits: boolean]
  const numSet = setOf(num)
  const strMap = mapOf(str, num)
  const shared = (root: TslValue): TslValue => ({ k: "shared", slots: [], root })
  const ROWS: readonly Row[] = [
    // "follows the oracle decoders on literals, strings, keys and envelopes" (:390-409)
    [":392", "-0 inhabits the literal 0", { k: "negZero" }, lit(0), true],
    [":393", "an enum member", s("a"), E, true],
    [":394", "a string literal", s("x"), lit("x"), true],
    [":395", "an envelope is its resolved root", shared(s("a")), E, true],
    [":397", "a set of distinct numbers", { k: "set", values: [i(1), i(2)] }, numSet, true],
    [":398", "a set with a repeated number", { k: "set", values: [i(1), i(1)] }, numSet, false],
    [":399", "int 0 and negZero collide (SameValueZero)", { k: "set", values: [i(0), { k: "negZero" }] }, numSet, false],
    [":400", "two NaN collide", { k: "set", values: [{ k: "nan" }, { k: "nan" }] }, numSet, false],
    [":401", "2^53 and 2^53+1 are two distinct keys (exact digits)", { k: "set", values: [i(2 ** 53), i("9007199254740993")] }, numSet, true],
    [":403", "two fractions: the oracle answers `outside`, not malformed", { k: "set", values: [frac("0.5"), frac("0.25")] }, numSet, true],
    [":405", "a map with a repeated string key", { k: "map", entries: [[s("a"), i(1)], [s("a"), i(2)]] }, strMap, false],
    // "agrees with the oracle's key decoders on enum/literal keys (T-P4-11)" (:411-421)
    [":414", "a non-member key in a Set<enum>", { k: "set", values: [s("zz")] }, setOf(E), false],
    [":415", "a non-member key in a Map<enum, _>", { k: "map", entries: [[s("zz"), i(1)]] }, mapOf(E, num), false],
    [":416", "a member key in a Set<enum>", { k: "set", values: [s("a")] }, setOf(E), true],
    // `inhabits` is exactly the Lean decoders (T-VAL-03): `decLitNum` admits the literal's own value only.
    [":418", "another fraction does not inhabit a fractional literal (decLitNum)", frac("0.25"), lit(0.5), false],
    [":418", "the double of a fractional literal inhabits it, whatever decimal names it", frac("5e-1"), lit(0.5), true],
    // "terminates on an alias-only cycle: nothing inhabits it (T-P4-11)" (:423-432)
    ...(["t:m#X", "t:m#OptA"] as const).flatMap((id): Row[] => [
      [":425", `${id}: nothing inhabits the cycle`, i(1), ref(id), false],
      [":427", `${id}: not even through an envelope`, shared(i(1)), ref(id), false],
    ]),
    [":425", "an array of the alias-only cycle: a number is not an array", i(1), arr(ref("t:m#X")), false],
    [":427", "an array of the alias-only cycle, through an envelope", shared(i(1)), arr(ref("t:m#X")), false],
    [":430", "undefined inhabits the option cycle without entering it", { k: "undef" }, ref("t:m#OptA"), true],
    [":431", "recursion through a container terminates on the value", arrV(arrV()), ref("t:m#Tree"), true],
  ]
  for (const [source, name, v, ty, expected] of ROWS) {
    it(`drt ${source}: ${name}`, () => {
      const out = codec.inhabits(v, ty)
      if (expected) expect(out).toBeNull()
      else expect(out).not.toBeNull()
    })
  }

  // The value-level (`inhabits(x, ty, ctx)`) rows of the same test, as `encodeAt`: a value has an encoding iff it inhabits.
  const VALUE_ROWS: readonly (readonly [string, string, unknown, TsirType, boolean])[] = [
    [":426", "1 at an alias-only cycle", 1, ref("t:m#X"), false],
    [":426", "1 at the option cycle", 1, ref("t:m#OptA"), false],
    [":426", "1 at an array of the cycle", 1, arr(ref("t:m#X")), false],
    [":429", "undefined at the option cycle", undefined, ref("t:m#OptA"), true],
    [":430", "nested empty arrays at the container alias", [[], [[]]], ref("t:m#Tree"), true],
    [":431", "an empty array of the cycle", [], arr(ref("t:m#X")), true],
  ]
  for (const [source, name, x, ty, expected] of VALUE_ROWS) {
    it(`drt inhabits ${source}: ${name}`, () => {
      expect(codec.encodeAt(x, ty).ok).toBe(expected)
    })
  }

  it("more Lean-decoder behaviour: records are declared-fields-only, once each, required present", () => {
    expect(codec.inhabits(recV(["b", i(1)], ["a", s("x")]), R)).toBeNull()
    expect(codec.inhabits(recV(["a", s("x")], ["b", i(1)]), R)).toBeNull() // order is not checked by the decoder
    expect(codec.inhabits(recV(["b", i(1)]), R)).toMatch(/missing required field a/)
    expect(codec.inhabits(recV(["b", i(1)], ["a", s("x")], ["c", i(1)]), R)).toMatch(/no field c is declared/)
    expect(codec.inhabits(recV(["b", i(1)], ["b", i(2)], ["a", s("x")]), R)).toMatch(/appears twice/)
    expect(codec.inhabits(recV(["b", { k: "undef" }], ["a", s("x")]), R)).toMatch(/^\$\.b: /)
    // optional: absent or undefined is none; a required option field accepts undefined too
    expect(codec.inhabits(recV(["b", { k: "undef" }]), ref("t:m#Opts"))).toBeNull()
    expect(codec.inhabits(recV(["a", { k: "undef" }], ["b", i(1)]), ref("t:m#Opts"))).toBeNull()
    expect(codec.inhabits(recV(["a", s("no")], ["b", i(1)]), ref("t:m#Opts"))).toMatch(/^\$\.a: /)
    expect(codec.inhabits(recV(), ref("t:m#Opts"))).toMatch(/missing required field b/) // b: number | undefined is required
  })

  it("unions need a declared tag and that variant's record", () => {
    const ok: TslValue = { k: "variant", tag: "a", value: recV(["kind", s("a")], ["x", i(1)]) }
    expect(codec.inhabits(ok, U)).toBeNull()
    expect(codec.inhabits({ k: "variant", tag: "zz", value: recV() }, U)).toMatch(/unknown tag/)
    expect(codec.inhabits(recV(["kind", s("a")]), U)).toMatch(/expected a variant/)
    expect(codec.inhabits({ k: "variant", tag: "a", value: recV(["kind", s("b")], ["x", i(1)]) }, U)).toMatch(/^\$\.kind: /)
  })

  it("a refused type is inhabited by nothing", () => {
    expect(codec.inhabits(i(1), { k: "bigint" })).toBe(`$: ${FORM_REFUSALS.bigint}`)
    expect(codec.inhabits(recV(["n", i(1)]), ref("t:m#BadField"))).toMatch(/has no codec/)
  })

  it("keys are primitive and distinct under SameValueZero; strings compare by code unit", () => {
    expect(codec.inhabits({ k: "set", values: [s("\ud800"), s("\ud801")] }, setOf(str))).toBeNull()
    expect(codec.inhabits({ k: "set", values: [s("\ud800"), s("\ud800")] }, setOf(str))).toMatch(/distinct keys/)
    expect(codec.inhabits({ k: "set", values: [arrV()] }, setOf(num))).toMatch(/key of kind/)
    expect(codec.inhabits({ k: "set", values: [i(1)] }, setOf(str))).toMatch(/key of kind str/)
    expect(codec.inhabits({ k: "set", values: [{ k: "bool", value: true }] }, setOf(lit(true)))).toBeNull()
    expect(codec.inhabits({ k: "set", values: [{ k: "bool", value: false }] }, setOf(lit(true)))).not.toBeNull()
    expect(codec.inhabits({ k: "set", values: [i(2)] }, setOf(lit(2)))).toBeNull()
    expect(codec.inhabits({ k: "set", values: [i(3)] }, setOf(lit(2)))).not.toBeNull()
  })

  it("a number literal compares exactly: an integer by digits, never as a double", () => {
    expect(codec.inhabits(i(5), lit(5))).toBeNull()
    expect(codec.inhabits(i(6), lit(5))).not.toBeNull()
    expect(codec.inhabits(i("9007199254740993"), lit(2 ** 53))).not.toBeNull()
    expect(codec.inhabits({ k: "negZero" }, lit(1))).not.toBeNull()
  })
})

// --- review of T-VAL-03: order, variants, tuple length, fractional literals, `outside` ------------------

describe("entry order is part of the encoding", () => {
  it("a 3-entry Map and a 3-element Set keep insertion order through encode and decode", () => {
    const m = new Map([["c", 3], ["a", 1], ["b", 2]])
    const wire = codec.encode(m, mapOf(str, num))
    expect(wire).toEqual({ k: "map", entries: [[s("c"), i(3)], [s("a"), i(1)], [s("b"), i(2)]] })
    expect([...(codec.decode(wire, mapOf(str, num)) as Map<string, number>)]).toEqual([["c", 3], ["a", 1], ["b", 2]])
    const st = new Set([3, 1, 2])
    const sw = codec.encode(st, setOf(num))
    expect(sw).toEqual({ k: "set", values: [i(3), i(1), i(2)] })
    expect([...(codec.decode(sw, setOf(num)) as Set<number>)]).toEqual([3, 1, 2])
  })
})

describe("union variants with different record shapes", () => {
  it("the second variant is encoded and decoded through its own record, not the first", () => {
    const b = { kind: "b" }
    expect(codec.encode(b, U)).toEqual({ k: "variant", tag: "b", value: recV(["kind", s("b")]) })
    expect(codec.decode({ k: "variant", tag: "b", value: recV(["kind", s("b")], ["y", s("q")]) }, U)).toStrictEqual({ kind: "b", y: "q" })
    // VA requires x: a `b` value must not be checked against it, and vice versa.
    expect(codec.inhabits({ k: "variant", tag: "b", value: recV(["kind", s("b")], ["x", i(1)]) }, U)).toMatch(/no field x is declared/)
    expect(codec.inhabits({ k: "variant", tag: "a", value: recV(["kind", s("a")]) }, U)).toMatch(/missing required field x/)
    expect(codec.encodeAt({ kind: "b", x: 1 }, U)).toEqual({ ok: true, value: { k: "variant", tag: "b", value: recV(["kind", s("b")]) } })
    expect(codec.encodeAt({ kind: "a", y: "q" }, U).ok).toBe(false)
  })
})

describe("tuple length and fractional literals in inhabits", () => {
  const t2 = tup(num, num)
  it("a tuple needs exactly its length", () => {
    expect(codec.inhabits(arrV(i(1), i(2)), t2)).toBeNull()
    expect(codec.inhabits(arrV(i(1)), t2)).toMatch(/tuple of 2, got 1/)
    expect(codec.inhabits(arrV(i(1), i(2), i(3)), t2)).toMatch(/tuple of 2, got 3/)
    expect(codec.inhabits(i(1), t2)).toMatch(/tuple of 2/)
    expect(codec.inhabits(arrV(), tup())).toBeNull()
    expect(codec.inhabits(arrV(i(1)), tup())).not.toBeNull()
  })

  it("a fractional literal admits its own value only", () => {
    for (const v of [i(0), i(1), { k: "negZero" }, { k: "nan" }, { k: "posInf" }, { k: "negInf" }, s("0.5"), { k: "bool", value: true }] as TslValue[]) {
      expect(codec.inhabits(v, lit(0.5)), v.k).not.toBeNull()
    }
    expect(codec.inhabits(frac("9.75"), lit(0.5))).not.toBeNull()
    expect(codec.inhabits(frac("0.5"), lit(0.5))).toBeNull()
    expect(codec.inhabits(frac("0.5"), lit(1))).not.toBeNull() // an integral literal never admits a fraction
  })
})

describe("outside: the oracle's second answer (two fractions cannot be told apart)", () => {
  const OUT = "outside: nonIntegral"
  const two = { k: "set", values: [frac("0.5"), frac("0.25")] } as const
  it("is reported exactly for two frac keys, while inhabits stays null (drt :403)", () => {
    expect(codec.inhabits(two, setOf(num))).toBeNull()
    expect(codec.outside(two, setOf(num))).toBe(OUT)
    expect(codec.outside({ k: "map", entries: [[frac("0.5"), i(1)], [frac("1.5"), i(2)]] }, mapOf(num, num))).toBe(OUT)
    expect(codec.outside({ k: "set", values: [frac("0.5"), i(1)] }, setOf(num))).toBeNull()
    expect(codec.outside({ k: "set", values: [frac("0.5")] }, setOf(num))).toBeNull()
    expect(codec.outside({ k: "set", values: [i(1), i(2)] }, setOf(num))).toBeNull()
    expect(codec.outside(i(1), num)).toBeNull()
  })

  it("is found under wrappers, records and envelopes", () => {
    const nested = recV(["b", i(1)], ["a", s("x")])
    expect(codec.outside(nested, R)).toBeNull()
    expect(codec.outside(arrV(two, { k: "set", values: [] }), arr(setOf(num)))).toBe(OUT)
    expect(codec.outside({ k: "shared", slots: [], root: two }, setOf(num))).toBe(OUT)
    expect(codec.outside({ k: "variant", tag: "a", value: recV(["kind", s("a")], ["x", i(1)]) }, U)).toBeNull()
  })

  it("follows Lean's loop order: an earlier duplicate or inadmissible key is malformed, not outside", () => {
    expect(codec.outside({ k: "set", values: [i(1), i(1), frac("0.5"), frac("0.25")] }, setOf(num))).toBeNull()
    expect(codec.inhabits({ k: "set", values: [i(1), i(1), frac("0.5"), frac("0.25")] }, setOf(num))).toMatch(/distinct keys/)
    expect(codec.outside({ k: "set", values: [s("zz"), frac("0.5"), frac("0.25")] }, setOf(num))).toBeNull()
    // The pair is reached while key 0 is still being compared, before key 1 (a string) is checked for admission.
    const mixed: TslValue = { k: "set", values: [frac("0.5"), s("a"), frac("0.25")] }
    expect(codec.outside(mixed, setOf(num))).toBe(OUT)
    expect(codec.inhabits(mixed, setOf(num))).toMatch(/key of kind num/)
  })
})
