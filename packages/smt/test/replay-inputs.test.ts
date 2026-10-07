// T-PS-11: real counterexamples are confirmed instead of being logged as
// encoder bugs — an unconstrained parameter gets its type's default, and a
// NaN / infinity / fraction model is replayed as the JavaScript value it
// denotes (fractions: the model's erased magnitude gets a representative;
// REFUTED needs execution to confirm, spec 010 §7).

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { RESULT_LOCAL } from "@ts-lean/tsir"
import { expectedOf, replayCounterexample } from "../src/reify.ts"
import { solveQueries } from "../src/solve.ts"
import { inProcessTarget } from "./support/in-process-target.ts"

const target = inProcessTarget()

const SP = { file: "index.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const v = (name: string): TsirExpr => ({ k: "var", ref: `l:${name}`, type: NUM, span: SP }) as unknown as TsirExpr
const n = (value: number): TsirExpr =>
  (value < 0
    ? { k: "num", op: "neg", args: [{ k: "lit", value: -value, type: NUM, span: SP }], type: NUM, span: SP }
    : { k: "lit", value, type: NUM, span: SP }) as unknown as TsirExpr
const op = (o: string, ...args: TsirExpr[]): TsirExpr => ({ k: "num", op: o, args, type: ["lt", "le", "gt", "ge", "eq", "ne"].includes(o) ? BOOL : NUM, span: SP }) as unknown as TsirExpr
const and = (l: TsirExpr, r: TsirExpr): TsirExpr => ({ k: "logic", op: "and", l, r, type: BOOL, span: SP }) as unknown as TsirExpr
const R = { k: "var", ref: RESULT_LOCAL, type: NUM, span: SP } as unknown as TsirExpr
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as TsirStmt
const iff = (cond: TsirExpr, then: TsirStmt[], otherwise: TsirStmt[] = []): TsirStmt => ({ k: "if", cond, then, else: otherwise }) as TsirStmt

const tempDirs: string[] = []
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function fixture(
  name: string,
  params: readonly string[],
  body: readonly TsirStmt[],
  source: string,
  ensures: readonly TsirExpr[] = [op("gt", R, n(0))],
): { tsir: TsirModule; path: string } {
  const dir = mkdtempSync(join(tmpdir(), "tslean-replay-"))
  tempDirs.push(dir)
  writeFileSync(join(dir, "index.ts"), source)
  const tsir = {
    path: "index.ts",
    types: [],
    functions: [
      {
        id: `v:index.ts#${name}`,
        name,
        exported: true,
        typeParams: [],
        params: params.map((p) => ({ id: `l:${p}`, name: p, type: NUM })),
        result: NUM,
        throws: null,
        effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
        ownership: null,
        body,
        span: SP,
        specs: { requires: [], ensures },
      },
    ],
    constants: [],
    externals: [],
    assumptions: [],
  } as unknown as TsirModule
  return { tsir, path: join(dir, "index.ts") }
}

// T-TRK-22: the solver's own bound (Z3 `(set-option :timeout)`, wall-clock), not vitest's per-test
// timeout, decided the NaN-counterexample test at high load. solve.ts and reify.ts default to 5000 ms
// per solver call; `solveQueries` of the NaN test takes 2.1 to 2.6 s at idle (load average 14 to 15,
// 3 runs, see the T-TRK-22 handoff), so a loaded machine (load average about 180) pushed a call past
// 5000 ms, Z3 answered `unknown` and the test failed although it passes alone. 30_000 ms gives each call six times
// the default and stays below the 60_000 ms per-test timeouts of this file, which still bound a hang.
// It is a bound, not a retry: an `unknown` that persists at 30_000 ms makes `refute` throw below, so a
// real inability to decide still fails the test. Never raise it to hide a verdict that is not REFUTED.
const SOLVER_TIMEOUT_MS = 30_000

async function refute(tsir: TsirModule, path: string, name: string) {
  const [spec] = await solveQueries(tsir, name, 3, { timeoutMs: SOLVER_TIMEOUT_MS })
  if (spec?.kind !== "counterexample") throw new Error(`expected a counterexample, got ${JSON.stringify(spec)}`)
  return {
    spec,
    evidence: await replayCounterexample(path, tsir, name, { model: spec.model, depth: spec.depth, query: "spec", exact: spec.exact }, { target, timeoutMs: SOLVER_TIMEOUT_MS }),
  }
}

describe("replay of unconstrained and non-integer inputs (T-PS-11)", () => {
  it("score(a, b) with the unused b: REFUTED at (6546435456, 0), real result -1", async () => {
    const body = [iff(op("eq", v("a"), n(6546435456)), [ret(n(-1))], [ret(n(1))])]
    const source = "export function score(a: number, b: number): number {\n  if (a === 6546435456) { return -1 } else { return 1 }\n}\n"
    const { tsir, path } = fixture("score", ["a", "b"], body, source)
    const { evidence } = await refute(tsir, path, "score")
    expect(evidence.confirmed).toBe(true)
    expect(evidence.args).toEqual([6546435456, 0])
    expect(evidence.defaulted).toEqual(["b"])
    expect(evidence.replay).toEqual({ status: "ok", detail: -1 })
    // `__result > 0` demands no single value (T-PS-20).
    expect(evidence).not.toHaveProperty("expected")
  }, 60_000)

  it("a * a + b * b + 1 with only ensures __result > 0: the NaN counterexample is REFUTED", async () => {
    const sum = op("add", op("add", op("mul", v("a"), v("a")), op("mul", v("b"), v("b"))), n(1))
    const body = [iff(op("eq", v("a"), n(6546435456)), [ret(n(-1))], [ret(sum)])]
    const source = "export function score(a: number, b: number): number {\n  if (a === 6546435456) { return -1 } else { return a * a + b * b + 1 }\n}\n"
    const { tsir, path } = fixture("score", ["a", "b"], body, source)
    const { spec, evidence } = await refute(tsir, path, "score")
    expect(spec.exact).toBe(true)
    expect(evidence.confirmed).toBe(true)
  }, 60_000)

  it("a fraction counterexample is replayed with the model's own magnitude and confirmed (T-PS-17)", async () => {
    // if (a > 0 && a < 1) return -1; return 1 — only a fraction reaches -1.
    const body = [iff(and(op("gt", v("a"), n(0)), op("lt", v("a"), n(1))), [ret(n(-1))]), ret(n(1))]
    const source = "export function unit(a: number): number {\n  if (a > 0 && a < 1) return -1\n  return 1\n}\n"
    const { tsir, path } = fixture("unit", ["a"], body, source)
    const { spec, evidence } = await refute(tsir, path, "unit")
    expect(spec.exact).toBe(false)
    expect(evidence.confirmed).toBe(true)
    const [a] = evidence.args as [number]
    expect(a > 0 && a < 1).toBe(true)
    expect(evidence.fractions).toEqual([`a=${a}`])
  }, 60_000)

  it("a fraction whose model magnitude does not confirm is retried with each representative set", async () => {
    // if (a < 0 && a > -1) return -1; return 1. The forced model a = 3.5
    // does not reach -1, nor does the first set's 0.5; the second set's
    // -0.5 does (no re-solve: refine 0).
    const body = [iff(and(op("lt", v("a"), n(0)), op("gt", v("a"), n(-1))), [ret(n(-1))]), ret(n(1))]
    const source = "export function unitNeg(a: number): number {\n  if (a < 0 && a > -1) return -1\n  return 1\n}\n"
    const { tsir, path } = fixture("unitNeg", ["a"], body, source)
    const evidence = await replayCounterexample(path, tsir, "unitNeg", { model: "(define-fun |v:l:a| () JsNum (jsFrac 3 (/ 1.0 2.0)))", depth: 1, query: "spec", exact: false }, { target, refine: 0 })
    expect(evidence.confirmed).toBe(true)
    expect(evidence.args).toEqual([-0.5])
    expect(evidence.fractions).toEqual(["a=-0.5"])
  }, 60_000)
})

// T-PS-20: the report shows what a violated equality ensures demanded.
describe("the expected value of a violated equality ensures (T-PS-20)", () => {
  const eqNeg = (l: TsirExpr, r: TsirExpr, negate: boolean): TsirExpr =>
    ({ k: "eq", strict: true, negate, l, r, type: BOOL, span: SP }) as unknown as TsirExpr

  it("is the other side of `__result === e`, on either side, evaluated without reading the result", () => {
    const e = op("add", v("a"), v("a"))
    const inputs = new Map<string, unknown>([["l:a", 3], [RESULT_LOCAL, 9]])
    expect(expectedOf(op("eq", R, e), inputs)).toEqual({ value: 6 })
    expect(expectedOf(op("eq", e, R), inputs)).toEqual({ value: 6 })
    expect(expectedOf(eqNeg(R, e, false), inputs)).toEqual({ value: 6 })
    expect(expectedOf(eqNeg(R, e, true), inputs)).toBeUndefined()
    // The other side reads the result: no single demanded value.
    expect(expectedOf(op("eq", R, op("add", R, n(1))), inputs)).toBeUndefined()
    expect(expectedOf(op("gt", R, e), inputs)).toBeUndefined()
    expect(expectedOf(op("eq", v("a"), e), inputs)).toBeUndefined()
    // Real JavaScript: `__result === NaN` holds for no result, so NaN is
    // not a demanded value — no expected (a report reading "returned NaN,
    // expected NaN" would be false; T-PS-20 review).
    expect(expectedOf(op("eq", R, op("div", n(0), n(0))), inputs)).toBeUndefined()
    expect(expectedOf(eqNeg(op("div", n(0), n(0)), R, false), inputs)).toBeUndefined()
    // The infinities are demandable values.
    expect(expectedOf(op("eq", R, op("div", n(1), n(0))), inputs)).toEqual({ value: Number.POSITIVE_INFINITY })
  })

  it("is evaluated over the replayed inputs with real JavaScript semantics", async () => {
    // wrong op: a * a where the ensures claims a + a.
    const body = [ret(op("mul", v("a"), v("a")))]
    const source = "export function wrongOp(a: number): number {\n  return a * a\n}\n"
    const { tsir, path } = fixture("wrongOp", ["a"], body, source, [op("eq", R, op("add", v("a"), v("a")))])
    const { evidence } = await refute(tsir, path, "wrongOp")
    expect(evidence.confirmed).toBe(true)
    const a = evidence.args[0] as number
    expect(evidence.replay).toEqual({ status: "ok", detail: a * a })
    expect(evidence.expected).toEqual({ value: a + a })
  }, 60_000)
})
