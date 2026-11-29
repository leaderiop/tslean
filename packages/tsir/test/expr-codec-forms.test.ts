import { Schema } from "effect"
import { describe, expect, it } from "vitest"

import { STRICT_PARSE_OPTIONS, TsirExpr } from "../src/index.ts"

/* T-BLT-26 (C03.27, D-03, T-BLT-06): the exported standalone `TsirExpr` codec holds a `libCall` to the same form
 * rules as `decodeTsirProgram` and `decodeTsirModule` (EL-COMP-005 §6/§8.2). A standalone expression carries no
 * envelope, so it is read under the current spelling: `form` is required, an ES model's form belongs to its row with
 * the argument count inside the form's bounds, every other model's form is `null`. Each refusal names the call's model. */

const decode = Schema.decodeUnknownSync(TsirExpr, STRICT_PARSE_OPTIONS)
const span = (start: number) => ({ file: "src/a.ts", start, end: start + 1, line: 1, column: start + 1 })
const num = (start: number) => ({ k: "lit", value: start, type: { k: "num" }, span: span(start) })
const floorCall = (fields: Record<string, unknown>, args: readonly unknown[] = [num(10)]) => ({
  k: "libCall", model: "lib:es/Math#floor", receiver: null, args, type: { k: "num" }, span: span(0), ...fields,
})

describe("the standalone TsirExpr codec validates libCall forms", () => {
  it("decodes a libCall with a form of its row and an argument count inside the bounds", () => {
    const decoded = decode(floorCall({ form: "Math.floor" }))
    expect(decoded).toMatchObject({ k: "libCall", model: "lib:es/Math#floor", form: "Math.floor" })
  })

  it("decodes a non-ES libCall whose form is null", () => {
    expect(decode({ ...floorCall({ form: null }), model: "pkg:effect/Effect#succeed" })).toMatchObject({ form: null })
  })

  it("rejects a libCall with no form, naming its model", () => {
    expect(() => decode(floorCall({}))).toThrow(/lib:es\/Math#floor.*requires `form`/s)
  })

  it("rejects a libCall whose form belongs to another row, naming its model", () => {
    expect(() => decode(floorCall({ form: "Set.new" }))).toThrow(/lib:es\/Math#floor.*does not belong to the row/s)
  })

  it("rejects a libCall whose argument count is outside its form's bounds, naming its model", () => {
    expect(() => decode(floorCall({ form: "Math.floor" }, [num(10), num(12)]))).toThrow(/lib:es\/Math#floor.*takes 1 argument\(s\), got 2/s)
  })

  it("checks a libCall nested under another expression", () => {
    const nested = { k: "not", arg: floorCall({}), type: { k: "bool" }, span: span(20) }
    expect(() => decode(nested)).toThrow(/lib:es\/Math#floor.*requires `form`/s)
  })
})
