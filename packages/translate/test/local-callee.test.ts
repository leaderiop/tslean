import { describe, expect, it } from "vitest"
import type { TsirExpr } from "@ts-lean/tsir"
import { functionOf, translateOne } from "./support/translate-one.ts"

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM = { k: "num" } as const
const OPT = { k: "option", some: NUM, none: "undef" } as const

/** T-P0-54: the argument coercion of a call reads the callee's signature from
 * the module's functions, BY ID. A local callee (a lambda bound in the body,
 * `l:f`) must not borrow the signature of a module function spelled `f`. */
describe("a local callee does not take a module function's signature (T-P0-54)", () => {
  const f = functionOf("input.ts", "f", { params: { o: OPT }, result: NUM, body: [{ k: "return", value: { k: "lit", value: 0, type: NUM, span: SPAN } } as never] })
  const call = (callee: string): TsirExpr => ({ k: "call", callee, args: [{ k: "lit", value: 1, type: NUM, span: SPAN }], type: NUM, span: SPAN }) as unknown as TsirExpr

  it("coerces into the module function's parameter type for the module function", () => {
    expect(translateOne({ expr: call("v:input.ts#f") }, { functions: [f] }).bodyLines.join("\n")).toContain("some")
  })

  it("passes the argument as it is to the local lambda of the same name", () => {
    // `l:f` is a parameter holding a function value of a number (a flow site reads its calling type).
    const { bodyLines } = translateOne({ expr: call("l:f") }, { functions: [f], params: { f: { k: "fn", params: [NUM], result: NUM, throws: null } } })
    expect(bodyLines.slice(0, 1)).toEqual(["let f_1 ← f (TsLean.JsNum.int 1)"])
  })
})
