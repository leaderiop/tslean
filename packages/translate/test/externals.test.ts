import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { emitExpr } from "../src/expr.ts"
import { collectExternalSignatures, externalSignature, renderExternalsFile } from "../src/externals.ts"
import { print } from "../src/print.ts"
import { scopeNames } from "../src/lean-names.ts"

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
    const { bindings, doc } = emitExpr(find(STR), { fresh: (b) => `${b}_1` })
    const sig = externalSignature("x:es/ReadonlyArray#prototype.find", [pred(STR)], opt(STR))
    // The emitter calls exactly the name the generator declares.
    expect(bindings.join("\n")).toContain(`TsLeanCorpus.External.${sig.name} (fun (a : TsLean.JsString) => do`)
    expect(print(doc)).toMatch(/^\w+_1$/)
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
    const { bindings } = emitExpr(findOn, { fresh: (b) => `${b}_1` })
    const sig = externalSignature("x:es/ReadonlyArray#prototype.find", [pred(REC_A)], opt(REC_A), ARR_A)
    expect(bindings.join("\n")).toContain(`TsLeanCorpus.External.${sig.name} xs (fun (a : `)
  })

  it("declares the receiver-carrying signature in External.lean", () => {
    const module = {
      path: "input.ts", types: [], constants: [], externals: [], assumptions: [], diagnostics: [],
      functions: [{ id: "v:input.ts#f", name: "f", params: [], result: NUM, body: [{ k: "return", value: findOn }] }],
    } as unknown as TsirModule
    const [sig] = collectExternalSignatures([module])
    expect(sig?.decl).toContain("(p0 : (List α0)) (p1 : (α0 → TsLean.JsResult ε Bool))")
  })

  it("spreads a Set into an array literal as its element list, not as the set", () => {
    const set: TsirType = { k: "set", elem: STR }
    const s = { k: "var", ref: "l:s", type: set, span: SPAN } as unknown as TsirExpr
    const arr = { k: "array", items: [{ k: "spread", value: s }], type: { k: "array", elem: STR, readonly: false }, span: SPAN } as unknown as TsirExpr
    const { doc } = emitExpr(arr, { fresh: (b) => `${b}_1` })
    expect(print(doc)).toBe("(_root_.List.filterMap (fun k => match k with | TsLean.JsKey.str x => some x | _ => none) (TsLean.JsSet.values s))")
  })
})

describe("External.lean", () => {
  const mod = (fns: readonly unknown[]): TsirModule =>
    ({ path: "input.ts", types: [], functions: fns, constants: [], externals: [], assumptions: [], diagnostics: [] }) as unknown as TsirModule
  const fnWith = (call: TsirExpr): unknown => ({ id: "v:input.ts#f", name: "f", params: [], result: NUM, body: [{ k: "return", value: call }] })

  it("declares one opaque per distinct signature, sorted, including calls nested in lambdas", () => {
    const nested = { k: "extCall", ext: "x:es/Array#prototype.push", args: [], type: NUM, span: SPAN } as unknown as TsirExpr
    const outer = {
      ...find(REC_A),
      args: [{ ...lambda(REC_A), body: nested }],
    } as unknown as TsirExpr
    const sigs = collectExternalSignatures([mod([fnWith(outer), fnWith(find(REC_B))])])
    expect(sigs.map((s) => s.id).sort()).toEqual(["x:es/Array#prototype.push", "x:es/ReadonlyArray#prototype.find"])
    const names = sigs.map((s) => s.name)
    expect(names).toEqual([...names].sort())
    const file = renderExternalsFile(sigs, scopeNames({}))
    expect(file).toContain("namespace TsLeanCorpus.External")
    expect(file).not.toMatch(/^axiom\b/m)
    for (const s of sigs) expect(file).toContain(s.decl)
  })
})
