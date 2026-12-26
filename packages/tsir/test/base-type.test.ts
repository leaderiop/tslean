import { describe, expect, it } from "vitest"

import { NO_LIBRARY_FACTS, baseTypeOf, functionFlows, indexedElementOf, typeTable } from "../src/index.ts"
import type { TsirExpr, TsirFunction, TsirType, TsirTypeDecl } from "../src/index.ts"
import { BOOM, NUM, local, span } from "./support/positions.ts"

/* T-P6-228: the type whose operations a value has. The checker gives a value its narrowest type (`"xyz"`, `"a" | "b"`), and what
 * is done with it is decided by the primitive type it is a value of. */

const STR: TsirType = { k: "str" }
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:${name}` as never })
const literal = (value: string | number | boolean): TsirType => ({ k: "lit", value })
const alias = (name: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: `t:${name}` as never, name, target })

const decls: readonly TsirTypeDecl[] = [
  { k: "enum", id: "t:two" as never, name: "two", members: ["abc", "de"] },
  { k: "record", id: "t:rec" as never, name: "rec", fields: [], exact: true },
  { k: "typeofUnion", id: "t:sum" as never, name: "sum", members: [STR, NUM] },
  alias("text", literal("xyz")),
  alias("textAgain", ref("text")),
  alias("twoAgain", ref("two")),
  alias("recAgain", ref("rec")),
  alias("maybeText", { k: "option", some: ref("text"), none: "undef" }),
  alias("cycle", ref("cycle")),
]
const table = new Map(decls.map((d) => [d.id as string, d]))

describe("baseTypeOf (T-P6-228)", () => {
  it("a literal has the type of its value, and a union of string literals is a string, through aliases", () => {
    const base = (type: TsirType): TsirType => baseTypeOf(type, table)
    expect([literal("xyz"), literal(""), STR, ref("text"), ref("textAgain"), ref("two"), ref("twoAgain")].map(base)).toEqual(Array(7).fill(STR))
    expect([literal(1), literal(0), NUM].map(base)).toEqual(Array(3).fill(NUM))
    expect([literal(true), literal(false), { k: "bool" } as const].map(base)).toEqual(Array(3).fill({ k: "bool" }))
  })

  it("any other type is itself, an alias resolved", () => {
    const itself: readonly TsirType[] = [
      { k: "array", elem: literal("xyz"), readonly: true },
      { k: "option", some: literal("xyz"), none: "undef" },
      { k: "null" },
      { k: "bigint" },
      ref("rec"),
      ref("sum"),
      ref("cycle"),
      ref("undeclared"),
    ]
    for (const type of itself) expect(baseTypeOf(type, table)).toEqual(type)
    expect(baseTypeOf(ref("recAgain"), table)).toEqual(ref("rec"))
  })
})

describe("indexedElementOf (T-P6-228)", () => {
  const element = (type: TsirType): TsirType | undefined => indexedElementOf(type, table)
  const optionOf = (some: TsirType, none: "undef" | "null" | "both"): TsirType => ({ k: "option", some, none })

  it("an element of a text is a string, whatever type the text has, also behind an option", () => {
    for (const text of [STR, literal("xyz"), ref("textAgain"), ref("two"), ref("twoAgain")]) {
      expect([text, optionOf(text, "undef"), optionOf(text, "null"), optionOf(text, "both")].map(element)).toEqual(Array(4).fill(STR))
    }
    // The option is itself an alias (`type Maybe = "xyz" | undefined`).
    expect(element(ref("maybeText"))).toEqual(STR)
  })

  it("an element of an array is its element as declared, and no other type has one", () => {
    const list: TsirType = { k: "array", elem: literal("xyz"), readonly: true }
    expect([list, optionOf(list, "undef")].map(element)).toEqual([literal("xyz"), literal("xyz")])
    expect([NUM, literal(1), ref("rec"), ref("sum"), { k: "tuple", elems: [STR], readonly: true } as const].map(element)).toEqual(Array(5).fill(undefined))
  })
})

describe("the binding of a `for…of` over a text (T-P6-228)", () => {
  /** The declared type of the place `y` in `for (let y of xs) { y = "v" }`. */
  function bound(iterable: TsirType): TsirType | undefined {
    const value: TsirExpr = { k: "lit", value: "v", type: STR, span }
    const over: TsirExpr = { k: "var", ref: local("xs"), type: iterable, span }
    const fn: TsirFunction = {
      id: "v:input.ts#probe" as never, name: "probe", exported: true, typeParams: [], params: [{ id: local("xs"), name: "xs", type: iterable }], result: { k: "void" }, throws: BOOM,
      effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null, span, specs: null,
      body: [{ k: "forOf", binding: local("y"), iterable: over, label: null, body: [{ k: "assign", target: { k: "local", local: local("y") }, value }] }],
    }
    return functionFlows(fn, { types: typeTable(decls), signature: () => undefined }, NO_LIBRARY_FACTS).sites.find((s) => s.value === value)?.to
  }

  it("is a string, whatever type the text has", () => {
    expect([STR, literal("xyz"), ref("textAgain"), ref("two"), ref("twoAgain")].map(bound)).toEqual(Array(5).fill(STR))
    expect(bound(literal(1))?.k).toBe("opaque")
  })
})
