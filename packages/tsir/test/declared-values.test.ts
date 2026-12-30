import { describe, expect, it } from "vitest"
import { fitted, misfitOf, typeTable, valuePlaceKey } from "../src/index.ts"
import type { DeclaredLeaf, TsirType, TsirTypeDecl } from "../src/index.ts"

/* T-P6-678: whether a value is one of the declared type, where the TSIR has a wider type, and one of the type for a value that is none. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const x = <T>(value: unknown): T => value as T
const ref = (name: string): TsirType => x({ k: "ref", decl: `t:m#${name}` })
const span = { file: "m", start: 0, end: 0, line: 1, column: 1 }
const field = (name: string, type: TsirType, optional = false) => ({ name, type, optional })
const decls = x<TsirTypeDecl[]>([
  { k: "record", id: "t:m#R", name: "R", exact: true, span, fields: [field("n", NUM), field("s", STR), field("o", NUM, true)] },
  { k: "alias", id: "t:m#A", name: "A", span, target: NUM },
  { k: "typeofUnion", id: "t:m#U", name: "U", span, members: [STR, NUM] },
  { k: "typeofUnion", id: "t:m#D", name: "D", span, members: [{ k: "opaque", origin: { k: "lib", name: "es/Date" } }, { k: "ref", decl: "t:m#V" }] },
  { k: "typeofUnion", id: "t:m#L", name: "L", span, members: [{ k: "array", elem: NUM }, { k: "ref", decl: "t:m#V" }] },
  { k: "record", id: "t:m#V", name: "V", exact: true, span, fields: [field("k", STR), field("d", NUM)] },
  { k: "record", id: "t:m#W", name: "W", exact: true, span, fields: [field("k", STR), field("d", NUM)] },
  { k: "union", id: "t:m#T", name: "T", span, tagField: "k", variants: [{ tag: "v", record: "t:m#V" }, { tag: "w", record: "t:m#W" }] },
])
const types = typeTable(decls)
const FN = { owner: "v:m#f", path: [0] }
const small: DeclaredLeaf = { k: "values", values: [1, 2] }
const at = (...path: (string | number)[]): string => valuePlaceKey({ owner: "v:m#f", path })
const of = (name: string, ...path: (string | number)[]): string => valuePlaceKey({ owner: `t:m#${name}`, path })
const ask = (value: unknown, type: TsirType, declared: Record<string, DeclaredLeaf>) => {
  const map = new Map(Object.entries(declared))
  return { misfit: misfitOf(value, type, FN, "x", map, types), fitted: fitted(value, type, FN, map, types) }
}

describe("a value at a place whose declared type is narrower than that of the TSIR", () => {
  it("is found at each place, and gets a value of the type there; what is right stays the same object", () => {
    const list = (elem: TsirType): TsirType => x({ k: "array", elem })
    const rows: readonly (readonly [TsirType, Record<string, DeclaredLeaf>, unknown, unknown, string])[] = [
      [NUM, { [at(0)]: small }, 2, NaN, "x"],
      [x({ k: "option", some: NUM, none: "null" }), { [at(0)]: small }, 1, 7, "x"],
      [list(NUM), { [at(0, "[]")]: small }, [1, 2], [1, 3], "x[1]"],
      [x({ k: "tuple", elems: [NUM, NUM] }), { [at(0, 1)]: small }, [9, 1], [9, 9], "x[1]"],
      [x({ k: "set", elem: NUM }), { [at(0, "[]")]: small }, new Set([1]), new Set([0]), "an element of x"],
      [x({ k: "map", key: STR, value: NUM }), { [at(0, "value")]: small }, new Map([["a", 1]]), new Map([["a", 0]]), 'x["a"]'],
      [x({ k: "map", key: NUM, value: STR }), { [at(0, "key")]: small }, new Map([[1, "a"]]), new Map([[0, "a"]]), "a key of x"],
      [x({ k: "map", key: STR, value: NUM }), { [at(0, "value")]: small }, { a: 1 }, { a: 0 }, 'x["a"]'],
      [ref("R"), { [of("R", "n")]: small }, { n: 1, s: "" }, { n: 0, s: "" }, "x.n"],
      [ref("R"), { [of("R", "o")]: small }, { n: 1, s: "", o: undefined }, { n: 1, s: "", o: 0 }, "x.o"],
      [ref("A"), { [of("A")]: small }, 1, 0, "x"],
      [ref("U"), { [of("U", 1)]: small }, "any", 0, "x"],
      [ref("D"), { [of("V", "d")]: small }, new Date(0), { k: "v", d: 0 }, "x.d"],
      [ref("L"), { [of("L", 0, "[]")]: small }, { k: "v", d: 0 }, [0], "x[0]"],
      [ref("T"), { [of("W", "d")]: small }, { k: "v", d: 0 }, { k: "w", d: 0 }, "x.d"],
      [list(ref("R")), { [of("R", "n")]: small }, [{ n: 2, s: "" }], [{ n: 2, s: "" }, { n: -0.5, s: "" }], "x[1].n"],
    ]
    for (const [type, declared, right, wrong, place] of rows) {
      const good = ask(right, type, declared)
      expect(good.misfit, place).toBeUndefined()
      expect(good.fitted, place).toBe(right)
      const bad = ask(wrong, type, declared)
      expect(bad.misfit, place).toMatchObject({ at: place })
      expect(bad.misfit, place).not.toHaveProperty("unread")
      expect(ask(bad.fitted, type, declared).misfit, place).toBeUndefined()
      expect(bad.fitted, place).not.toEqual(wrong)
    }
  })

  it("`null` and `undefined` are those of the option, and a place without an entry has every value", () => {
    const option = x<TsirType>({ k: "option", some: NUM, none: "both" })
    for (const none of [null, undefined]) expect(ask(none, option, { [at(0)]: small })).toEqual({ misfit: undefined, fitted: none })
    expect(ask(NaN, NUM, { [at(1)]: small }).misfit).toBeUndefined()
    expect(ask(NaN, NUM, {}).fitted).toBeNaN()
  })

  it("each value of a small union is one for some value that is none", () => {
    const made = [0, 1.5, 4, NaN, -8, Infinity, 5].map((n) => ask(n, NUM, { [at(0)]: { k: "values", values: [3, 7, 9] } }).fitted)
    expect(new Set(made)).toEqual(new Set([3, 7, 9]))
  })

  it("a text is one of a template type as TypeScript says it", () => {
    const text = (texts: string[], holes: ("string" | "number" | "bigint")[]): DeclaredLeaf => ({ k: "text", texts, holes })
    const rows: readonly (readonly [DeclaredLeaf, readonly string[], readonly string[]])[] = [
      [text(["x", ""], ["string"]), ["x", "xy"], ["", "y", "yx"]],
      [text(["a", "b"], ["string"]), ["ab", "a-b"], ["a", "b", "aba"]],
      [text(["aa", "aa"], ["string"]), ["aaaa", "aabaa"], ["aa", "aaa"]],
      [text(["v", ""], ["number"]), ["v1", "v-1.5", "v1e3", "v0x1"], ["v", "vx", "vInfinity", "vNaN"]],
      [text(["", "n"], ["bigint"]), ["0n", "-12n"], ["n", "01n", "1.5n", "-n"]],
      [text(["", "-", ""], ["string", "string"]), ["-", "a-b", "a-b-c"], ["", "ab"]],
      // The first hole ends at the first `-`.
      [text(["", "-", ""], ["string", "number"]), ["a-1", "-1"], ["a-b-1", "a-"]],
      // Two holes without a text between them: the first has one character.
      [text(["", "", ""], ["string", "string"]), ["a", "ab"], [""]],
      [text(["", "", ""], ["number", "string"]), ["1", "1a"], ["a1", ""]],
    ]
    for (const [leaf, right, wrong] of rows) {
      const declared = { [at(0)]: leaf }
      for (const value of right) expect(ask(value, STR, declared).misfit, `${JSON.stringify(leaf)} has ${value}`).toBeUndefined()
      for (const value of wrong) {
        expect(ask(value, STR, declared).misfit, `${JSON.stringify(leaf)} has not ${value}`).toEqual({ at: "x", value })
        expect(ask(ask(value, STR, declared).fitted, STR, declared).misfit, `made for ${value}`).toBeUndefined()
      }
    }
  })

  it("nobody can say it of a type that was not read: the value stays, with the reason; one that is certainly none is named first", () => {
    const unread: DeclaredLeaf = { k: "unread", why: "because" }
    expect(ask("a", STR, { [at(0)]: unread })).toEqual({ misfit: { at: "x", value: "a", unread: "because" }, fitted: "a" })
    expect(ask({ n: 0, s: "a" }, ref("R"), { [of("R", "s")]: unread, [of("R", "n")]: small }).misfit).toEqual({ at: "x.n", value: 0 })
    expect(ask({ n: 1, s: "a", o: 0 }, ref("R"), { [of("R", "s")]: unread, [of("R", "o")]: small }).misfit).toEqual({ at: "x.o", value: 0 })
  })

  it("where the TSIR has one type for several, a value that each has is one, and of any other nobody can say it", () => {
    const several = (...each: DeclaredLeaf[]): Record<string, DeclaredLeaf> => ({ [at(0)]: { k: "several", of: each } })
    expect(ask(2, NUM, several(small, { k: "values", values: [2, 3] })).misfit).toBeUndefined()
    const { misfit, fitted: made } = ask(1, NUM, several(small, { k: "values", values: [2, 3] }))
    expect(misfit).toEqual({ at: "x", value: 1, unread: expect.stringContaining("one type for several") })
    expect(made).toBe(2)
    expect(ask(5, NUM, several(small, { k: "values", values: [8] })).fitted, "none has both").toBe(5)
    expect(ask(1, NUM, several(small, { k: "unread", why: "because" })).misfit).toEqual({ at: "x", value: 1, unread: "because" })
  })
})
