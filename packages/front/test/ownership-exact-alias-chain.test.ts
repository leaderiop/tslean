import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirProgram, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { argumentNarrowingRefusals, noteArgumentNarrowings } from "../src/ownership/exact.ts"

/* T-TRK-48 (C11.5): whether a callee's result type can hold the narrowed record (T-P6-70) is read through the
 * declaration lens. An alias costs no depth, whatever the length of the chain, and an alias cycle, which the lens leaves
 * unresolved, is judged to hold a record. The front registers no TSIR alias today (SRC-exit R1), so the programs are
 * built by hand: `f` calls `callee(o)`, whose one parameter it does not use, and the narrowing at that argument is noted
 * as the lowering notes it. */

const span = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:input.ts#${name}` })
const alias = (name: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: `t:input.ts#${name}`, name, target }) as TsirTypeDecl
const COLOR = { k: "enum", id: "t:input.ts#Color", name: "Color", base: "str", members: [{ name: "red", value: "red" }] } as unknown as TsirTypeDecl
const REC = { k: "record", id: "t:input.ts#Rec", name: "Rec", fields: [], origin: "interface" } as unknown as TsirTypeDecl

/** `A<n>` … `A1`, each the alias of the one before, `A1` of `target`. */
const chain = (length: number, target: TsirType): readonly TsirTypeDecl[] =>
  Array.from({ length }, (_, i) => alias(`A${i + 1}`, i === 0 ? target : ref(`A${i}`)))

/** The refusal messages for a narrowed argument of a callee whose result type is `result`. */
function refusals(result: TsirType, types: readonly TsirTypeDecl[]): readonly string[] {
  const effects = { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }
  const call = { k: "call", callee: "v:input.ts#callee", args: [{ k: "var", ref: "l:o", type: ref("Rec"), span }], type: result, span: { ...span } } as unknown as Extract<TsirExpr, { readonly k: "call" }>
  const fn = (name: string, param: string, body: unknown) => ({ id: `v:input.ts#${name}`, name, exported: true, typeParams: [], params: [{ id: `l:${param}`, name: param, type: ref("Rec") }], result, throws: null, effects, ownership: null, body, span, specs: null })
  const program = {
    modules: [{ path: "input.ts", types, constants: [], functions: [fn("f", "o", [{ k: "return", value: call, span }]), fn("callee", "p", [])] }],
  } as unknown as TsirProgram
  noteArgumentNarrowings(call, [{ index: 0, message: "narrowed", span }])
  return argumentNarrowingRefusals(program).map((r) => r.message)
}

const HOLDS = expect.stringContaining("its result type holds a record")

describe("a callee's result type is read through the declaration lens (T-TRK-48)", () => {
  it("an alias chain longer than 16 links to an enum holds no record: the narrowing is admitted", () => {
    expect(refusals(ref("A1"), [COLOR, ...chain(1, ref("Color"))])).toEqual([])
    expect(refusals(ref("A40"), [COLOR, ...chain(40, ref("Color"))])).toEqual([])
    expect(refusals({ k: "array", elem: ref("A40"), readonly: true }, [COLOR, ...chain(40, ref("Color"))])).toEqual([])
  })

  it("the same chain to a structural type is judged by its target", () => {
    expect(refusals(ref("A40"), chain(40, { k: "array", elem: NUM, readonly: true }))).toEqual([])
    expect(refusals(ref("A40"), [REC, ...chain(40, { k: "array", elem: ref("Rec"), readonly: true })])).toEqual([HOLDS])
  })

  it("the same chain to a record, or to an id no declaration has, holds a record", () => {
    expect(refusals(ref("A40"), [REC, ...chain(40, ref("Rec"))])).toEqual([HOLDS])
    expect(refusals(ref("A40"), chain(40, ref("Missing")))).toEqual([HOLDS])
  })

  it("an alias cycle is judged to hold a record, whether or not the type enters it below an array", () => {
    const cycle = [alias("P", ref("Q")), alias("Q", ref("P"))]
    expect(refusals(ref("P"), cycle)).toEqual([HOLDS])
    expect(refusals({ k: "array", elem: ref("P"), readonly: true }, cycle)).toEqual([HOLDS])
    expect(refusals(ref("L"), [alias("L", { k: "array", elem: ref("L"), readonly: true })])).toEqual([HOLDS])
  })
})
