import { describe, expect, it } from "vitest"
import type { TsirType } from "@ts-lean/tsir"
import { JSON_STRINGIFY_ROW } from "../src/adapters/json.ts"
import type { FacadeCall } from "../src/facade.ts"
import { TranslatorRefusal } from "../src/refusal.ts"

/** In-process coverage of the JSON adapter's facade row (`src/adapters/json.ts`) for the Stryker run of the `convert`
 * area (T-P2-73). Each case states a rule of the row (T-P5-06, T-P5-10):
 * - a call with no argument (no type or no value) has no emission: a `TSL-E500` refusal that says so;
 * - the argument is serialized as a TOP-LEVEL value, so a value that may be `undefined` is refused (it is `null` only as an
 *   array or tuple element), with the form's own reason in the refusal;
 * - a record needs the declaration's Lean names: without them the row refuses rather than spell a projection. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const P = "t:a.ts#P"
const PT: TsirType = { k: "ref", decl: P }
const call = (argTypes: readonly TsirType[], args: readonly string[]): FacadeCall => ({ form: "JSON.stringify", receiver: null, args, bareArgs: args, receiverType: null, argTypes, resultType: STR })

const refusal = (emitted: unknown): { readonly code: string; readonly detail: string } => {
  expect(emitted).toBeInstanceOf(TranslatorRefusal)
  const { code, detail } = emitted as TranslatorRefusal
  return { code, detail }
}

describe("the JSON.stringify row refuses what it cannot spell (TSL-E500)", () => {
  it("a call without an argument: no type and no value", () => {
    expect(refusal(JSON_STRINGIFY_ROW.emit(call([], [])))).toEqual({ code: "TSL-E500", detail: "`JSON.stringify` with no argument has no emission" })
  })

  it("a value without its type, and a type without its value, are each a call with no argument", () => {
    expect(refusal(JSON_STRINGIFY_ROW.emit(call([], ["x"])))).toEqual({ code: "TSL-E500", detail: "`JSON.stringify` with no argument has no emission" })
    expect(refusal(JSON_STRINGIFY_ROW.emit(call([NUM], [])))).toEqual({ code: "TSL-E500", detail: "`JSON.stringify` with no argument has no emission" })
  })

  it("the argument is a top-level value: `undefined` is refused with the form's reason (as an element it would be null)", () => {
    expect(refusal(JSON_STRINGIFY_ROW.emit(call([{ k: "undef" }], ["x"])))).toEqual({
      code: "TSL-E500",
      detail: "`JSON.stringify` of an `undefined` value (`JSON.stringify(undefined)` is `undefined`, not a string) has no emission",
    })
    // The same type as an array element is admitted: the element flag is the row's own `false` only at the top.
    expect(JSON_STRINGIFY_ROW.emit(call([{ k: "array", elem: { k: "undef" }, readonly: false }], ["x"]))).toEqual({ fn: "TsLean.Json.stringify", monadic: true, args: ["(TsLean.Json.array TsLean.Json.nil)", "x"] })
  })

  it("a record argument without the declaration's Lean names is refused, with that reason", () => {
    const types = { resolve: (t: TsirType) => t, fields: (t: TsirType) => (t.k === "ref" && t.decl === P ? [{ name: "x", type: NUM, optional: false }] : undefined) }
    const literal = { k: "object", decl: P, fields: [{ name: "x", value: { k: "lit", value: 1, type: NUM } }], type: PT } as never
    const emitted = JSON_STRINGIFY_ROW.emit({ ...call([PT], ["p"]), argExprs: [literal], types } as FacadeCall)
    expect(refusal(emitted)).toEqual({ code: "TSL-E500", detail: "`JSON.stringify` of a record or a union has no emission without its Lean names" })
  })
})
