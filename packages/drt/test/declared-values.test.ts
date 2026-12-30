import { describe, expect, it } from "vitest"
import { typeTable, valueCodec, valuePlaceKey } from "@ts-lean/tsir"
import type { DeclaredLeaf, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { generateCases } from "../src/run.ts"
import type { DrtFunction } from "../src/run.ts"

/* T-P6-678: `drt` compares on inputs that a caller can pass. What a function answers for `NaN` where it takes `1 | 2` is asked by nobody. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const decls = [{ k: "record", id: "t:m#R", name: "R", exact: true, fields: [{ name: "n", type: NUM, optional: false }] }] as unknown as TsirTypeDecl[]
const codec = valueCodec(typeTable(decls))
const R = { k: "ref", decl: "t:m#R" } as TsirType
const small: DeclaredLeaf = { k: "values", values: [1, 2, 3] }
const key = (owner: string, ...path: (string | number)[]): string => valuePlaceKey({ owner, path })

/** The arguments of the cases of `C.m(p)` of an object that `new C(n)` made: the first is that of the constructor. */
const drawn = (declared?: ReadonlyMap<string, DeclaredLeaf>, literals = false): readonly (readonly unknown[])[] => {
  const places = [{ owner: "v:m#C.constructor", path: [0] }, { owner: "v:m#C.m", path: [1] }, { owner: "v:m#C.m", path: [2] }]
  const fn = { key: "v:m#C.m", module: "m", kind: "function", params: [NUM, STR, R], ...(declared === undefined ? {} : { declared: { values: declared, places } }) } as unknown as DrtFunction
  return generateCases(fn, 7, 200, codec, literals ? { numbers: [7, 8], strings: ["seven"], bigints: [] } as never : undefined).map((c) => c.args.map((arg, i) => codec.decode(arg, fn.params[i]!)))
}

describe("the drawn inputs", () => {
  it("are values of the declared types, each of a small union, with and without the literals of the module", () => {
    const declared = new Map<string, DeclaredLeaf>([[key("v:m#C.constructor", 0), small], [key("v:m#C.m", 1), { k: "text", texts: ["x", ""], holes: ["string"] }], [key("t:m#R", "n"), { k: "values", values: [8, 9] }]])
    for (const literals of [false, true]) {
      const cases = drawn(declared, literals)
      expect(new Set(cases.map(([n]) => n))).toEqual(new Set([1, 2, 3]))
      expect(cases.every(([, s]) => (s as string).startsWith("x"))).toBe(true)
      expect(new Set(cases.map(([, s]) => s)).size).toBeGreaterThan(20)
      expect(new Set(cases.map(([, , r]) => (r as { readonly n: number }).n))).toEqual(new Set([8, 9]))
    }
  })

  it("stay as they were where nothing is said, or nobody can say it", () => {
    const wide = drawn()
    expect(new Set(wide.map(([n]) => n)).size).toBeGreaterThan(20)
    expect(drawn(new Map([[key("v:m#C.constructor", 0), { k: "unread", why: "because" }]]))).toEqual(wide)
    // The parameter of the method is no parameter of the constructor.
    expect(drawn(new Map([[key("v:m#C.m", 0), small]]))).toEqual(wide)
  })
})
