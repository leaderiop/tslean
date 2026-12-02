import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { writesLocal } from "../src/expr.ts"
import { translateOne } from "./support/translate-one.ts"

/** In-process coverage of the expression emitter (`src/expr.ts`) for the Stryker run of area `expr` (T-P2-72). Each case
 * states an emitter rule, not a mutant's text:
 * - a `null` literal is the `undefined`/`null` value of its type: `TsLean.JsNum.nan` at `number` (EL-COMP-006: a
 *   number-typed `null` is the NaN row), the unit value `()` at every other type;
 * - `writesLocal` recognises a local assignment line `<name> := …`, whatever the name's length. */
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const nullAt = (type: TsirType): TsirExpr => ({ k: "lit", value: null, type, span: SPAN }) as unknown as TsirExpr
const body = (e: TsirExpr): string => translateOne({ expr: e }).bodyLines.join("\n")

describe("a null literal is the empty value of its type", () => {
  it("is NaN at number", () => {
    const t = body(nullAt({ k: "num" }))
    expect(t).toContain("TsLean.JsNum.nan")
    expect(t).not.toContain("()")
  })

  it.each([["null", { k: "null" }], ["undefined", { k: "undef" }], ["void", { k: "void" }]] as const)("is the unit value at %s", (_name, type) => {
    const t = body(nullAt(type as unknown as TsirType))
    expect(t).toMatch(/\(\)/)
    expect(t).not.toContain("JsNum.nan")
  })
})

describe("writesLocal", () => {
  it("finds an assignment to a local of any name length", () => {
    expect(writesLocal(["  x := 1"])).toBe(true)
    expect(writesLocal(["  total := 1"])).toBe(true)
    expect(writesLocal(["let y ← f", "    acc := acc + 1"])).toBe(true)
  })

  it("does not take a binding, a pattern or a guard for an assignment", () => {
    expect(writesLocal(["  let x := 1"])).toBe(false)
    expect(writesLocal(["  | x := 1"])).toBe(false)
    expect(writesLocal(["  (x) := 1"])).toBe(false)
    expect(writesLocal(["  pure x"])).toBe(false)
  })
})
