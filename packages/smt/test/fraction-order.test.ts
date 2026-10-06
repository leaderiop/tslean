// T-PS-17: fractions carry their exact value (floor + part), so the order of
// the failing comparison rows is the real order — total and transitive — and
// fraction literals, negations, quotients and rounding are related to the
// integers. Every expectation is checked against Node (the comment gives the
// real value). Soundness stays the gate: BOUNDED only where no JavaScript
// input violates the property (NaN, ±Infinity, −0 and unsafe integers
// included), REFUTED only through a confirming replay.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { RESULT_LOCAL } from "@ts-lean/tsir"
import { FORM_IDS } from "@ts-lean/tsir/builtins"
import type { FormId } from "@ts-lean/tsir/builtins"
import { replayCounterexample } from "../src/reify.ts"
import { solveQueries } from "../src/solve.ts"
import { inProcessTarget } from "./support/in-process-target.ts"

const target = inProcessTarget()

const SP = { file: "index.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const v = (name: string): TsirExpr => ({ k: "var", ref: `l:${name}`, type: NUM, span: SP }) as unknown as TsirExpr
const lit = (value: number): TsirExpr => ({ k: "lit", value, type: NUM, span: SP }) as unknown as TsirExpr
const op = (o: string, ...args: TsirExpr[]): TsirExpr => ({ k: "num", op: o, args, type: ["lt", "le", "gt", "ge", "eq", "ne"].includes(o) ? BOOL : NUM, span: SP }) as unknown as TsirExpr
const and = (...xs: TsirExpr[]): TsirExpr => xs.reduce((l, r) => ({ k: "logic", op: "and", l, r, type: BOOL, span: SP }) as unknown as TsirExpr)
const or = (l: TsirExpr, r: TsirExpr): TsirExpr => ({ k: "logic", op: "or", l, r, type: BOOL, span: SP }) as unknown as TsirExpr
const not = (arg: TsirExpr): TsirExpr => ({ k: "not", arg, type: BOOL, span: SP }) as unknown as TsirExpr
/** A `Math.<member>` libCall as the front records it: the form is the call's `FormId` (`FORM_IDS`), null for none (T-RUN-05). */
const mathForm = (member: string): FormId | null => FORM_IDS.find((f) => f === `Math.${member}`) ?? null
const math = (member: string, arg: TsirExpr): TsirExpr => ({ k: "libCall", model: `lib:es/Math#${member}`, form: mathForm(member), receiver: null, args: [arg], type: NUM, span: SP })
const R = { k: "var", ref: RESULT_LOCAL, type: NUM, span: SP } as unknown as TsirExpr
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as TsirStmt
const iff = (cond: TsirExpr, then: TsirStmt[]): TsirStmt => ({ k: "if", cond, then, else: [] }) as TsirStmt
const earlyMinusOne = (cond: TsirExpr): TsirStmt[] => [iff(cond, [ret(op("neg", lit(1)))]), ret(lit(1))]
const nonNaN = (x: string): TsirExpr => op("eq", v(x), v(x))

function moduleOf(name: string, params: readonly string[], body: readonly TsirStmt[], ensures: readonly TsirExpr[], requires: readonly TsirExpr[] = []): TsirModule {
  return {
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
        specs: { requires, ensures },
      },
    ],
    constants: [],
    externals: [],
    assumptions: [],
  } as unknown as TsirModule
}

const tempDirs: string[] = []
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function moduleFile(source: string): string {
  const dir = mkdtempSync(join(tmpdir(), "tslean-fraction-order-"))
  tempDirs.push(dir)
  writeFileSync(join(dir, "index.ts"), source)
  return join(dir, "index.ts")
}

async function specOf(tsir: TsirModule): Promise<Awaited<ReturnType<typeof solveQueries>>[number] | undefined> {
  return (await solveQueries(tsir, tsir.functions[0]!.name, 3, { timeoutMs: 60_000 })).find((q) => q.name === "spec")
}

/** Solve the spec query, require a counterexample, replay it on `source`. */
async function refuted(tsir: TsirModule, source: string) {
  const spec = await specOf(tsir)
  expect(spec?.kind).toBe("counterexample")
  if (spec?.kind !== "counterexample") throw new Error("no counterexample")
  const evidence = await replayCounterexample(moduleFile(source), tsir, tsir.functions[0]!.name, { model: spec.model, depth: spec.depth, query: "spec", exact: spec.exact }, { target })
  return { spec, evidence }
}

describe("transitivity of the order over fractions (item 2)", () => {
  const cycle = and(op("lt", v("a"), v("b")), op("lt", v("b"), v("c")), op("le", v("c"), v("a")))

  it("a < b && b < c && c <= a is unreachable for non-NaN numbers: BOUNDED (was an unconfirmable havoc model)", async () => {
    // Node: no three numbers, fractions included, satisfy it.
    const tsir = moduleOf("trans", ["a", "b", "c"], earlyMinusOne(cycle), [op("gt", R, lit(0))])
    expect(await specOf(tsir)).toMatchObject({ kind: "bounded" })
  }, 120_000)

  it("a chain through exact integer rows and fraction rows closes too: BOUNDED", async () => {
    // a < 2 <= c < a with a or c a fraction.
    const tsir = moduleOf("mixed", ["a", "c"], earlyMinusOne(and(op("lt", v("a"), lit(2)), op("le", lit(2), v("c")), op("lt", v("c"), v("a")))), [op("gt", R, lit(0))])
    expect(await specOf(tsir)).toMatchObject({ kind: "bounded" })
  }, 120_000)

  it("totality holds for non-NaN operands: !(a <= b) && !(b <= a) is BOUNDED under the requires", async () => {
    const tsir = moduleOf("total", ["a", "b"], earlyMinusOne(and(not(op("le", v("a"), v("b"))), not(op("le", v("b"), v("a"))))), [op("gt", R, lit(0))], [and(nonNaN("a"), nonNaN("b"))])
    expect(await specOf(tsir)).toMatchObject({ kind: "bounded" })
  }, 120_000)
})

describe("NaN is unordered: no order fact reaches it (no false BOUNDED)", () => {
  it("!(a < b) && !(b < c) && a < c with a, c fractions: the only counterexample is b = NaN, and it is REFUTED", async () => {
    // Node: transNaN(0.5, NaN, 1.5) === -1. A transitive order axiom over
    // NaN (!(a < b) as b <= a) would make this query unsat: a false BOUNDED.
    const requires = [and(op("gt", v("a"), lit(0)), op("lt", v("a"), lit(1)), op("gt", v("c"), lit(1)), op("lt", v("c"), lit(2)))]
    const tsir = moduleOf("transNaN", ["a", "b", "c"], earlyMinusOne(and(not(op("lt", v("a"), v("b"))), not(op("lt", v("b"), v("c"))), op("lt", v("a"), v("c")))), [op("gt", R, lit(0))], requires)
    const { evidence } = await refuted(tsir, "export function transNaN(a: number, b: number, c: number): number {\n  if (!(a < b) && !(b < c) && a < c) return -1\n  return 1\n}\n")
    expect(evidence.confirmed).toBe(true)
    expect(Number.isNaN(evidence.args[1])).toBe(true)
  }, 120_000)

  it("without the non-NaN requires, totality fails at NaN: an exact counterexample, REFUTED", async () => {
    // Node: total(NaN, 0) === -1.
    const tsir = moduleOf("totalNaN", ["a", "b"], earlyMinusOne(and(not(op("le", v("a"), v("b"))), not(op("le", v("b"), v("a"))))), [op("gt", R, lit(0))])
    const { spec, evidence } = await refuted(tsir, "export function totalNaN(a: number, b: number): number {\n  if (!(a <= b) && !(b <= a)) return -1\n  return 1\n}\n")
    expect(spec.exact).toBe(true)
    expect(evidence.confirmed).toBe(true)
  }, 120_000)

  it("x <= x fails only for NaN: REFUTED at NaN, never BOUNDED", async () => {
    const tsir = moduleOf("leSelfNaN", ["x"], earlyMinusOne(not(op("le", v("x"), v("x")))), [op("gt", R, lit(0))])
    const { evidence } = await refuted(tsir, "export function leSelfNaN(x: number): number {\n  if (!(x <= x)) return -1\n  return 1\n}\n")
    expect(evidence.confirmed).toBe(true)
    expect(evidence.args).toEqual([Number.NaN])
  }, 120_000)
})

describe("fraction literals against integers (item 3)", () => {
  it("-0.5 < x < 0.5 admits x = 0 and fractions only (an unsafe integer is below -0.5): |x| < 1 is BOUNDED", async () => {
    // Before T-PS-17, x > -0.5 was a free havoc for x = -2^53.
    const tsir = moduleOf("small", ["x"], [ret(v("x"))], [and(op("gt", R, lit(-1)), op("lt", R, lit(1)))], [and(op("gt", v("x"), lit(-0.5)), op("lt", v("x"), lit(0.5)))])
    expect(await specOf(tsir)).toMatchObject({ kind: "bounded" })
  }, 120_000)

  it("a literal is its exact binary64 value: x > 0.1 && x < 0.1 + 2^-56 has no binary64 x, but the model's reals do (never BOUNDED claimed for it)", async () => {
    // 0.1 is 3602879701896397 / 2^55; the next double is 2^-55 above it. The
    // model's reals admit values between them, so this stays a havoc
    // counterexample that replay does not confirm — sound, only imprecise.
    const tsir = moduleOf("gap", ["x"], earlyMinusOne(and(op("gt", v("x"), lit(0.1)), op("lt", v("x"), lit(0.10000000000000002)))), [op("gt", R, lit(0))])
    const { spec, evidence } = await refuted(tsir, "export function gap(x: number): number {\n  if (x > 0.1 && x < 0.10000000000000002) return -1\n  return 1\n}\n")
    expect(spec.exact).toBe(false)
    expect(evidence.confirmed).toBe(false)
  }, 120_000)
})

describe("exact rounding, negation and quotients", () => {
  it("Math.round(x) for 0.25 < x < 0.5 is 0: the model's magnitude is replayed (Node: Math.round(0.375) === 0), REFUTED", async () => {
    const tsir = moduleOf("roundQuarter", ["x"], [ret(math("round", v("x")))], [op("ne", R, lit(0))], [and(op("gt", v("x"), lit(0.25)), op("lt", v("x"), lit(0.5)))])
    const { evidence } = await refuted(tsir, "export function roundQuarter(x: number): number {\n  return Math.round(x)\n}\n")
    expect(evidence.confirmed).toBe(true)
    const [x] = evidence.args as [number]
    expect(x > 0.25 && x < 0.5).toBe(true)
  }, 120_000)

  it("Math.round rounds ties up and fractions below one half down: -0.5 < x < 0.5 rounds to ±0, BOUNDED", async () => {
    // Node: Math.round(0.49999999999999994) === 0, Math.round(-0.5) is −0
    // (excluded by the strict bound).
    const tsir = moduleOf("roundSmall", ["x"], [ret(math("round", v("x")))], [op("eq", R, lit(0))], [and(op("gt", v("x"), lit(-0.5)), op("lt", v("x"), lit(0.5)))])
    expect(await specOf(tsir)).toMatchObject({ kind: "bounded" })
  }, 120_000)

  it("floor(x) < x < ceil(x) = floor(x) + 1 for a fraction: BOUNDED", async () => {
    const x = v("x")
    const cond = not(and(op("lt", math("floor", x), x), op("lt", x, math("ceil", x)), op("eq", math("ceil", x), op("add", math("floor", x), lit(1)))))
    const tsir = moduleOf("floorCeil", ["x"], earlyMinusOne(cond), [op("gt", R, lit(0))], [and(op("gt", x, lit(0)), op("lt", x, lit(1)))])
    expect(await specOf(tsir)).toMatchObject({ kind: "bounded" })
  }, 120_000)

  it("negation is exact: 0.25 < x < 0.5 gives -0.5 < -x < -0.25, BOUNDED", async () => {
    const tsir = moduleOf("negBand", ["x"], [ret(op("neg", v("x")))], [and(op("gt", R, lit(-0.5)), op("lt", R, lit(-0.25)))], [and(op("gt", v("x"), lit(0.25)), op("lt", v("x"), lit(0.5)))])
    expect(await specOf(tsir)).toMatchObject({ kind: "bounded" })
  }, 120_000)

  it("a non-divisible quotient of safe integers lies between the neighbouring integers: 0 < a / 3 < 1 for a = 1 or 2, BOUNDED", async () => {
    const tsir = moduleOf("third", ["a"], [ret(op("div", v("a"), lit(3)))], [and(op("gt", R, lit(0)), op("lt", R, lit(1)))], [or(op("eq", v("a"), lit(1)), op("eq", v("a"), lit(2)))])
    expect(await specOf(tsir)).toMatchObject({ kind: "bounded" })
  }, 120_000)

  it("a quotient's part is a havoc, not a / b: 1 / 3 > 0.3333333333333333 (Node: false, the same double) is never BOUNDED", async () => {
    // With the exact rational 1/3 as the quotient the model would decide
    // this ensures true: a false BOUNDED.
    const third = op("div", lit(1), lit(3))
    const spec = await specOf(moduleOf("thirdGt", ["a"], [ret(lit(1))], [op("gt", third, lit(0.3333333333333333))]))
    expect(spec?.kind).toBe("counterexample")
  }, 120_000)
})

describe("edge values of the exact fraction facts (T-PS-17 review)", () => {
  const MAX_SAFE = 9007199254740991

  it("a quotient at the safe-integer edge keeps its floor: (2^53 − 1) / 3 lies in (3002399751580330, 3002399751580331), BOUNDED", async () => {
    // Node: (2 ** 53 - 1) / 3 === 3002399751580330.5 (the exact quotient ends .333…, the ulp is 1/2).
    const tsir = moduleOf("quotEdge", ["a"], [ret(op("div", v("a"), lit(3)))], [and(op("gt", R, lit(3002399751580330)), op("lt", R, lit(3002399751580331)))], [op("eq", v("a"), lit(MAX_SAFE))])
    expect(await specOf(tsir)).toMatchObject({ kind: "bounded" })
  }, 120_000)

  it("a negative divisor floors towards −∞, not Euclidean: (2^53 − 1) / −3 lies in (−3002399751580331, −3002399751580330), BOUNDED", async () => {
    // Node: (2 ** 53 - 1) / -3 === -3002399751580330.5. SMT-LIB `div` by a
    // negative divisor would give −3002399751580330 as the floor.
    const tsir = moduleOf("quotEdgeNeg", ["a"], [ret(op("div", v("a"), lit(-3)))], [and(op("gt", R, lit(-3002399751580331)), op("lt", R, lit(-3002399751580330)))], [op("eq", v("a"), lit(MAX_SAFE))])
    expect(await specOf(tsir)).toMatchObject({ kind: "bounded" })
  }, 120_000)

  it("the same quotient above its ceiling is false: R > −3002399751580330 is REFUTED at a = 2^53 − 1", async () => {
    const tsir = moduleOf("quotEdgeCtl", ["a"], [ret(op("div", v("a"), lit(-3)))], [op("gt", R, lit(-3002399751580330))], [op("eq", v("a"), lit(MAX_SAFE))])
    const { evidence } = await refuted(tsir, "export function quotEdgeCtl(a: number): number {\n  return a / -3\n}\n")
    expect(evidence.confirmed).toBe(true)
    expect(evidence.args).toEqual([MAX_SAFE])
  }, 120_000)

  it("the fractions nearest ±2^52 are inputs too (wf's floor bound is [−2^52, 2^52)): each one is REFUTED, never BOUNDED", async () => {
    // Node: -4503599627370495.5 and 4503599627370495.5 are doubles, the only
    // ones strictly between their neighbouring integers here.
    for (const [lo, hi, name] of [[-4503599627370496, -4503599627370495, "nearNeg"], [4503599627370495, 4503599627370496, "nearPos"]] as const) {
      const tsir = moduleOf(name, ["x"], earlyMinusOne(and(op("gt", v("x"), lit(lo)), op("lt", v("x"), lit(hi)))), [op("gt", R, lit(0))])
      const { evidence } = await refuted(tsir, `export function ${name}(x: number): number {\n  if (x > ${lo} && x < ${hi}) return -1\n  return 1\n}\n`)
      expect(evidence.confirmed).toBe(true)
      expect(evidence.args).toEqual([lo + 0.5])
    }
  }, 240_000)

  it("Math.round rounds half towards +∞ on the negative side and keeps the largest double below 1/2 at 0: BOUNDED", async () => {
    // Node: Math.round(-2.5) === -2, Math.round(2.5) === 3, Math.round(0.49999999999999994) === 0.
    for (const [x, rounded, name] of [[-2.5, -2, "roundNegTie"], [2.5, 3, "roundPosTie"], [0.49999999999999994, 0, "roundBelowHalf"]] as const) {
      const tsir = moduleOf(name, ["x"], [ret(math("round", v("x")))], [op("eq", R, lit(rounded))], [op("eq", v("x"), lit(x))])
      expect(await specOf(tsir), name).toMatchObject({ kind: "bounded" })
    }
  }, 240_000)

  it("a negative subnormal is a fraction with floor −1: Math.floor(−5e−324) === −1 and Math.ceil(−5e−324) is ±0, BOUNDED", async () => {
    const x = v("x")
    const tsir = moduleOf("subnormal", ["x"], earlyMinusOne(not(and(op("eq", math("floor", x), lit(-1)), op("eq", math("ceil", x), lit(0))))), [op("gt", R, lit(0))], [op("eq", x, lit(-5e-324))])
    expect(await specOf(tsir)).toMatchObject({ kind: "bounded" })
  }, 120_000)

  it("the negative subnormal literal is reachable: x === −5e−324 is REFUTED at x = −5e−324 (an ill-formed literal would make it a vacuous BOUNDED)", async () => {
    const tsir = moduleOf("subnormalLit", ["x"], earlyMinusOne(op("eq", v("x"), lit(-5e-324))), [op("gt", R, lit(0))])
    const { evidence } = await refuted(tsir, "export function subnormalLit(x: number): number {\n  if (x === -5e-324) return -1\n  return 1\n}\n")
    expect(evidence.confirmed).toBe(true)
    expect(evidence.args).toEqual([-5e-324])
  }, 120_000)
})
