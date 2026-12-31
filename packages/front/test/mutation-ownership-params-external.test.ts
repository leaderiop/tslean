// T-P2-133: R-External (spec 007 §9, TSL-E309; ownership/external.ts) on hand-built TSIR, for the shapes a source
// fixture does not reach: a `reduce` without a seed (its accumulator starts as an element), a callback value that is no
// variable or names a program function that writes its parameters, an `extCall` whose external record is missing, and
// operands whose type is absent (a type the table cannot resolve is writable).
import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirProgram, TsirStmt, TsirType } from "@ts-lean/tsir"
import { externalHandOffViolations } from "../src/ownership/external.ts"
import { syntheticProgram } from "../../tsir/test/support/positions.ts"

const span = (start: number) => ({ file: "input.ts", start, end: start + 1, line: 1, column: start })
const num: TsirType = { k: "num" }
const rec: TsirType = { k: "ref", decl: "t:input.ts#Rec" as never }
const recs: TsirType = { k: "array", elem: rec, readonly: false }
const nums: TsirType = { k: "array", elem: num, readonly: false }
const fnType: TsirType = { k: "fn", params: [rec], result: num, throws: null }

const v = (ref: string, type: TsirType | undefined, start = 10): TsirExpr =>
  (type === undefined ? { k: "var", ref, span: span(start) } : { k: "var", ref, type, span: span(start) }) as unknown as TsirExpr
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value })
const ext = (id: string, receiver: TsirExpr | undefined, args: readonly TsirExpr[]): TsirExpr =>
  ({ k: "extCall", ext: id, ...(receiver === undefined ? {} : { receiver }), args, type: num, span: span(30) }) as unknown as TsirExpr

/** `probe(xs, f)`, private and never called, so nothing is known of `f` (D-30), returning `body`, beside `touch` (writes its parameter) and the record `Rec`. */
function program(xsType: TsirType, body: TsirExpr, extraParams: readonly { name: string; type: TsirType }[] = []): TsirProgram {
  const p = syntheticProgram([
    { name: "touch", exported: false, params: [{ name: "p", type: rec }], mutated: ["p"], body: [ret({ k: "lit", value: 0, type: num, span: span(1) } as TsirExpr)] },
    { name: "probe", exported: false, params: [{ name: "xs", type: xsType }, { name: "f", type: fnType }, ...extraParams], body: [ret(body)] },
  ])
  ;(p.modules[0] as { types: unknown }).types = [{ k: "record", id: "t:input.ts#Rec", name: "Rec", fields: [{ name: "n", type: num, optional: false, readonly: false }], exact: true }]
  return p
}

const messages = (p: TsirProgram) => externalHandOffViolations(p).map((x) => x.message)
const TAIL = "the function's body is not in the program, so a write by it would not reach the model (spec 007 R-External)"

describe("R-External: a built-in's callback (case 3)", () => {
  it("a `reduce` without a seed hands its callback the elements as the accumulator", () => {
    const reduce = (xsType: TsirType) => messages(program(xsType, ext("x:es/Array#prototype.reduce", v("l:probe_xs", xsType), [v("l:probe_f", fnType)])))
    expect(reduce(recs)).toEqual([`probe passes the parameter \`probe_f\` to \`Array#reduce\`, which calls it with the elements of the parameter \`probe_xs\`; ${TAIL}`])
    // Over numbers the accumulator and the elements hold nothing writable; the receiver itself still is.
    expect(reduce(nums)).toEqual([`probe passes the parameter \`probe_f\` to \`Array#reduce\`, which calls it with the parameter \`probe_xs\`; ${TAIL}`])
  })

  it("names a callback that is no variable, a local of unknown value, and a program function writing its parameter", () => {
    const forEach = (callback: TsirExpr) => messages(program(recs, ext("x:es/Array#prototype.forEach", v("l:probe_xs", recs), [callback])))
    const made: TsirExpr = { k: "call", callee: "l:probe_make", args: [], type: fnType, span: span(20) } as unknown as TsirExpr
    expect(forEach(made)).toEqual([`probe passes a function value to \`Array#forEach\`, which calls it with the elements of the parameter \`probe_xs\`; ${TAIL}`])
    expect(forEach(v("l:g", fnType))).toEqual([
      `probe passes the function value \`g\` to \`Array#forEach\`, which calls it with the elements of the parameter \`probe_xs\`; ${TAIL}`,
    ])
    expect(forEach(v("v:input.ts#touch", fnType))).toEqual([
      `probe passes the function value \`touch\` to \`Array#forEach\`, which calls it with the elements of the parameter \`probe_xs\`; ${TAIL}`,
    ])
  })

  it("describes a fresh collection as a fresh value", () => {
    const fresh: TsirExpr = { k: "array", items: [{ k: "item", value: v("l:probe_r", rec) }], type: recs, span: span(15) } as unknown as TsirExpr
    expect(messages(program(recs, ext("x:es/Array#prototype.forEach", fresh, [v("l:probe_f", fnType)]), [{ name: "r", type: rec }]))).toEqual([
      `probe passes the parameter \`probe_f\` to \`Array#forEach\`, which calls it with the elements of a fresh value; ${TAIL}`,
    ])
  })

  it("judges the contents of an untyped collection writable", () => {
    expect(messages(program(recs, ext("x:es/Array#prototype.forEach", v("l:probe_xs", undefined), [v("l:probe_f", fnType)])))).toEqual([
      `probe passes the parameter \`probe_f\` to \`Array#forEach\`, which calls it with the elements of the parameter \`probe_xs\`; ${TAIL}`,
    ])
  })
})

describe("R-External: an external (case 1)", () => {
  it("names an external without a record by its id, and judges an untyped operand writable", () => {
    expect(messages(program(recs, ext("x:tsl-probe/tsl-probe#sink", undefined, [v("l:probe_xs", undefined)])))).toEqual([
      "probe hands the parameter `probe_xs` to the external `tsl-probe/tsl-probe#sink`, and nothing says that it leaves the value unchanged: a write by the external would not reach the model (spec 007 R-External)",
    ])
  })
})
