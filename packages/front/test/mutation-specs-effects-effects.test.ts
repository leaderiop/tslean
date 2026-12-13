// T-P2-132 (front mutation area specs-effects): `functionValueThrows` (effects.ts, T-P0-50), every branch of
// where a function VALUE is named. In process; the expressions are built by hand (only `k`, `callee`, `ref` and
// `type` are read).

import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { functionValueThrows, type ValueDecls } from "../src/effects.ts"

const FN: TsirType = { k: "fn", params: [], result: { k: "num" }, throws: null } as unknown as TsirType
const NUM: TsirType = { k: "num" }
const ARR: TsirType = { k: "array", elem: NUM, readonly: false } as unknown as TsirType

const decls: ValueDecls = { functions: new Set(["v:check"]), constants: new Set(["v:pick", "v:limit"]) }
const call = (callee: string): TsirExpr => ({ k: "call", callee, args: [], type: NUM } as unknown as TsirExpr)
const read = (ref: string, type: TsirType): TsirExpr => ({ k: "var", ref, type } as unknown as TsirExpr)

describe("functionValueThrows", () => {
  it("a call: a local or a program function adds nothing, a constant is an edge to it, anything else throws an unknown value", () => {
    expect(functionValueThrows(call("l:f"), decls)).toEqual([])
    expect(functionValueThrows(call("v:check"), decls)).toEqual([])
    expect(functionValueThrows(call("v:pick"), decls)).toEqual([{ k: "decl", decl: "v:pick" }])
    expect(functionValueThrows(call("v:elsewhere"), decls)).toEqual([{ k: "unknown" }])
    // A callee that only starts like a local is still a local.
    expect(functionValueThrows(call("l:"), decls)).toEqual([])
  })

  it("a read of a program function: an edge when it is read as a function value, nothing otherwise", () => {
    expect(functionValueThrows(read("v:check", FN), decls)).toEqual([{ k: "decl", decl: "v:check" }])
    expect(functionValueThrows(read("v:check", NUM), decls)).toEqual([])
  })

  it("a read of a constant: an edge unless its type is primitive", () => {
    expect(functionValueThrows(read("v:pick", FN), decls)).toEqual([{ k: "decl", decl: "v:pick" }])
    expect(functionValueThrows(read("v:pick", ARR), decls)).toEqual([{ k: "decl", decl: "v:pick" }])
    expect(functionValueThrows(read("v:limit", NUM), decls)).toEqual([])
  })

  it("a `v:` read that names no declaration throws an unknown value only when function-typed; other reads add nothing", () => {
    expect(functionValueThrows(read("v:elsewhere", FN), decls)).toEqual([{ k: "unknown" }])
    expect(functionValueThrows(read("v:elsewhere", ARR), decls)).toEqual([])
    expect(functionValueThrows(read("l:x", FN), decls)).toEqual([])
    expect(functionValueThrows(read("check", FN), decls)).toEqual([])
    expect(functionValueThrows({ k: "lit", value: 1, type: NUM } as unknown as TsirExpr, decls)).toEqual([])
  })
})
