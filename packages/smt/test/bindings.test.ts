import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirModule, TsirType } from "@ts-lean/tsir"
import { RESULT_LOCAL, idName } from "@ts-lean/tsir"
import { bindInputs, specEnvironment, withResult, withoutResult } from "../src/bindings.ts"
import { planQueries } from "../src/plan.ts"
import { EncoderBug, evalExpr, expectedOf } from "../src/reify.ts"

// T-RUN-05 (C06.6): one module owns which ids a spec may read and how each is
// bound. Parameters are bound by TSIR id only and the result under
// RESULT_LOCAL only; a bare parameter name or a bare `__result` reads nothing.

const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const SP = { file: "m.ts", start: 0, end: 0, line: 1, column: 1 }
const v = (ref: string): TsirExpr => ({ k: "var", ref, type: NUM, span: SP }) as unknown as TsirExpr
const lit = (value: number): TsirExpr => ({ k: "lit", value, type: NUM, span: SP }) as unknown as TsirExpr
const op = (o: string, ...args: TsirExpr[]): TsirExpr =>
  ({ k: "num", op: o, args, type: ["lt", "le", "gt", "ge", "eq", "ne"].includes(o) ? BOOL : NUM, span: SP }) as unknown as TsirExpr

const fnOf = (params: readonly { id: string; name: string }[], ensures: readonly TsirExpr[] = [], body: readonly unknown[] = []): TsirFunction =>
  ({
    id: "v:m.ts#f",
    name: "f",
    exported: true,
    typeParams: [],
    params: params.map((p) => ({ ...p, type: NUM })),
    result: NUM,
    throws: null,
    effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
    ownership: null,
    specs: { requires: [], ensures },
    span: SP,
    body,
  }) as unknown as TsirFunction

const moduleOf = (fn: TsirFunction): TsirModule =>
  ({ path: "m.ts", types: [], functions: [fn], constants: [], externals: [], assumptions: [] }) as unknown as TsirModule

describe("the result local", () => {
  it("is spelled once, as the local id of the reserved name", () => {
    expect(RESULT_LOCAL).toBe("l:__result")
    expect(idName(RESULT_LOCAL)).toBe("__result")
  })
})

describe("specEnvironment", () => {
  it("is the parameters' ids plus RESULT_LOCAL, and nothing under a bare name", () => {
    const fn = fnOf([{ id: "l:a", name: "a" }, { id: "l:b#2", name: "b" }])
    expect([...specEnvironment(fn)].sort()).toEqual(["l:__result", "l:a", "l:b#2"])
    expect(specEnvironment(fn).has("a")).toBe(false)
    expect(specEnvironment(fn).has("__result")).toBe(false)
  })
})

describe("bindInputs", () => {
  it("binds every parameter by id only", () => {
    const fn = fnOf([{ id: "l:a", name: "a" }, { id: "l:b#2", name: "b" }])
    const bindings = bindInputs(fn, [3, 4])
    expect([...bindings.entries()]).toEqual([["l:a", 3], ["l:b#2", 4]])
    expect(bindings.has("a")).toBe(false)
    expect(bindings.has(RESULT_LOCAL)).toBe(false)
  })

  it("a parameter whose NAME is another parameter's ID text cannot shadow it (the T-PS-16 shape)", () => {
    // `l:a` is the id of the first parameter and the (odd) source name of the second.
    const fn = fnOf([{ id: "l:a", name: "a" }, { id: "l:b", name: "l:a" }])
    const bindings = bindInputs(fn, [1, 2])
    expect(evalExpr(v("l:a"), bindings)).toBe(1)
    expect(evalExpr(v("l:b"), bindings)).toBe(2)
  })

  it("a parameter named like the result does not bind the result", () => {
    const fn = fnOf([{ id: "l:p", name: "__result" }])
    const bindings = bindInputs(fn, [7])
    expect(() => evalExpr(v(RESULT_LOCAL), bindings)).toThrow(EncoderBug)
    expect(() => evalExpr(v("__result"), bindings)).toThrow(EncoderBug)
  })
})

describe("evalExpr reads ids only", () => {
  const fn = fnOf([{ id: "l:x", name: "x" }])
  const bindings = withResult(bindInputs(fn, [5]), 9)

  it("reads a parameter by id and the result by RESULT_LOCAL", () => {
    expect(evalExpr(v("l:x"), bindings)).toBe(5)
    expect(evalExpr(v(RESULT_LOCAL), bindings)).toBe(9)
  })

  it("a spec reading a bare parameter name is an EncoderBug, never a silent read", () => {
    expect(() => evalExpr(v("x"), bindings)).toThrow(EncoderBug)
    expect(() => evalExpr(v("x"), bindings)).toThrow("evalExpr: unknown binding x")
  })

  it("a binding under a bare name never serves an id (no name fallback)", () => {
    const bare = new Map<string, unknown>([["x", 1], ["__result", 2]])
    expect(() => evalExpr(v("l:x"), bare)).toThrow("evalExpr: unknown binding l:x")
    expect(() => evalExpr(v(RESULT_LOCAL), bare)).toThrow(`evalExpr: unknown binding ${RESULT_LOCAL}`)
  })

  it("a spec reading a bare \"__result\" is an EncoderBug, never a silent read", () => {
    expect(() => evalExpr(v("__result"), bindings)).toThrow(EncoderBug)
    expect(() => evalExpr(v("__result"), bindings)).toThrow("evalExpr: unknown binding __result")
  })
})

describe("the result's lifetime", () => {
  const fn = fnOf([{ id: "l:x", name: "x" }])

  it("is bound by withResult (a copy) and absent from withoutResult", () => {
    const inputs = bindInputs(fn, [5])
    const bound = withResult(inputs, 9)
    expect(bound.get(RESULT_LOCAL)).toBe(9)
    expect(inputs.has(RESULT_LOCAL)).toBe(false)
    const unbound = withoutResult(bound)
    expect(unbound.has(RESULT_LOCAL)).toBe(false)
    expect(unbound.get("l:x")).toBe(5)
    expect(bound.get(RESULT_LOCAL)).toBe(9)
  })

  it("expectedOf evaluates the other side without the result, even when handed bindings that carry it", () => {
    const bound = withResult(bindInputs(fn, [5]), 99)
    expect(expectedOf(op("eq", v(RESULT_LOCAL), op("add", v("l:x"), lit(1))), bound)).toEqual({ value: 6 })
    // The other side reads the result: with the result bound it would be 100; unbound, no expected value.
    expect(expectedOf(op("eq", v(RESULT_LOCAL), op("add", v(RESULT_LOCAL), lit(1))), bound)).toBeUndefined()
  })

  it("expectedOf recognises the result by RESULT_LOCAL only", () => {
    const bound = bindInputs(fn, [5])
    expect(expectedOf(op("eq", v("__result"), lit(1)), bound)).toBeUndefined()
    expect(expectedOf(op("eq", v("l:__result#2"), lit(1)), bound)).toBeUndefined()
  })
})

describe("the encoder reads the same environment", () => {
  const scriptOf = (ensures: TsirExpr): string => {
    const fn = fnOf([{ id: "l:x", name: "x" }], [ensures], [{ k: "return", value: v("l:x") }])
    const [spec] = planQueries(moduleOf(fn), "f", 2)
    return spec!.script
  }
  // An unsupported term makes the script assert `bound-exceeded` (the encoder's refusal).
  const refused = (script: string): boolean => script.includes("(assert bound-exceeded)")

  it("accepts parameters by id and the result by RESULT_LOCAL", () => {
    expect(refused(scriptOf(op("eq", v(RESULT_LOCAL), v("l:x"))))).toBe(false)
  })

  it("refuses a bare \"__result\"", () => {
    expect(refused(scriptOf(op("eq", v("__result"), v("l:x"))))).toBe(true)
  })

  it("refuses a bare parameter name", () => {
    expect(refused(scriptOf(op("eq", v(RESULT_LOCAL), v("x"))))).toBe(true)
  })
})
