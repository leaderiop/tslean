// T-PS-17: a fraction is its exact binary64 value, `(jsFrac k f)` with k its
// floor and f in (0, 1). The encoder writes literals exactly; replay reads
// the model's value back and decodes the nearest binary64 number.

import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { encodeFunction, exactReal, fractionTerm } from "../src/encode.ts"
import { fractionValue, parseModel, parseReal, rationalToNumber, reifyInputs } from "../src/reify.ts"
import { runCheck } from "../src/check.ts"
import { SOLVER_TEST_TIMEOUT_MS, SOLVER_TIMEOUT_MS } from "./support/solver-bound.ts"

const SP = { file: "index.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }

function moduleReturning(value: TsirExpr, params: readonly string[] = ["x"]): TsirModule {
  return {
    path: "index.ts",
    types: [],
    functions: [
      {
        id: "v:index.ts#f",
        name: "f",
        exported: true,
        typeParams: [],
        params: params.map((p) => ({ id: `l:${p}`, name: p, type: NUM })),
        result: NUM,
        throws: null,
        effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
        ownership: null,
        body: [{ k: "return", value } as TsirStmt],
        span: SP,
        specs: null,
      },
    ],
    constants: [],
    externals: [],
    assumptions: [],
  } as unknown as TsirModule
}

const lit = (value: number): TsirExpr => ({ k: "lit", value, type: NUM, span: SP }) as unknown as TsirExpr

/** A deterministic spread of fractional doubles: literals the encoder
 * writes, tiny, huge, negative and subnormal ones (seeded LCG, 0x7517). */
function sampleFractions(): readonly number[] {
  const fixed = [0.1, -0.1, 0.5, -0.5, 1.5, 0.49999999999999994, 1e-300, -1e-300, 5e-324, 2 ** 52 - 0.5, -(2 ** 52) + 0.5, 1 / 3, 2 / 3, 123456.789, -98765.4321, Math.PI, -Math.E]
  const out = [...fixed]
  let seed = 0x7517
  const next = (): number => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31
    return seed / 2 ** 31
  }
  const view = new DataView(new ArrayBuffer(8))
  while (out.length < 400) {
    // Random bits, kept only when finite and not integral.
    view.setUint32(0, Math.floor(next() * 2 ** 32))
    view.setUint32(4, Math.floor(next() * 2 ** 32))
    const value = view.getFloat64(0)
    if (Number.isFinite(value) && !Number.isInteger(value)) out.push(value)
  }
  return out
}

describe("exact fraction literals", () => {
  it("writes a double as m / 2^k, never the decimal it was spelled with", () => {
    expect(exactReal(0.5)).toBe("(/ 1.0 2.0)")
    expect(exactReal(-0.25)).toBe("(- (/ 1.0 4.0))")
    expect(exactReal(0.1)).toBe("(/ 3602879701896397.0 36028797018963968.0)")
    expect(exactReal(3)).toBe("3.0")
    expect(() => exactReal(Number.NaN)).toThrow()
  })

  it("encodes a fraction literal as its floor and part: -0.5 is (jsFrac (- 1) 1/2)", () => {
    const { script } = encodeFunction(moduleReturning(lit(-0.5)), "f", 1)
    expect(script).toContain("(= result (jsFrac (- 1) (/ 1.0 2.0)))")
  })

  it("computes the part over the rationals: -0.1 is -1 + 32425917317067571 / 2^55 (binary64 -0.1 + 1 rounds to 0.9)", () => {
    expect(fractionTerm(-0.1)).toBe("(jsFrac (- 1) (/ 32425917317067571.0 36028797018963968.0))")
    expect(fractionTerm(-1e-300).startsWith("(jsFrac (- 1) (/ ")).toBe(true)
    expect(() => fractionTerm(2)).toThrow()
  })

  it("every sampled fraction round-trips: literal term → model value → the same double", () => {
    for (const value of sampleFractions()) {
      const term = fractionTerm(value)
      const real = fractionValue(term)
      expect(real, term).toBeDefined()
      expect(rationalToNumber(real!.p, real!.q), term).toBe(value)
    }
  })

  it("Z3 reads a literal back as the same exact value (model text of a fraction constant)", async () => {
    const values = [0.1, -0.1, 1e-300, 2 ** 52 - 0.5, 1 / 3]
    const decls = values.map((value, i) => `(declare-const c${i} JsNum)\n(assert (= c${i} ${fractionTerm(value)}))`)
    const { script } = encodeFunction(moduleReturning(lit(1)), "f", 1)
    const check = await runCheck(`${script}\n${decls.join("\n")}`, SOLVER_TIMEOUT_MS)
    expect(check.status).toBe("sat")
    const entries = new Map(parseModel(check.model ?? "").map((e) => [e.name, e.value]))
    values.forEach((value, i) => {
      const real = fractionValue(entries.get(`c${i}`) ?? "")
      expect(real, `c${i}`).toBeDefined()
      expect(rationalToNumber(real!.p, real!.q)).toBe(value)
    })
  }, SOLVER_TEST_TIMEOUT_MS)
})

describe("reading model reals", () => {
  it("parses numerals, negations and quotients into normalized rationals", () => {
    expect(parseReal("3")).toEqual({ p: 3n, q: 1n })
    expect(parseReal("0.25")).toEqual({ p: 1n, q: 4n })
    expect(parseReal("(- (/ 6.0 8.0))")).toEqual({ p: -3n, q: 4n })
    expect(parseReal("(/ (- 1.0) 2.0)")).toEqual({ p: -1n, q: 2n })
    expect(parseReal("(/ 1.0 0.0)")).toBeUndefined()
    expect(parseReal("(+ 1.0 2.0)")).toBeUndefined()
    expect(parseReal("x!0")).toBeUndefined()
  })

  it("a fraction's value is its floor plus its part; a malformed one has none", () => {
    expect(fractionValue("(jsFrac (- 3) (/ 3.0 8.0))")).toEqual({ p: -21n, q: 8n })
    expect(fractionValue("(jsFrac 0.5 (/ 1.0 2.0))")).toBeUndefined()
    expect(fractionValue("(jsFrac 1)")).toBeUndefined()
  })

  it("decodes a model fraction to the nearest double, or refuses one with no non-integral double near it", () => {
    const fn = moduleReturning(lit(1)).functions[0]!
    const third = "(define-fun |v:l:x| () JsNum (jsFrac 0 (/ 1.0 3.0)))"
    expect(reifyInputs(third, fn).args).toEqual([1 / 3])
    // 1 − 2^-60 has no fractional double near it (the nearest is 1).
    const nearOne = `(define-fun |v:l:x| () JsNum (jsFrac 0 (/ ${2n ** 60n - 1n}.0 ${2n ** 60n}.0)))`
    expect(() => reifyInputs(nearOne, fn)).toThrow(/no non-integral binary64 value/)
    // The representative sets still decode it.
    expect(reifyInputs(nearOne, fn, [0.5]).args).toEqual([0.5])
  })
})
