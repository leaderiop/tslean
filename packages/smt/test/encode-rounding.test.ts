import { describe, expect, it } from "vitest"
import { FORM_IDS } from "@ts-lean/tsir/builtins"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { encodeFunction } from "../src/encode.ts"

/** T-TRK-53 (C03.1, D-03): the encoder decides for every call form whether it is a rounding of `Math`. `tsc` rejects a
 * missing entry; this file pins the four that are, their terms, and that no other form is encoded as one. */

const SP = { file: "index.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const A = { k: "var", ref: "l:a", type: NUM, span: SP } as unknown as TsirExpr
const ZERO = { k: "lit", value: 0, type: NUM, span: SP } as unknown as TsirExpr

/** `function f(a: number): number { return <form>(...args) }`, encoded. */
function encoded(form: string, args: readonly TsirExpr[] = [A], receiver: TsirExpr | null = null) {
  const call = { k: "libCall", model: `lib:es/test#${form}`, form, receiver, args, type: NUM, span: SP }
  const tsir = {
    path: "index.ts",
    types: [],
    functions: [{
      id: "v:index.ts#f", name: "f", exported: true, typeParams: [], params: [{ id: "l:a", name: "a", type: NUM }], result: NUM, throws: null,
      effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null,
      body: [{ k: "return", value: call }], span: SP, specs: null,
    }],
    constants: [], externals: [], assumptions: [],
  } as unknown as TsirModule
  const { script, unsupported } = encodeFunction(tsir, "f", 1)
  // The body's own applications: a `define-fun` of the prelude names its operand `a`, never the parameter's symbol.
  const applied = [...script.matchAll(/\((numFloor|numCeil|numTrunc|numRound|numAbs) (\|[^|]+\||[^\s()]+)\)/g)].filter((m) => m[2] !== "a").map((m) => m[1])
  return { applied: [...new Set(applied)], unsupported }
}

/** What the encoder reports of a call it does not model, returned by the function. */
const unmodelled = (form: string): readonly string[] => [`library call lib:es/test#${form}`, "return of a value outside the encoded subset"]

const OF_ONE_NUMBER: Readonly<Record<string, string>> = { "Math.floor": "numFloor", "Math.ceil": "numCeil", "Math.trunc": "numTrunc", "Math.round": "numRound", "Math.abs": "numAbs" }

describe("the forms of one number of the encoder", () => {
  it.each(Object.entries(OF_ONE_NUMBER))("%s is encoded as %s", (form, fn) => {
    expect(encoded(form)).toEqual({ applied: [fn], unsupported: [] })
  })

  it.each(FORM_IDS.filter((form) => !(form in OF_ONE_NUMBER)))("%s is none of them: the call stays unsupported", (form) => {
    expect(encoded(form)).toEqual({ applied: [], unsupported: unmodelled(form) })
  })

  it("an id outside the catalogue is none of them either", () => {
    expect(encoded("Math.noSuchForm")).toEqual({ applied: [], unsupported: unmodelled("Math.noSuchForm") })
  })

  it("a form of one number with a receiver or a second argument is no such call", () => {
    const unsupported = unmodelled("Math.floor")
    expect(encoded("Math.floor", [A, ZERO])).toEqual({ applied: [], unsupported })
    expect(encoded("Math.floor", [A], ZERO)).toEqual({ applied: [], unsupported })
  })
})
