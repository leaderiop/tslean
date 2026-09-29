import { describe, expect, it } from "vitest"
import type { TsirExpr } from "@ts-lean/tsir"
import { emitExpr } from "../src/expr.ts"

const SPAN = { file: "p.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM = { k: "num" } as const
const OPT = { k: "option", some: NUM, none: "undef" } as const

/** T-P0-54: the argument coercion of a call reads the callee's signature from
 * the module's functions, BY NAME. A local callee (a lambda bound in the body,
 * `l:f`) must not borrow the signature of a module function spelled `f`. */
describe("a local callee does not take a module function's signature (T-P0-54)", () => {
  const ctx = () => {
    let n = 0
    return { fresh: (b: string) => `${b}_${++n}`, modulePath: "p.ts", fnSigs: new Map([["f", { params: [OPT], result: NUM }]]) }
  }
  const call = (callee: string): TsirExpr => ({ k: "call", callee, args: [{ k: "lit", value: 1, type: NUM, span: SPAN }], type: NUM, span: SPAN }) as unknown as TsirExpr

  it("coerces into the module function's parameter type for the module function", () => {
    expect(emitExpr(call("v:p.ts#f"), ctx() as never).bindings.join("\n")).toContain("some")
  })

  it("passes the argument as it is to the local lambda of the same name", () => {
    const { bindings } = emitExpr(call("l:f"), ctx() as never)
    expect(bindings).toEqual(["let f_1 ← f (TsLean.JsNum.int 1)"])
  })
})
