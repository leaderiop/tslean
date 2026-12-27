import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { collectExternalSignatures, externalSignature } from "../src/externals.ts"
import { translate } from "../src/translation.ts"
import { functionOf, moduleOf, translateOne } from "./support/translate-one.ts"

/** T-P2-09-F2: signature-keyed opaque externals shared by the emitter and
 * the External.lean generator. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const REC_A: TsirType = { k: "ref", decl: "t:a.ts#Account" }
const REC_B: TsirType = { k: "ref", decl: "t:b.ts#Other" }
const pred = (p: TsirType): TsirType => ({ k: "fn", params: [p], result: BOOL, throws: null })
const opt = (t: TsirType): TsirType => ({ k: "option", some: t, none: "undef" })

function lambda(p: TsirType): TsirExpr {
  return {
    k: "lambda",
    params: [{ id: "l:a", name: "a", type: p }],
    body: { k: "lit", value: true, type: BOOL, span: SPAN },
    captures: [],
    type: pred(p),
    span: SPAN,
  } as unknown as TsirExpr
}

/** The program the receiver/record types below are declared in. */
const record = (path: string, name: string) => ({ k: "record", id: `t:${path}#${name}`, name, exact: true, fields: [{ name: "n", type: NUM, optional: false }] }) as never
const RECORDS = [moduleOf("a.ts", { types: [record("a.ts", "Account")] }), moduleOf("b.ts", { types: [record("b.ts", "Other")] })]

const find = (p: TsirType): TsirExpr =>
  ({ k: "extCall", ext: "x:es/ReadonlyArray#prototype.find", args: [lambda(p)], type: opt(p), span: SPAN }) as unknown as TsirExpr

describe("externalSignature", () => {
  it("is deterministic and keyed by the signature text", () => {
    const a = externalSignature("x:es/ReadonlyArray#prototype.find", [pred(STR)], opt(STR))
    const b = externalSignature("x:es/ReadonlyArray#prototype.find", [pred(STR)], opt(STR))
    expect(a).toEqual(b)
    expect(a.name).toMatch(/^ext_es_ReadonlyArray_prototype_find_[0-9a-f]{8}$/)
    const other = externalSignature("x:es/ReadonlyArray#prototype.find", [pred(NUM)], opt(NUM))
    expect(other.name).not.toBe(a.name)
  })

  it("generalises module-local types so External.lean needs no module imports", () => {
    const a = externalSignature("x:es/ReadonlyArray#prototype.find", [pred(REC_A)], opt(REC_A))
    const b = externalSignature("x:es/ReadonlyArray#prototype.find", [pred(REC_B)], opt(REC_B))
    // Two different record types with the same shape share ONE declaration.
    expect(a.name).toBe(b.name)
    expect(a.decl).toBe(
      `opaque ${a.name} {ε : Type} {α0 : Type} (p0 : (α0 → TsLean.JsResult ε Bool)) : TsLean.JsResult ε (Option α0)`,
    )
  })

  it("emits the fn-typed lambda argument in the shape the externals expect", () => {
    const list: TsirType = { k: "array", elem: STR, readonly: true }
    const { bodyLines } = translateOne({ expr: { ...find(STR), receiver: { k: "var", ref: "l:xs", type: list, span: SPAN } } as unknown as TsirExpr }, { params: { xs: list } })
    const sig = externalSignature("x:es/ReadonlyArray#prototype.find", [pred(STR)], opt(STR), list)
    // The emitter calls exactly the name the generator declares, on the callback after its calls (T-P6-293).
    expect(bodyLines.join("\n")).toContain("let callback_3 ← TsLean.External.called xs (fun (a : TsLean.JsString) => do")
    expect(bodyLines.join("\n")).toContain(`TsLeanCorpus.External.${sig.name} xs callback_3`)
    expect(bodyLines[bodyLines.length - 1]).toMatch(/^return \w+_4$/)
  })

  it("types a zero-parameter function argument as a function of Unit, the shape of `fun () => do …` (T-P0-36 item 3)", () => {
    const thunk: TsirType = { k: "fn", params: [], result: NUM, throws: null }
    const nums: TsirType = { k: "array", elem: NUM, readonly: false }
    const sig = externalSignature("x:es/Array#prototype.map", [thunk], nums, nums)
    expect(sig.decl).toBe(`opaque ${sig.name} {ε : Type} (p0 : (List TsLean.JsNum)) (p1 : (Unit → TsLean.JsResult ε TsLean.JsNum)) : TsLean.JsResult ε (List TsLean.JsNum)`)
    // Nested: a callback that receives a zero-parameter function.
    const outer: TsirType = { k: "fn", params: [thunk], result: BOOL, throws: null }
    expect(externalSignature("x:pkg:lib#f", [outer], BOOL).decl).toContain("(p0 : ((Unit → TsLean.JsResult ε TsLean.JsNum) → TsLean.JsResult ε Bool))")
    // A function of one parameter keeps its parameter (no Unit added).
    expect(externalSignature("x:pkg:lib#f", [pred(NUM)], BOOL).decl).toContain("(p0 : (TsLean.JsNum → TsLean.JsResult ε Bool))")
  })
})

describe("member-call receivers (T-P0-23)", () => {
  const ARR_A: TsirType = { k: "array", elem: REC_A, readonly: true }
  const xs = { k: "var", ref: "l:xs", type: ARR_A, span: SPAN } as unknown as TsirExpr
  const findOn = { ...find(REC_A), receiver: xs } as unknown as TsirExpr

  it("puts the receiver type first in the signature and generalises it like any parameter", () => {
    const withReceiver = externalSignature("x:es/ReadonlyArray#prototype.find", [pred(REC_A)], opt(REC_A), ARR_A)
    const without = externalSignature("x:es/ReadonlyArray#prototype.find", [pred(REC_A)], opt(REC_A))
    expect(withReceiver.name).not.toBe(without.name)
    expect(withReceiver.decl).toBe(
      `opaque ${withReceiver.name} {ε : Type} {α0 : Type} (p0 : (List α0)) (p1 : (α0 → TsLean.JsResult ε Bool)) : TsLean.JsResult ε (Option α0)`,
    )
  })

  it("emits the receiver as the first argument and evaluates it before the arguments", () => {
    const { bodyLines } = translateOne({ expr: findOn }, { modules: RECORDS, params: { xs: ARR_A } })
    const sig = externalSignature("x:es/ReadonlyArray#prototype.find", [pred(REC_A)], opt(REC_A), ARR_A)
    expect(bodyLines.join("\n")).toContain("TsLean.External.called xs (fun (a : ")
    expect(bodyLines.join("\n")).toContain(`TsLeanCorpus.External.${sig.name} xs callback_3`)
  })

  it("declares the receiver-carrying signature in External.lean", () => {
    const module = moduleOf("input.ts", { functions: [functionOf("input.ts", "f", { params: { xs: ARR_A }, result: opt(REC_A), body: [{ k: "return", value: findOn } as never] })] })
    const [sig] = collectExternalSignatures([module])
    expect(sig?.decl).toContain("(p0 : (List α0)) (p1 : (α0 → TsLean.JsResult ε Bool))")
  })

  it("spreads a Set into an array literal as its element list, not as the set", () => {
    const set: TsirType = { k: "set", elem: STR }
    const s = { k: "var", ref: "l:s", type: set, span: SPAN } as unknown as TsirExpr
    const arr = { k: "array", items: [{ k: "spread", value: s }], type: { k: "array", elem: STR, readonly: false }, span: SPAN } as unknown as TsirExpr
    const { bodyLines } = translateOne({ expr: arr }, { params: { s: set } })
    expect(bodyLines.join("\n")).toBe("return " + "(_root_.List.filterMap (fun k => match k with | TsLean.JsKey.str x => some x | _ => none) (TsLean.JsSet.values s))")
  })
})

describe("External.lean", () => {
  const mod = (fns: readonly TsirModule["functions"][number][]): TsirModule => moduleOf("input.ts", { functions: fns })
  const fnWith = (name: string, call: TsirExpr) => functionOf("input.ts", name, { result: NUM, body: [{ k: "return", value: call } as never] })

  it("declares one opaque per distinct signature, sorted, including calls nested in lambdas", () => {
    const nested = { k: "extCall", ext: "x:es/Array#prototype.push", args: [], type: NUM, span: SPAN } as unknown as TsirExpr
    const outer = {
      ...find(REC_A),
      args: [{ ...lambda(REC_A), body: nested }],
    } as unknown as TsirExpr
    const program = [mod([fnWith("f", outer), fnWith("g", find(REC_B))]), ...RECORDS]
    const sigs = collectExternalSignatures(program)
    expect(sigs.map((s) => s.id).sort()).toEqual(["x:es/Array#prototype.push", "x:es/ReadonlyArray#prototype.find"])
    const names = sigs.map((s) => s.name)
    expect(names).toEqual([...names].sort())
    const file = translate(program).files["TsLeanCorpus/External.lean"]!
    expect(file).toContain("namespace TsLeanCorpus.External")
    expect(file).not.toMatch(/^axiom\b/m)
    for (const s of sigs) expect(file).toContain(s.decl)
  })

  it("two calls whose constants have one name are an error, never one constant (T-P6-382)", () => {
    const call = (ext: string, type: TsirType): TsirExpr => ({ k: "extCall", ext, args: [{ k: "var", ref: "l:x", type, span: SPAN }], type: NUM, span: SPAN }) as unknown as TsirExpr
    const collected = (...calls: readonly TsirExpr[]) => collectExternalSignatures([mod(calls.map((c, i) => fnWith(`f${i}`, c)))])
    /** Twenty members, a number for each bit of `bits`: found by a search over all of them. */
    const row = (bits: number): TsirType => ({ k: "tuple", elems: Array.from({ length: 20 }, (_, i) => ((bits >> i) & 1 ? NUM : STR)), readonly: true })
    const [one, other] = [row(3819), row(74895)]
    expect([one, other].map((type) => externalSignature("x:pkg:lib#f", [type], NUM).name)).toEqual(["ext_pkg_lib_f_85736d5d", "ext_pkg_lib_f_85736d5d"])
    expect(() => collected(call("x:pkg:lib#f", one), call("x:pkg:lib#f", other))).toThrow("external name ext_pkg_lib_f_85736d5d denotes two different calls")
    expect(() => collected(call("x:pkg:a-b#f", STR), call("x:pkg:a_b#f", STR))).toThrow("denotes two different calls: x:pkg:a-b#f, x:pkg:a_b#f")
    expect(collected(call("x:pkg:lib#f", one), call("x:pkg:lib#f", one))).toHaveLength(1)
  })
})
