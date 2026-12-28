import { describe, expect, it } from "vitest"
import { UNKNOWN_TYPE, type DeclTable, type TsirType, type TsirTypeDecl } from "@ts-lean/tsir"
import { holdsUnknown } from "../src/unknown-holders.ts"

// T-P2-150 (D-16 front-core): `holdsUnknown` at its interface. The contract (its doc comment, T-P0-79): a type holds
// `unknown` when the carrier is anywhere inside it, references to record / alias / union declarations followed; a
// declaration met again adds nothing (T-P6-348: on the path or read to its end); any other declaration, or an id the table does not resolve, holds
// nothing. Every case is a pair: the position holding a reference to a holder (true) and the same position holding a
// reference to a declaration that holds nothing (false), so the reference itself is what is followed, not
// `mentionsUnknown` (which stops at a reference) answering for it.

const NUM: TsirType = { k: "num" }
const ref = (decl: string): TsirType => ({ k: "ref", decl: decl as never })
const field = (name: string, type: TsirType) => ({ name, type, optional: false })
const record = (id: string, ...fields: TsirType[]): TsirTypeDecl => ({ k: "record", id: id as never, name: id, fields: fields.map((type, i) => field(`f${i}`, type)), exact: true })
const alias = (id: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: id as never, name: id, target })
const union = (id: string, ...records: string[]): TsirTypeDecl => ({ k: "union", id: id as never, name: id, tagField: "tag", variants: records.map((r, i) => ({ tag: `v${i}`, record: r as never })) })

const DECLS: readonly TsirTypeDecl[] = [
  record("t:Holder", NUM, UNKNOWN_TYPE),
  record("t:Plain", NUM, { k: "str" }),
  alias("t:HolderAlias", { k: "array", elem: UNKNOWN_TYPE, readonly: false }),
  alias("t:PlainAlias", NUM),
  alias("t:AliasToHolder", ref("t:Holder")),
  union("t:HolderUnion", "t:Plain", "t:Holder"),
  union("t:PlainUnion", "t:Plain", "t:Plain2"),
  record("t:Plain2", { k: "bool" }),
  { k: "enum", id: "t:Enum" as never, name: "Enum", members: ["A", "B"] },
  { k: "typeofUnion", id: "t:Prim" as never, name: "Prim", members: [{ k: "str" }, NUM] },
  // A self-recursive record with no unknown, and one whose unknown sits after the cycle.
  record("t:Loop", ref("t:Loop"), NUM),
  record("t:LoopThenHolder", ref("t:LoopThenHolder"), UNKNOWN_TYPE),
  // Two records that refer to each other; neither holds unknown.
  record("t:PingA", ref("t:PingB")),
  record("t:PingB", ref("t:PingA")),
  // A record reached twice in sibling positions: the second visit must not be cut by the first.
  record("t:Twice", ref("t:Holder")),
]

const asMap = (): DeclTable => new Map(DECLS.map((d) => [d.id as string, d]))
const asResolver = (): DeclTable => {
  const byId = new Map(DECLS.map((d) => [d.id as string, d]))
  return { resolve: (id: string) => byId.get(id) }
}

const H = ref("t:Holder")
const P = ref("t:Plain")

/** One row per position: a type built around `inner` (the reference under test). */
const POSITIONS: readonly (readonly [string, (inner: TsirType) => TsirType])[] = [
  ["array element", (t) => ({ k: "array", elem: t, readonly: false })],
  ["set element", (t) => ({ k: "set", elem: t })],
  ["tuple element (not the first)", (t) => ({ k: "tuple", elems: [NUM, t], readonly: false })],
  ["option payload", (t) => ({ k: "option", some: t, none: "undef" })],
  ["map key", (t) => ({ k: "map", key: t, value: NUM })],
  ["map value", (t) => ({ k: "map", key: NUM, value: t })],
  ["function parameter (not the first)", (t) => ({ k: "fn", params: [NUM, t], result: NUM, throws: null })],
  ["function result", (t) => ({ k: "fn", params: [], result: t, throws: null })],
  ["function throws", (t) => ({ k: "fn", params: [], result: NUM, throws: t })],
  ["library type argument (not the first)", (t) => ({ k: "lib", model: "lib:es/Promise" as never, args: [NUM, t] })],
  ["the reference itself", (t) => t],
]

for (const [tableName, table] of [["a ReadonlyMap", asMap], ["a resolver", asResolver]] as const) {
  describe(`holdsUnknown follows references through every position (declarations from ${tableName})`, () => {
    for (const [name, wrap] of POSITIONS) {
      it(`${name}: a reference to a holder record holds unknown; a reference to a plain record does not`, () => {
        expect(holdsUnknown(wrap(H), table())).toBe(true)
        expect(holdsUnknown(wrap(P), table())).toBe(false)
      })
    }
  })
}

describe("holdsUnknown: declarations", () => {
  const decls = asMap()
  it("a record holds unknown through any field (not only the first)", () => {
    expect(holdsUnknown(H, decls)).toBe(true)
    expect(holdsUnknown(ref("t:Twice"), decls)).toBe(true)
  })
  it("an alias holds what its target holds, references in the target followed", () => {
    expect(holdsUnknown(ref("t:HolderAlias"), decls)).toBe(true)
    expect(holdsUnknown(ref("t:AliasToHolder"), decls)).toBe(true)
    expect(holdsUnknown(ref("t:PlainAlias"), decls)).toBe(false)
  })
  it("a union holds unknown when any variant's record does (the second here)", () => {
    expect(holdsUnknown(ref("t:HolderUnion"), decls)).toBe(true)
    expect(holdsUnknown(ref("t:PlainUnion"), decls)).toBe(false)
  })
  it("an enum and a typeof-union hold nothing", () => {
    expect(holdsUnknown(ref("t:Enum"), decls)).toBe(false)
    expect(holdsUnknown(ref("t:Prim"), decls)).toBe(false)
  })
  it("a table is a resolver only when its `resolve` is a function: a Map carrying another `resolve` value is read as a Map", () => {
    const map = Object.assign(new Map(DECLS.map((d) => [d.id as string, d])), { resolve: "not a function" }) as unknown as DeclTable
    expect(holdsUnknown(H, map)).toBe(true)
    expect(holdsUnknown(P, map)).toBe(false)
  })
  it("an id the table does not resolve holds nothing", () => {
    expect(holdsUnknown(ref("t:Missing"), decls)).toBe(false)
    expect(holdsUnknown(ref("t:Missing"), new Map())).toBe(false)
  })
})

describe("holdsUnknown: cycles and repeated references", () => {
  const decls = asMap()
  it("a self-recursive record without unknown terminates and holds nothing", () => {
    expect(holdsUnknown(ref("t:Loop"), decls)).toBe(false)
  })
  it("a self-recursive record with an unknown field after the cycle holds unknown", () => {
    expect(holdsUnknown(ref("t:LoopThenHolder"), decls)).toBe(true)
  })
  it("mutually recursive records without unknown terminate and hold nothing", () => {
    expect(holdsUnknown(ref("t:PingA"), decls)).toBe(false)
    expect(holdsUnknown({ k: "tuple", elems: [ref("t:PingA"), ref("t:PingB")], readonly: false }, decls)).toBe(false)
  })
  it("a declaration of the caller's `met` adds nothing; another one is followed", () => {
    expect(holdsUnknown(H, decls, new Set(["t:Holder"]))).toBe(false)
    expect(holdsUnknown(H, decls, new Set(["t:Plain"]))).toBe(true)
  })
  it("after the answer `false` the caller's `met` has every declaration read, and each of them holds none (T-P6-348)", () => {
    const met = new Set<string>(["t:Plain"])
    expect(holdsUnknown({ k: "tuple", elems: [ref("t:PingA"), P, ref("t:PlainUnion")], readonly: false }, decls, met)).toBe(false)
    expect(met).toEqual(new Set(["t:Plain", "t:PingA", "t:PingB", "t:PlainUnion", "t:Plain2"]))
    for (const id of met) expect(holdsUnknown(ref(id), decls), id).toBe(false)
  })
  it("10 unions of 4 variants, each with two fields of the next union: each declaration is read once (T-P6-348)", () => {
    const next = (i: number): TsirType => ({ k: "option", some: ref(`t:U${i + 1}`), none: "undef" })
    const chain = Array.from({ length: 10 }, (_, i) => [0, 1, 2, 3].map((v) => record(`t:U${i}.${v}`, NUM, next(i), next(i))).concat(union(`t:U${i}`, ...[0, 1, 2, 3].map((v) => `t:U${i}.${v}`)))).flat()
    const byId = new Map([...chain, record("t:U10", NUM)].map((d) => [d.id as string, d]))
    const read: string[] = []
    const table: DeclTable = {
      resolve: (id: string) => {
        if (read.push(id) > 1000) throw new Error("more than 1000 declarations read")
        return byId.get(id)
      },
    }
    expect(holdsUnknown(ref("t:U0"), table)).toBe(false)
    expect(read.toSorted()).toEqual([...byId.keys()].toSorted())
  })
  it("the same declaration in two sibling positions hides no holder (a plain one first, then a holder through it)", () => {
    expect(holdsUnknown({ k: "tuple", elems: [ref("t:PlainUnion"), ref("t:Twice")], readonly: false }, decls)).toBe(true)
    expect(holdsUnknown({ k: "tuple", elems: [ref("t:Twice"), H], readonly: false }, decls)).toBe(true)
  })
})

describe("holdsUnknown: types with no reference", () => {
  const decls = asMap()
  it("the carrier itself and a structural type mentioning it hold unknown, without any declaration", () => {
    expect(holdsUnknown(UNKNOWN_TYPE, new Map())).toBe(true)
    expect(holdsUnknown({ k: "option", some: UNKNOWN_TYPE, none: "null" }, new Map())).toBe(true)
  })
  it("primitives, literals and an opaque type of another origin hold nothing", () => {
    for (const t of [NUM, { k: "str" }, { k: "bool" }, { k: "undef" }, { k: "null" }, { k: "void" }, { k: "bigint" }, { k: "lit", value: 1 }] as TsirType[]) {
      expect(holdsUnknown(t, decls), t.k).toBe(false)
    }
    expect(holdsUnknown({ k: "opaque", origin: { k: "lib", name: "Date" } }, decls)).toBe(false)
  })
  it("a function with no throws type and plain parameters and result holds nothing", () => {
    expect(holdsUnknown({ k: "fn", params: [P], result: P, throws: null }, decls)).toBe(false)
    expect(holdsUnknown({ k: "fn", params: [], result: NUM, throws: P }, decls)).toBe(false)
  })
  it("empty compound types hold nothing", () => {
    expect(holdsUnknown({ k: "tuple", elems: [], readonly: false }, decls)).toBe(false)
    expect(holdsUnknown({ k: "lib", model: "lib:es/Promise" as never, args: [] }, decls)).toBe(false)
  })
})
