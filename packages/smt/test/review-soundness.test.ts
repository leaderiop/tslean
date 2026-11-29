// Reviewer findings on T-PS-10 (omp-reviewer): shapes the differential
// harness did not cover, each checked against Node. Three were false
// BOUNDED on the reviewed encoder (block-scoped shadowing, and −0 through
// the congruent division havoc); two gave "exact" counterexamples that
// execution cannot confirm (fraction identities the solver chose, an input
// integer no binary64 value represents). The TSIR mirrors what the
// front-end emits for the quoted TypeScript (local ids are source names, so
// a shadowing `let` reuses its id).

import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { RESULT_LOCAL } from "@ts-lean/tsir"
import { solveQueries } from "../src/solve.ts"
import { SOLVER_TEST_TIMEOUT_MS, SOLVER_TIMEOUT_MS } from "./support/solver-bound.ts"

const SP = { file: "index.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const ARR: TsirType = { k: "array", elem: NUM, readonly: true }
const v = (name: string, type: TsirType = NUM): TsirExpr => ({ k: "var", ref: `l:${name}`, type, span: SP }) as unknown as TsirExpr
const lit = (value: number): TsirExpr => ({ k: "lit", value, type: NUM, span: SP }) as unknown as TsirExpr
const op = (o: string, ...args: TsirExpr[]): TsirExpr => ({ k: "num", op: o, args, type: ["lt", "le", "gt", "ge", "eq", "ne"].includes(o) ? BOOL : NUM, span: SP }) as unknown as TsirExpr
const and = (l: TsirExpr, r: TsirExpr): TsirExpr => ({ k: "logic", op: "and", l, r, type: BOOL, span: SP }) as unknown as TsirExpr
const R = { k: "var", ref: RESULT_LOCAL, type: NUM, span: SP } as unknown as TsirExpr
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as TsirStmt
const iff = (cond: TsirExpr, then: TsirStmt[], otherwise: TsirStmt[] = []): TsirStmt => ({ k: "if", cond, then, else: otherwise }) as TsirStmt
const assign = (name: string, value: TsirExpr): TsirStmt => ({ k: "assign", target: { k: "local", local: `l:${name}` }, value }) as TsirStmt
const letNum = (name: string, init: TsirExpr): TsirStmt => ({ k: "let", id: `l:${name}`, name, type: NUM, mutable: true, init }) as TsirStmt

function moduleOf(name: string, params: readonly { readonly name: string; readonly type?: TsirType }[], body: readonly TsirStmt[], ensures: readonly TsirExpr[], requires: readonly TsirExpr[] = []): TsirModule {
  return {
    path: "index.ts",
    types: [],
    functions: [
      {
        id: `v:index.ts#${name}`,
        name,
        exported: true,
        typeParams: [],
        params: params.map((p) => ({ id: `l:${p.name}`, name: p.name, type: p.type ?? NUM })),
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

async function spec(tsir: TsirModule): Promise<Awaited<ReturnType<typeof solveQueries>>[number] | undefined> {
  const name = tsir.functions[0]!.name
  return (await solveQueries(tsir, name, 3, { timeoutMs: SOLVER_TIMEOUT_MS })).find((q) => q.name === "spec")
}

describe("block scoping of shadowing declarations", () => {
  // let x = 5; if (a > 0) { let x = 1; x = x + 0 }; if (a > 0) return x; return 1
  // Node: shadow(1) === 5.
  const shadow = [
    letNum("x", lit(5)),
    iff(op("gt", v("a"), lit(0)), [letNum("x", lit(1)), assign("x", op("add", v("x"), lit(0)))]),
    iff(op("gt", v("a"), lit(0)), [ret(v("x"))]),
    ret(lit(1)),
  ]

  it("a let in a branch does not leak into the enclosing scope (was a false BOUNDED)", async () => {
    const result = await spec(moduleOf("shadow", [{ name: "a" }], shadow, [op("eq", R, lit(1))]))
    expect(result).toMatchObject({ kind: "counterexample", exact: true })
  }, SOLVER_TEST_TIMEOUT_MS)

  it("for…of's binding does not leak past the loop", async () => {
    // const x = 5; for (const x of xs) { if (x === 1) break }; return x — always 5.
    const body = [
      letNum("x", lit(5)),
      { k: "forOf", binding: "l:x", iterable: v("xs", ARR), body: [iff(op("eq", v("x"), lit(1)), [{ k: "break", label: null } as TsirStmt])], label: null } as unknown as TsirStmt,
      ret(v("x")),
    ]
    expect(await spec(moduleOf("forOfShadow", [{ name: "xs", type: ARR }], body, [op("eq", R, lit(5))]))).toMatchObject({ kind: "bounded" })
  }, SOLVER_TEST_TIMEOUT_MS)

  it("a for-init declaration is in scope for the loop and leaves scope with it", async () => {
    // let i = 7; let c = 0; for (let i = 0; i < 2; i = i + 1) { c = c + i }; return i + c — always 8.
    const body = [
      letNum("i", lit(7)),
      letNum("c", lit(0)),
      {
        k: "loop",
        kind: "for",
        init: [letNum("i", lit(0))],
        cond: op("lt", v("i"), lit(2)),
        update: [assign("i", op("add", v("i"), lit(1)))],
        body: [assign("c", op("add", v("c"), v("i")))],
        label: null,
      } as unknown as TsirStmt,
      ret(op("add", v("i"), v("c"))),
    ]
    expect(await spec(moduleOf("forInit", [{ name: "a" }], body, [op("eq", R, lit(8))]))).toMatchObject({ kind: "bounded" })
  }, SOLVER_TEST_TIMEOUT_MS)
})

describe("−0 through division", () => {
  it("1 / a !== 1 / b with a = b = 0 is not BOUNDED (a = 0, b = -0 in JavaScript)", async () => {
    // if (a === 0 && b === 0 && 1 / a !== 1 / b) return -1; return 1 — Node: f(0, -0) === -1.
    const cond = and(and(op("eq", v("a"), lit(0)), op("eq", v("b"), lit(0))), op("ne", op("div", lit(1), v("a")), op("div", lit(1), v("b"))))
    const body = [iff(cond, [ret(op("neg", lit(1)))]), ret(lit(1))]
    const result = await spec(moduleOf("negZeroDiv", [{ name: "a" }, { name: "b" }], body, [op("gt", R, lit(0))]))
    expect(result?.kind).toBe("counterexample")
  }, SOLVER_TEST_TIMEOUT_MS)

  it("1 / -0 === 1 / 0 is not decided true (was a false BOUNDED)", async () => {
    // return 1 / -0 === 1 / 0 ? 1 : -1 — always -1 in JavaScript.
    const test = op("eq", op("div", lit(1), op("neg", lit(0))), op("div", lit(1), lit(0)))
    const body = [ret({ k: "cond", test, then: lit(1), else: op("neg", lit(1)), type: NUM, span: SP } as unknown as TsirExpr)]
    const result = await spec(moduleOf("negZeroLit", [{ name: "a" }], body, [op("gt", R, lit(0))]))
    expect(result?.kind).toBe("counterexample")
  }, SOLVER_TEST_TIMEOUT_MS)
})

describe("exact counterexamples are only those replay can reproduce", () => {
  it("x === 1.5 is found, but not as an exact counterexample (fraction identities are the solver's choice)", async () => {
    const body = [ret({ k: "cond", test: op("eq", v("x"), lit(1.5)), then: op("neg", lit(1)), else: lit(1), type: NUM, span: SP } as unknown as TsirExpr)]
    expect(await spec(moduleOf("fracLit", [{ name: "x" }], body, [op("gt", R, lit(0))]))).toMatchObject({ kind: "counterexample", exact: false })
  }, SOLVER_TEST_TIMEOUT_MS)

  it("an input integer no binary64 value represents is not exact", async () => {
    // x > 2^53 && x < 2^53 + 2: only 2^53 + 1, which is not a JavaScript number.
    const cond = and(op("gt", v("x"), lit(2 ** 53)), op("lt", v("x"), lit(2 ** 53 + 2)))
    const body = [iff(cond, [ret(op("neg", lit(1)))]), ret(lit(1))]
    expect(await spec(moduleOf("unrepresentable", [{ name: "x" }], body, [op("gt", R, lit(0))]))).toMatchObject({ kind: "counterexample", exact: false })
  }, SOLVER_TEST_TIMEOUT_MS)

  it("a finite x % Infinity is x itself, fractions included (exact, no havoc)", async () => {
    // requires -Infinity < x && x < 0 && b === Infinity; ensures __result < 0 —
    // BOUNDED (x % ±Infinity === x; -Infinity % Infinity is NaN, excluded).
    const body = [ret(op("mod", v("x"), v("b")))]
    const requires = [op("gt", v("x"), lit(Number.NEGATIVE_INFINITY)), op("lt", v("x"), lit(0)), op("eq", v("b"), lit(Number.POSITIVE_INFINITY))]
    expect(await spec(moduleOf("modInf", [{ name: "x" }, { name: "b" }], body, [op("lt", R, lit(0))], requires))).toMatchObject({ kind: "bounded" })
  }, SOLVER_TEST_TIMEOUT_MS)
})
