import { describe, expect, it } from "vitest"

import "../src/builtins/es/index.ts"
import { builtinRow } from "../src/builtins/catalogue.ts"
import { builtinRef } from "../src/builtins/ref.ts"
import { constructorRefusalReason, declResolver, selectForm } from "../src/builtins/forms.ts"
import type { FormCall, TypeResolver } from "../src/builtins/forms.ts"
import type { Diagnostic, TsirType, TsirTypeDecl } from "../src/schema.ts"

/** T-BLT-24 (C03.22, C03.23, C03.26): the constructor forms decide by data, never over a refusal diagnostic. */
const identity: TypeResolver = { resolve: (t) => t }
const num: TsirType = { k: "num" }
const str: TsirType = { k: "str" }
const lit = (value: string): TsirType => ({ k: "lit", value })
const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })
const set = (elem: TsirType): TsirType => ({ k: "set", elem })
const map = (key: TsirType, value: TsirType): TsirType => ({ k: "map", key, value })
const optional = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
const diagnostic: Diagnostic = { code: "TSL-E103", category: "error", message: "union", span: { file: "a.ts", start: 0, end: 0, line: 1, column: 1 } }

const MAP = builtinRow(builtinRef("lib:es/Map#constructor")!)
const SET = builtinRow(builtinRef("lib:es/Set#constructor")!)
const select = (row: typeof MAP, args: readonly TsirType[], result: TsirType): string => {
  const selected = selectForm(row, { receiver: null, args, result }, identity)
  return selected.k === "form" ? selected.form.id : `refused: ${selected.reason}`
}

describe("Set.new:array compares the array's element type with the constructed Set's (C03.23)", () => {
  it("accepts an array of the same element type", () => {
    expect(select(SET, [array(num)], set(num))).toBe("Set.new:array")
    expect(select(SET, [array(str)], set(str))).toBe("Set.new:array")
  })

  it("refuses number[] into Set<number | undefined>, naming the mismatch", () => {
    expect(select(SET, [array(num)], set(optional(num)))).toBe("refused: a mismatched element type: the array's element type differs from the constructed Set's")
  })

  it("a resolver that cannot tell an enum declaration from a record refuses a ref of another type, conservatively (T-BLT-36)", () => {
    expect(select(SET, [array({ k: "ref", decl: "t:a.ts#Lit" } as TsirType)], set(str))).toMatch(/^refused: a mismatched element type: the array's element type/)
  })

  it("the reason does not depend on the form order: Set.new:copy, tried last, names the same mismatch", () => {
    expect(select(SET, [array(num)], set(str))).toMatch(/the array's element type differs/)
  })
})

/** T-BLT-36 (C03.45): a string-literal union and a string enum are emitted `abbrev … := TsLean.JsString`, so an array of
 * one into a Set of another string-carried element type is the same Lean list, its values unchanged. The criterion is
 * the Lean carrier, never TypeScript assignability. */
describe("Set.new:array and Set.new:copy accept an element type with the same Lean carrier, JsString (C03.45)", () => {
  const ref = (decl: string): TsirType => ({ k: "ref", decl } as TsirType)
  const Lit = ref("t:a.ts#Lit")
  const Lit3 = ref("t:a.ts#Lit3")
  const Dir = ref("t:a.ts#Dir")
  const Rec = ref("t:a.ts#Rec")
  const Shape = ref("t:a.ts#Shape")
  const decls: readonly TsirTypeDecl[] = [
    { k: "enum", id: "t:a.ts#Lit", name: "Lit", members: ["a", "b"] },
    { k: "enum", id: "t:a.ts#Lit3", name: "Lit3", members: ["a", "b", "c"] },
    { k: "enum", id: "t:a.ts#Dir", name: "Dir", members: ["Up", "Down"] },
    { k: "record", id: "t:a.ts#Rec", name: "Rec", fields: [{ name: "a", type: str, optional: false }], exact: false },
    { k: "union", id: "t:a.ts#Shape", name: "Shape", tagField: "kind", variants: [{ tag: "a", record: "t:a.ts#Rec" }] },
    { k: "alias", id: "t:a.ts#LitAlias", name: "LitAlias", target: Lit },
    { k: "alias", id: "t:a.ts#Str", name: "Str", target: str },
    { k: "alias", id: "t:a.ts#OneA", name: "OneA", target: lit("a") },
    { k: "alias", id: "t:a.ts#Num", name: "Num", target: num },
  ] as readonly TsirTypeDecl[]
  const types = declResolver(new Map(decls.map((d) => [d.id, d] as const)))
  const pick = (args: readonly TsirType[], result: TsirType): string => {
    const selected = selectForm(SET, { receiver: null, args, result }, types)
    return selected.k === "form" ? selected.form.id : `refused: ${selected.reason}`
  }
  const accepted: readonly (readonly [string, TsirType, TsirType])[] = [
    ["new Set<string>(Lit[])", Lit, str],
    ["new Set<Lit>(readonly 'a'[])", lit("a"), Lit],
    ["new Set<Lit3>(Lit[])", Lit, Lit3],
    ["new Set<Lit>(Lit3[])", Lit3, Lit],
    ["new Set<string>('a'[])", lit("a"), str],
    ["new Set<'a' | 'b'>('b'[]) (a literal into another literal)", lit("b"), lit("a")],
    ["new Set<string>(Dir[]) (a string enum)", Dir, str],
    ["new Set<Str>(LitAlias[]) (aliases of these)", ref("t:a.ts#LitAlias"), ref("t:a.ts#Str")],
    ["new Set<Lit>(OneA[])", ref("t:a.ts#OneA"), Lit],
    ["new Set<number>(Num[]) (the exact compare, as before)", ref("t:a.ts#Num"), num],
  ]
  for (const [name, elem, result] of accepted) {
    it(`accepts ${name}`, () => {
      expect(pick([array(elem)], set(result))).toBe("Set.new:array")
      expect(pick([set(elem)], set(result))).toBe("Set.new:copy")
    })
  }
  const refused: readonly (readonly [string, TsirType, TsirType])[] = [
    ["new Set<number | undefined>(number[]) (Option JsNum, not JsNum)", num, optional(num)],
    ["new Set<string | undefined>(Lit[]) (Option JsString, not JsString)", Lit, optional(str)],
    ["new Set<number>('a'[])", lit("a"), num],
    ["new Set<string>(number[])", num, str],
    ["new Set<Lit>(1[]) (a number literal is JsNum)", { k: "lit", value: 1 }, Lit],
    ["new Set<string>(boolean[])", { k: "bool" }, str],
    ["new Set<string>(Rec[]) (a record declaration is not string-carried)", Rec, str],
    ["new Set<Lit>(Shape[]) (a union declaration is not string-carried)", Shape, Lit],
    ["new Set<string>(Unknown[]) (an id the table does not declare)", ref("t:a.ts#Unknown"), str],
    ["new Set<Lit>(Lit[][]) (a list of the carrier is not the carrier)", array(Lit), Lit],
  ]
  for (const [name, elem, result] of refused) {
    it(`refuses ${name} with the same reasons as before`, () => {
      expect(pick([array(elem)], set(result))).toBe("refused: a mismatched element type: the array's element type differs from the constructed Set's")
      expect(pick([set(elem)], set(result))).toBe("refused: a mismatched element type: the argument Set's element type differs from the constructed Set's")
    })
  }

  it("declResolver tells an enum declaration apart (through aliases) from a record, a union, a non-ref and an unknown id", () => {
    expect(types.enumerates?.(Lit)).toBe(true)
    expect(types.enumerates?.(ref("t:a.ts#LitAlias"))).toBe(true)
    for (const t of [Rec, Shape, str, ref("t:a.ts#Unknown"), ref("t:a.ts#Str")]) expect(types.enumerates?.(t)).toBe(false)
  })
})

describe("a refusal diagnostic is never a type to the forms (C03.22)", () => {
  it("is a compile-time error in a FormCall's result or argument", () => {
    // @ts-expect-error a Diagnostic is not a TsirType
    const asResult: FormCall = { receiver: null, args: [], result: diagnostic }
    // @ts-expect-error a Diagnostic is not a TsirType
    const asArg: FormCall = { receiver: null, args: [diagnostic], result: set(num) }
    expect(asResult.args).toEqual([])
    expect(asArg.args).toHaveLength(1)
  })

  it("is refused at runtime in the result slot: the zero-argument forms no longer accept it", () => {
    const smuggled = diagnostic as unknown as TsirType
    expect(selectForm(MAP, { receiver: null, args: [], result: smuggled }, identity).k).toBe("unmodelled")
    expect(selectForm(SET, { receiver: null, args: [], result: smuggled }, identity).k).toBe("unmodelled")
    expect(select(SET, [array(num)], smuggled)).toMatch(/^refused: a mismatched element type/)
  })

  it("is refused at runtime as an argument, named as an argument without a TSIR mapping", () => {
    const smuggled = diagnostic as unknown as TsirType
    expect(select(SET, [smuggled], set(num))).toMatch(/^refused: an iterator or other non-array iterable argument \(its type has no TSIR mapping\)/)
    expect(select(MAP, [smuggled], map(str, num))).toMatch(/^refused: an iterator or other non-array iterable argument \(its type has no TSIR mapping\)/)
  })
})

describe("constructorRefusalReason names the argument's kind for an unmapped constructed type (C03.26)", () => {
  it("an argument of the constructor's own shape is a mismatched element type", () => {
    expect(constructorRefusalReason("Map", [map(str, num)], identity)).toMatch(/^a mismatched element type/)
    expect(constructorRefusalReason("Set", [set(num)], identity)).toMatch(/^a mismatched element type/)
    expect(constructorRefusalReason("Set", [array(num)], identity)).toMatch(/^a mismatched element type/)
  })

  it("null, undefined and a Set where a Map is expected name their kind", () => {
    expect(constructorRefusalReason("Map", [{ k: "null" }], identity)).toMatch(/^an undefined or null argument/)
    expect(constructorRefusalReason("Map", [{ k: "undef" }], identity)).toMatch(/^an undefined or null argument/)
    expect(constructorRefusalReason("Set", [{ k: "null" }], identity)).toMatch(/^an undefined or null argument/)
    expect(constructorRefusalReason("Map", [set(num)], identity)).toMatch(/^a non-array iterable argument \(a Set\)/)
  })

  it("no argument names nothing: the caller refuses with the mapper's own refusal", () => {
    expect(constructorRefusalReason("Map", [], identity)).toBeUndefined()
  })
})
