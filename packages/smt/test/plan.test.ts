import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { RESULT_LOCAL } from "@ts-lean/tsir"
import { planQueries } from "../src/plan.ts"
import { solveQueries } from "../src/solve.ts"
import { SOLVER_TEST_TIMEOUT_MS, SOLVER_TIMEOUT_MS } from "./support/solver-bound.ts"

const NUM = { k: "num" } as TsirType

/** Hand-authored TSIR (the encoder's inputs are structural; `type` is kept
 * because flow sites read it, `span` is omitted). */
function numModule(
  fn: {
    readonly name: string
    readonly result?: TsirType
    readonly body: readonly unknown[]
    readonly requires?: readonly TsirExpr[]
    readonly ensures?: readonly TsirExpr[]
  },
): TsirModule {
  return {
    path: "fixtures/apps/math.ts",
    types: [],
    functions: [
      {
        id: `v:math#${fn.name}`,
        name: fn.name,
        exported: true,
        typeParams: [],
        params: [{ id: "l:x", name: "x", type: NUM }],
        result: fn.result ?? NUM,
        throws: null,
        effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
        ownership: null,
        specs:
          fn.requires === undefined && fn.ensures === undefined
            ? null
            : {
                requires: (fn.requires ?? []) as unknown as TsirExpr[],
                ensures: (fn.ensures ?? []) as unknown as TsirExpr[],
              },
        span: { file: "math.ts", start: 0, end: 0, line: 1, column: 1 },
        body: fn.body as unknown as TsirStmt[],
      },
    ],
    constants: [],
    externals: [],
    assumptions: [],
  } as unknown as TsirModule
}

const BOOL = { k: "bool" } as TsirType
const X = { k: "var", ref: "l:x", type: NUM } as unknown as TsirExpr
const RESULT = { k: "var", ref: RESULT_LOCAL, type: NUM } as unknown as TsirExpr
const lit = (n: number) => ({ k: "lit", value: n, type: NUM }) as unknown as TsirExpr
const numOp = (op: string, ...args: readonly TsirExpr[]) =>
  ({ k: "num", op, args, type: ["lt", "le", "gt", "ge", "eq", "ne"].includes(op) ? BOOL : NUM }) as unknown as TsirExpr
const requiresXPositive = [numOp("gt", X, lit(0))]

/** double(x) = x + x, requires x > 0, ensures result === x + x. */
const doubleModule = numModule({
  name: "double",
  body: [{ k: "return", value: numOp("add", X, X) }],
  requires: requiresXPositive,
  ensures: [numOp("eq", RESULT, numOp("add", X, X))],
})

/** square(x) = x * x with a wrong ensures (result === x + x). */
const squareModule = numModule({
  name: "square",
  body: [{ k: "return", value: numOp("mul", X, X) }],
  requires: requiresXPositive,
  ensures: [numOp("eq", RESULT, numOp("add", X, X))],
})

/** double with x bounded to the safe range on both sides: no fail possible. */
const safeModule = numModule({
  name: "safeDouble",
  body: [{ k: "return", value: numOp("add", X, X) }],
  requires: [numOp("le", X, lit(2 ** 51)), numOp("ge", X, lit(-(2 ** 51)))],
})

/** An unsupported form (a bare call) truncates the unrolling. */
const unsupportedModule = numModule({
  name: "hasCall",
  body: [
    { k: "expr", expr: { k: "call", callee: "v:ext#log", args: [] } },
    { k: "return", value: lit(0) },
  ],
  requires: requiresXPositive,
  ensures: [numOp("eq", RESULT, X)],
})

describe("planQueries", () => {
  it("negates the ensures under the requires in the spec query", () => {
    const [spec, noFail] = planQueries(doubleModule, "double", 3)
    expect(spec?.kind).toBe("spec")
    // x > 0 lowers as 0 < x; its nonIntegral rows compare exact values
    // (spec 006 §4, T-PS-17), so no order havoc is passed.
    expect(spec?.script).toContain("(assert (numLt (jsInt 0) |v:l:x|))")
    expect(spec?.script).toContain("(assert (not (numEq result (numAdd |v:l:x| |v:l:x| (hv_add |v:l:x| |v:l:x|)))))")
    expect(noFail?.kind).toBe("no-fail")
    expect(noFail?.script).toContain("(assert (numLt (jsInt 0) |v:l:x|))")
    expect(noFail?.script).toContain("(is-jsInt (plain result))")
  })

  it("resolves the reserved __result binding to the script's result constant", () => {
    const [spec] = planQueries(doubleModule, "double", 3)
    expect(spec?.script).not.toContain("__result")
  })

  it("emits no spec query without ensures and no no-fail query for non-num results", () => {
    const strModule = numModule({
      name: "idStr",
      result: { k: "str" } as TsirType,
      body: [],
    })
    expect(planQueries(strModule, "idStr", 2)).toEqual([])
    const noEnsures = numModule({
      name: "plain",
      body: [{ k: "return", value: X }],
    })
    const planned = planQueries(noEnsures, "plain", 2)
    expect(planned.map((q) => q.kind)).toEqual(["no-fail"])
  })
})

describe("solveQueries", () => {
  it("reports bounded for a tautological ensures and localizes a no-fail counterexample", async () => {
    const [spec, noFail] = await solveQueries(doubleModule, "double", 3, { timeoutMs: SOLVER_TIMEOUT_MS })
    expect(spec).toMatchObject({ name: "spec", kind: "bounded", depth: 3 })
    // x > 0 is free: x = 2^62 overflows the safe range in x + x. The
    // counterexample needs no unrolling, so localization reports depth 1.
    const noFailResult = noFail!
    expect(noFailResult).toMatchObject({ name: "no-fail", kind: "counterexample", depth: 1 })
    if (noFailResult.kind === "counterexample") {
      expect(noFailResult.model.length).toBeGreaterThan(0)
    }
  }, SOLVER_TEST_TIMEOUT_MS)

  it("finds the counterexample for a wrong ensures", async () => {
    const [specTmp] = await solveQueries(squareModule, "square", 2, { timeoutMs: SOLVER_TIMEOUT_MS })
    const specResult = specTmp!
    expect(specResult).toMatchObject({ name: "spec", kind: "counterexample", depth: 1 })
    if (specResult.kind === "counterexample") {
      expect(specResult.model.length).toBeGreaterThan(0)
    }
  }, SOLVER_TEST_TIMEOUT_MS)

  it("keeps fraction inputs in the domain: the requires bound only the integers", async () => {
    // |x| <= 2^51 does not exclude a fraction, and x + x on a fraction is the
    // spec 006 nonIntegral row: only a havoc counterexample exists (the
    // integer executions are all safe, so the exact tier is unsat).
    const [noFail] = await solveQueries(safeModule, "safeDouble", 2, { timeoutMs: SOLVER_TIMEOUT_MS })
    expect(noFail).toMatchObject({ name: "no-fail", kind: "counterexample", exact: false })
  }, SOLVER_TEST_TIMEOUT_MS)

  it("reports bounded when no execution leaves the safe integers", async () => {
    const pick = numModule({
      name: "pick",
      body: [{ k: "return", value: { k: "cond", test: numOp("eq", X, lit(0)), then: lit(1), else: lit(2), type: NUM } }],
    })
    const [noFail] = await solveQueries(pick, "pick", 2, { timeoutMs: SOLVER_TIMEOUT_MS })
    expect(noFail).toMatchObject({ name: "no-fail", kind: "bounded", depth: 2 })
  }, SOLVER_TEST_TIMEOUT_MS)

  it("never reports bounded when unsupported forms truncate the unrolling", async () => {
    const results = await solveQueries(unsupportedModule, "hasCall", 2, { timeoutMs: SOLVER_TIMEOUT_MS })
    expect(results.length).toBeGreaterThan(0)
    for (const result of results) {
      expect(result.kind).toBe("unknown")
      if (result.kind === "unknown") {
        expect(result.reason).toContain("unsupported forms")
      }
    }
  }, SOLVER_TEST_TIMEOUT_MS)
})
