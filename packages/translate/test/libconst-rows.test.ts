import { describe, expect, it } from "vitest"
import type { TsirExpr } from "@ts-lean/tsir"
import { LIB_CONSTS } from "../../front/src/lower/expr.ts"
import { LIB_CONST_VALUES } from "../src/expr.ts"
import { lean } from "./support/lean-probe.ts"
import { translateOne } from "./support/translate-one.ts"

const SPAN = { file: "probe.ts", start: 0, end: 0, line: 1, column: 1 }

/** T-P0-54: every library constant the front-end lowers (`LIB_CONSTS`) has a
 * translator row, so a `libConst` never emits an identifier bound to nothing
 * (`TsLean.es_Infinity_value` was one: the global `NaN`/`Infinity` had no row). */
describe("library constant rows (T-P0-54)", () => {
  const numeric = [...LIB_CONSTS].filter(([, model]) => model !== "lib:es/undefined#value")

  it("has a row for every numeric constant the front-end lowers, and no other", () => {
    expect(numeric.map(([, model]) => model).sort()).toEqual([...LIB_CONST_VALUES.keys()].sort())
  })

  it("gives each row the value JavaScript reads through its global", () => {
    for (const [qualified, model] of numeric) {
      const read = qualified.split(".").reduce<unknown>((value, key) => (value as Record<string, unknown>)[key], globalThis)
      expect(Object.is(LIB_CONST_VALUES.get(model), read), qualified).toBe(true)
    }
  })

  it("emits each row as a closed JsNum term that Lean accepts, equal to the literal's", async () => {
    const lines = ["import TsLean", "open TsLean"]
    for (const [qualified, model] of numeric) {
      const expr = { k: "libConst", model, type: { k: "num" }, span: SPAN } as unknown as TsirExpr
      const emitted = translateOne({ expr })
      // No binding: the probe's body is the one `return <term>`.
      expect(emitted.bodyLines.length, qualified).toBe(1)
      const term = emitted.bodyLines[0]!.replace(/^return /, "")
      const value = LIB_CONST_VALUES.get(model)!
      const expected = Number.isNaN(value) ? ".nan" : value === Infinity ? ".posInf" : value === -Infinity ? ".negInf" : Number.isInteger(value) ? `.int (${value})` : ".frac"
      lines.push(`#guard ((${term} : JsNum) == (${expected} : JsNum))`)
    }
    const result = await lean(`${lines.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  }, 480000)
})
