import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { builtinConstants } from "@ts-lean/tsir/builtins"
import { lean } from "./support/lean-probe.ts"
import { translateOne } from "./support/translate-one.ts"

const SPAN = { file: "probe.ts", start: 0, end: 0, line: 1, column: 1 }

/** T-P0-54, T-BLT-07: every library constant of the catalogue (`builtinConstants()`) is emitted from its row's value,
 * so a `libConst` never emits an identifier bound to nothing (`TsLean.es_Infinity_value` was one: the global
 * `NaN`/`Infinity` had no row). */
describe("library constant rows (T-P0-54)", () => {
  const constants = builtinConstants()
  const numeric = constants.flatMap((c) => (c.value === "undefined" ? [] : [{ ...c, value: c.value }]))

  it("every constant but `undefined` carries a numeric value, and `undefined` is the only other", () => {
    expect(constants.length).toBeGreaterThan(0)
    expect(constants.filter((c) => c.value === "undefined").map((c) => c.id)).toEqual(["lib:es/undefined#value"])
    for (const c of numeric) expect(typeof c.value, c.id).toBe("number")
  })

  it("gives each constant the value JavaScript reads through its spelling", () => {
    for (const c of numeric) {
      for (const spelling of c.spellings) {
        const read = spelling.split(".").reduce<unknown>((value, key) => (value as Record<string, unknown>)[key], globalThis)
        expect(Object.is(c.value, read), spelling).toBe(true)
      }
    }
  })

  it("emits `undefined` as `none` at an option type and `()` elsewhere; an unknown constant is refused", () => {
    const at = (type: TsirType, model = "lib:es/undefined#value") => translateOne({ expr: { k: "libConst", model, type, span: SPAN } as unknown as TsirExpr })
    expect(at({ k: "option", some: { k: "num" }, none: "undefined" } as unknown as TsirType).bodyLines).toEqual(["return none"])
    expect(at({ k: "undef" } as unknown as TsirType).bodyLines).toEqual(["return ()"])
    const unknown = at({ k: "num" }, "lib:es/Math#NOPE")
    expect(unknown.outcome.status).toBe("refused")
    expect(unknown.declarationText).toContain("has no facade row")
  })

  it("emits each row as a closed JsNum term that Lean accepts, equal to the literal's", async () => {
    const lines = ["import TsLean", "open TsLean"]
    for (const { id: model, value, spellings } of numeric) {
      const expr = { k: "libConst", model, type: { k: "num" }, span: SPAN } as unknown as TsirExpr
      const emitted = translateOne({ expr })
      // No binding: the probe's body is the one `return <term>`.
      expect(emitted.bodyLines.length, spellings[0]).toBe(1)
      const term = emitted.bodyLines[0]!.replace(/^return /, "")
      const expected = Number.isNaN(value) ? ".nan" : value === Infinity ? ".posInf" : value === -Infinity ? ".negInf" : Number.isInteger(value) ? `.int (${value})` : ".frac"
      lines.push(`#guard ((${term} : JsNum) == (${expected} : JsNum))`)
    }
    const result = await lean(`${lines.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  }, 480000)
})
