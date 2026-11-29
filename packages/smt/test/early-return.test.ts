// T-PS-10: path guards. A `return` ends its path; statements after it are
// encoded only under the paths that did not return. Each shape below was a
// false BOUNDED (or a lost branch) before the guarded encoder. The TSIR
// mirrors what the front-end emits for the quoted TypeScript.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { RESULT_LOCAL } from "@ts-lean/tsir"
import { encodeFunction, smtName } from "../src/encode.ts"
import { canonicalSymbol } from "../src/names.ts"
import { parseModel, replayCounterexample } from "../src/reify.ts"
import { solveQueries } from "../src/solve.ts"
import { inProcessTarget } from "./support/in-process-target.ts"
import { SOLVER_TEST_TIMEOUT_MS, SOLVER_TIMEOUT_MS } from "./support/solver-bound.ts"

const target = inProcessTarget()

const SP = { file: "index.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const ARR: TsirType = { k: "array", elem: NUM, readonly: true }
const v = (name: string, type: TsirType = NUM): TsirExpr => ({ k: "var", ref: `l:${name}`, type, span: SP }) as unknown as TsirExpr
const n = (value: number): TsirExpr =>
  (value < 0
    ? { k: "num", op: "neg", args: [{ k: "lit", value: -value, type: NUM, span: SP }], type: NUM, span: SP }
    : { k: "lit", value, type: NUM, span: SP }) as unknown as TsirExpr
const op = (o: string, ...args: TsirExpr[]): TsirExpr => ({ k: "num", op: o, args, type: ["lt", "le", "gt", "ge", "eq", "ne"].includes(o) ? BOOL : NUM, span: SP }) as unknown as TsirExpr
const or = (l: TsirExpr, r: TsirExpr): TsirExpr => ({ k: "logic", op: "or", l, r, type: BOOL, span: SP }) as unknown as TsirExpr
const R = { k: "var", ref: RESULT_LOCAL, type: NUM, span: SP } as unknown as TsirExpr
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as TsirStmt
const iff = (cond: TsirExpr, then: TsirStmt[], otherwise: TsirStmt[] = []): TsirStmt => ({ k: "if", cond, then, else: otherwise }) as TsirStmt
const assign = (name: string, value: TsirExpr): TsirStmt => ({ k: "assign", target: { k: "local", local: `l:${name}` }, value }) as TsirStmt
const letNum = (name: string, init: TsirExpr): TsirStmt => ({ k: "let", id: `l:${name}`, name, type: NUM, mutable: true, init }) as TsirStmt

function moduleOf(
  name: string,
  params: readonly { readonly name: string; readonly type?: TsirType }[],
  body: readonly TsirStmt[],
  ensures: readonly TsirExpr[],
  requires: readonly TsirExpr[] = [],
): TsirModule {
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

function binding(model: string, name: string): string | undefined {
  return parseModel(model).find((e) => canonicalSymbol(e.name) === canonicalSymbol(smtName(`l:${name}`)))?.value
}

const gt0 = op("gt", R, n(0))

// export function earlyReturn(a: number, b: number): number {
//   if (a === 6546435456) return -1
//   return 1
// }
const earlyReturnBody = [iff(op("eq", v("a"), n(6546435456)), [ret(n(-1))]), ret(n(1))]
const earlyReturn = (ensures: readonly TsirExpr[]) => moduleOf("earlyReturn", [{ name: "a" }, { name: "b" }], earlyReturnBody, ensures)

const tempDirs: string[] = []
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("early returns guard the rest of the body (T-PS-10)", () => {
  it("guards the fall-through return by the negated early-return path", () => {
    const { script } = encodeFunction(earlyReturn([gt0]), "earlyReturn", 3, { requires: [], ensures: [gt0] })
    // No unconditional result assertion: the fall-through is guarded.
    expect(script).not.toContain("(assert (= result")
    expect(script).toMatch(/\(assert \(=> g_\d+ \(= result \(numNeg \(jsInt 1\)\)\)\)\)/)
    expect(script).toMatch(/\(assert \(=> g_\d+ \(= result \(jsInt 1\)\)\)\)/)
  })

  it("finds the early-return counterexample exactly, and replay refutes it", async () => {
    const [spec] = await solveQueries(earlyReturn([gt0]), "earlyReturn", 3, { timeoutMs: SOLVER_TIMEOUT_MS })
    expect(spec).toMatchObject({ name: "spec", kind: "counterexample", exact: true, depth: 1 })
    if (spec?.kind !== "counterexample") return
    expect(binding(spec.model, "a")).toBe("(jsInt 6546435456)")
    // Replay through the real runner; the unused `b` is absent from the
    // model and gets its default (T-PS-11).
    const dir = mkdtempSync(join(tmpdir(), "tslean-early-"))
    tempDirs.push(dir)
    writeFileSync(join(dir, "index.ts"), "export function earlyReturn(a: number, b: number): number {\n  if (a === 6546435456) return -1\n  return 1\n}\n")
    const evidence = await replayCounterexample(join(dir, "index.ts"), earlyReturn([gt0]), "earlyReturn", { model: spec.model, depth: spec.depth }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence.confirmed).toBe(true)
    expect(evidence.args).toEqual([6546435456, 0])
    expect(evidence.replay).toEqual({ status: "ok", detail: -1 })
  }, SOLVER_TEST_TIMEOUT_MS)

  it("does not over-approximate: ensures __result === 1 || __result === -1 is BOUNDED", async () => {
    const ensures = [or(op("eq", R, n(1)), op("eq", R, n(-1)))]
    const [spec] = await solveQueries(earlyReturn(ensures), "earlyReturn", 3, { timeoutMs: SOLVER_TIMEOUT_MS })
    expect(spec).toMatchObject({ name: "spec", kind: "bounded", depth: 3 })
  }, SOLVER_TEST_TIMEOUT_MS)

  it("nested early return: if (a) { if (b) return 0 } return 1 is refuted with a and b truthy", async () => {
    const tsir = moduleOf("nested", [{ name: "a" }, { name: "b" }], [iff(v("a"), [iff(v("b"), [ret(n(0))])]), ret(n(1))], [gt0])
    const [spec] = await solveQueries(tsir, "nested", 3, { timeoutMs: SOLVER_TIMEOUT_MS })
    expect(spec).toMatchObject({ kind: "counterexample", exact: true })
    if (spec?.kind !== "counterexample") return
    for (const name of ["a", "b"]) {
      const value = binding(spec.model, name)
      expect(value, `${name} must be bound`).toBeDefined()
      // Truthy: not NaN and not the integer zero.
      expect(value).not.toBe("jsNaN")
      expect(value).not.toBe("(jsInt 0)")
    }
  }, SOLVER_TEST_TIMEOUT_MS)

  it("an early return in iteration 2 of a 3-iteration for loop is found and localized to depth 2", async () => {
    // for (let i = 0; i < 3; i = i + 1) { if (i === 1) return n }; return 1
    const loop = {
      k: "loop",
      kind: "for",
      init: [letNum("i", n(0))],
      cond: op("lt", v("i"), n(3)),
      update: [assign("i", op("add", v("i"), n(1)))],
      body: [iff(op("eq", v("i"), n(1)), [ret(v("n"))])],
      label: null,
    } as unknown as TsirStmt
    const tsir = moduleOf("forEarly", [{ name: "n" }], [loop, ret(n(1))], [gt0])
    const [spec] = await solveQueries(tsir, "forEarly", 3, { timeoutMs: SOLVER_TIMEOUT_MS })
    expect(spec).toMatchObject({ kind: "counterexample", exact: true, depth: 2 })
  }, SOLVER_TEST_TIMEOUT_MS)

  it("dead code after an unconditional return does not make a sat query unsat (nor unknown)", async () => {
    // return a === 3 ? -1 : 1; a = 5; <an unsupported call>
    const body = [
      ret({ k: "cond", test: op("eq", v("a"), n(3)), then: n(-1), else: n(1), type: NUM, span: SP } as unknown as TsirExpr),
      assign("a", n(5)),
      { k: "expr", expr: { k: "call", callee: "v:index.ts#log", args: [], type: NUM, span: SP } } as TsirStmt,
    ]
    const [spec] = await solveQueries(moduleOf("deadCode", [{ name: "a" }], body, [gt0]), "deadCode", 3, { timeoutMs: SOLVER_TIMEOUT_MS })
    expect(spec).toMatchObject({ kind: "counterexample", exact: true })
  }, SOLVER_TEST_TIMEOUT_MS)

  it("an unsupported form inside a branch makes the query unknown instead of excluding the branch", async () => {
    // if (a === 5) { log(); return -1 } return 1 — was a false BOUNDED.
    const call = { k: "expr", expr: { k: "call", callee: "v:index.ts#log", args: [], type: NUM, span: SP } } as TsirStmt
    const tsir = moduleOf("callInBranch", [{ name: "a" }], [iff(op("eq", v("a"), n(5)), [call, ret(n(-1))]), ret(n(1))], [gt0])
    const results = await solveQueries(tsir, "callInBranch", 3, { timeoutMs: SOLVER_TIMEOUT_MS })
    for (const result of results) expect(result.kind).toBe("unknown")
  }, SOLVER_TEST_TIMEOUT_MS)

  it("a violation of one of several ensures is a counterexample", async () => {
    // return x, ensures __result > 0 and __result < 10: x = 0 violates only
    // the first. Negating each ensures separately asked for both at once.
    const tsir = moduleOf("identity", [{ name: "x" }], [ret(v("x"))], [gt0, op("lt", R, n(10))])
    const [spec] = await solveQueries(tsir, "identity", 3, { timeoutMs: SOLVER_TIMEOUT_MS })
    expect(spec).toMatchObject({ kind: "counterexample", exact: true })
  }, SOLVER_TEST_TIMEOUT_MS)

  it("an early return inside a for…of body is guarded per iteration", async () => {
    // for (const x of xs) { if (x === 7) return -1 } return 1 — found at xs[1].
    const forOf = { k: "forOf", binding: "l:x", iterable: v("xs", ARR), body: [iff(op("eq", v("x"), n(7)), [ret(n(-1))])], label: null } as unknown as TsirStmt
    const tsir = moduleOf("forOfEarly", [{ name: "xs", type: ARR }], [forOf, ret(n(1))], [gt0])
    const [spec] = await solveQueries(tsir, "forOfEarly", 3, { timeoutMs: SOLVER_TIMEOUT_MS })
    expect(spec).toMatchObject({ kind: "counterexample", exact: true, depth: 1 })
  }, SOLVER_TEST_TIMEOUT_MS)

  it("the no-fail query shares the guarded encoding", async () => {
    // if (a === 6546435456) return a * a * a; return 1 — the unsafe product
    // lives only on the early-return path.
    const cube = op("mul", op("mul", v("a"), v("a")), v("a"))
    const tsir = moduleOf("cube", [{ name: "a" }], [iff(op("eq", v("a"), n(6546435456)), [ret(cube)]), ret(n(1))], [])
    const [noFail] = await solveQueries(tsir, "cube", 3, { timeoutMs: SOLVER_TIMEOUT_MS })
    expect(noFail).toMatchObject({ name: "no-fail", kind: "counterexample" })
  }, SOLVER_TEST_TIMEOUT_MS)
})
