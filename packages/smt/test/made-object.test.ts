import type { TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { RESULT_LOCAL } from "@ts-lean/tsir"
import { describe, expect, it } from "vitest"
import { encodeFunction } from "../src/encode.ts"
import { planQueries } from "../src/plan.ts"
import { replayCounterexample } from "../src/reify.ts"
import type { ReplayRequest, ReplayRun } from "../src/replay-target.ts"
import { solveQueries } from "../src/solve.ts"
import { SOLVER_TEST_TIMEOUT_MS, SOLVER_TIMEOUT_MS } from "./support/solver-bound.ts"

/* T-P6-782, EL-COMP-010 §7: where no call is known that makes the object of a counterexample, the solver is asked for the arguments of its
 * constructor. They are the call to try first. The solver alone confirms nothing: that is the target's run. */

const SP = { file: "a.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const C = "t:a.ts#C"
const OBJ = { k: "ref", decl: C } as unknown as TsirType
const e = (shape: object, type: TsirType = NUM): TsirExpr => ({ ...shape, type, span: SP }) as unknown as TsirExpr
const v = (name: string, type: TsirType = NUM): TsirExpr => e({ k: "var", ref: `l:${name}` }, type)
const lit = (value: number): TsirExpr => (value < 0 ? e({ k: "num", op: "neg", args: [lit(-value)] }) : e({ k: "lit", value }))
const op = (o: string, l: TsirExpr, r: TsirExpr): TsirExpr => e({ k: "num", op: o, args: [l, r] }, ["lt", "le", "gt", "ge", "eq", "ne"].includes(o) ? BOOL : NUM)
const RESULT = e({ k: "var", ref: RESULT_LOCAL })
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as TsirStmt
const when = (cond: TsirExpr, then: TsirStmt[], otherwise: TsirStmt[] = []): TsirStmt => ({ k: "if", cond, then, else: otherwise }) as TsirStmt
const raise = { k: "throw", value: e({ k: "lit", value: "no" }, { k: "str" }) } as unknown as TsirStmt
const made = (n: TsirExpr): TsirStmt => ret(e({ k: "object", decl: C, fields: [{ name: "n", value: n }] }, OBJ))
const N = e({ k: "field", obj: v("self", OBJ), name: "n", optionalChain: false })

const fn = (name: string, params: readonly (readonly [string, TsirType])[], result: TsirType, body: readonly TsirStmt[], specs: { requires?: TsirExpr[]; ensures?: TsirExpr[] } = {}): TsirFunction =>
  ({
    id: `v:a.ts#${name}`, name, exported: true, typeParams: [], params: params.map(([p, type]) => ({ id: `l:${p}`, name: p, type })), result, throws: null,
    effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null, body, span: SP, specs: { requires: specs.requires ?? [], ensures: specs.ensures ?? [] },
  }) as unknown as TsirFunction

/** A class with one field `n`: what its constructor does, and a member that gives `body`, of which `ensures` is claimed. */
const program = (maker: TsirFunction, member: TsirFunction): TsirModule =>
  ({ path: "a.ts", types: [{ k: "record", id: C, name: "C", fields: [{ name: "n", type: NUM, optional: false }], exact: false, span: SP }], functions: [maker, member], constants: [], externals: [], assumptions: [], diagnostics: [] }) as unknown as TsirModule
const constructor = (body: readonly TsirStmt[], requires: TsirExpr[] = []): TsirFunction => fn("C.constructor", [["n", NUM]], OBJ, body, { requires })
const reads = (ensures: TsirExpr): TsirFunction => fn("C.value", [["self", OBJ]], NUM, [ret(N)], { ensures: [ensures] })

/** What is asked of the target for a claim about `member`, where the program gives an object only with the arguments that the solver names. */
async function asked(tsir: TsirModule, member: string, run: (from: readonly unknown[], args: readonly unknown[]) => unknown, refine = 1, canMake?: () => boolean) {
  const requests: ReplayRequest[] = []
  const replay = async (request: ReplayRequest): Promise<ReplayRun> => {
    requests.push(request)
    const ts = request.from === undefined ? ({ k: "unmade", reason: "no call is known" } as const) : ({ k: "returned", value: run(request.from, request.args) } as const)
    return { ts, lean: { k: "skipped", reason: "none here" }, request: null, faults: [] }
  }
  // The first counterexample is one of the fields, which no known call makes.
  const [spec] = await solveQueries(tsir, member, 1, { timeoutMs: SOLVER_TIMEOUT_MS })
  if (spec?.kind !== "counterexample") throw new Error(`expected a counterexample, got ${JSON.stringify(spec)}`)
  const cex = { model: spec.model, depth: spec.depth, query: "spec" as const, exact: spec.exact }
  const evidence = await replayCounterexample("a.ts", tsir, member, cex, { target: { replay, ...(canMake === undefined ? {} : { canMake }) }, refine, timeoutMs: SOLVER_TIMEOUT_MS })
  return { evidence, from: requests.flatMap((request) => (request.from === undefined ? [] : [request.from[0] as number])), requests }
}

describe("the arguments of the constructor (T-P6-782)", () => {
  it("a field that the constructor computes: the solver names arguments that give it", async () => {
    // n > 0 ? n : -n, and the claim is that it is not 7.
    const tsir = program(constructor([when(op("gt", v("n"), lit(0)), [made(v("n"))], [made(op("sub", lit(0), v("n")))])]), reads(op("ne", RESULT, lit(7))))
    const { evidence, from } = await asked(tsir, "C.value", ([n]) => Math.abs(n as number))
    expect(evidence.confirmed).toBe(true)
    expect(from.map(Math.abs)).toEqual([7])
  }, SOLVER_TEST_TIMEOUT_MS)

  it("`Math.abs` of an argument", async () => {
    const abs = e({ k: "libCall", model: "lib:es/test#Math.abs", form: "Math.abs", receiver: null, args: [v("n")] })
    const { evidence, from } = await asked(program(constructor([made(abs)]), reads(op("gt", RESULT, lit(0)))), "C.value", ([n]) => Math.abs(n as number))
    expect(evidence.confirmed).toBe(true)
    expect(from).toHaveLength(1)
    expect(Math.abs(from[0]!) > 0).toBe(false)
  }, SOLVER_TEST_TIMEOUT_MS)

  it("arguments for which it throws make no object", async () => {
    const tsir = program(constructor([when(op("lt", v("n"), lit(10)), [raise]), made(op("sub", v("n"), lit(10)))]), reads(op("ne", RESULT, lit(0))))
    expect((await asked(tsir, "C.value", ([n]) => (n as number) - 10)).from).toEqual([10])
    const never = program(constructor([when(op("lt", v("n"), lit(10)), [raise]), made(v("n"))]), reads(op("ge", RESULT, lit(10))))
    // NaN is not below 10.
    for (const n of (await asked(never, "C.value", ([n]) => n, 3)).from) expect(n).toBeNaN()
  }, SOLVER_TEST_TIMEOUT_MS)

  it("a fraction that the constructor compares with a number is named too, though the model says nothing certain of that", async () => {
    const between = e({ k: "logic", op: "and", l: op("gt", RESULT, lit(10)), r: op("lt", RESULT, lit(11)) }, BOOL)
    const tsir = program(constructor([when(op("ge", v("n"), lit(10)), [made(v("n"))], [raise])]), reads(e({ k: "not", arg: between }, BOOL)))
    const { evidence, from } = await asked(tsir, "C.value", ([n]) => n, 3)
    expect(evidence.confirmed).toBe(true)
    expect([from.at(-1)! > 10, from.at(-1)! < 11]).toEqual([true, true])
  }, SOLVER_TEST_TIMEOUT_MS)

  it("where the program does not confirm a fraction for the constructor, the usual fractions are tried in its place", async () => {
    const floor = e({ k: "libCall", model: "lib:es/test#Math.floor", form: "Math.floor", receiver: null, args: [v("n")] })
    const tsir = program(constructor([when(op("eq", floor, v("n")), [raise]), when(op("gt", v("n"), lit(10)), [made(lit(1))], [raise])]), reads(op("ne", RESULT, lit(1))))
    const { from } = await asked(tsir, "C.value", () => 2)
    expect(from[0]).toBeGreaterThan(10)
    expect(from).toEqual(expect.arrayContaining([0.5, -0.5]))
  }, SOLVER_TEST_TIMEOUT_MS)

  it("arguments that its `requires` forbids are not named", async () => {
    const tsir = program(constructor([made(op("add", v("n"), lit(1)))], [op("ge", v("n"), lit(5))]), reads(op("ge", RESULT, lit(7))))
    expect((await asked(tsir, "C.value", ([n]) => (n as number) + 1)).from).toEqual([5])
  }, SOLVER_TEST_TIMEOUT_MS)

  it("a parameter of the member with the name of one of the constructor is another input", async () => {
    const member = fn("C.plus", [["self", OBJ], ["n", NUM]], NUM, [ret(op("add", N, v("n")))], { requires: [op("eq", v("n"), lit(3))], ensures: [op("ne", RESULT, lit(10))] })
    const { from, requests, evidence } = await asked(program(constructor([made(op("sub", v("n"), lit(1)))]), member), "C.plus", ([n], [, more]) => (n as number) - 1 + (more as number))
    expect(evidence.confirmed).toBe(true)
    expect([from, requests.at(-1)!.args]).toEqual([[8], [{ n: 7 }, 3]])
  }, SOLVER_TEST_TIMEOUT_MS)

  it("nothing is asked of a constructor that the encoder cannot read, and the answer stays", async () => {
    const tsir = program(constructor([made(e({ k: "call", callee: "v:a.ts#other", args: [v("n")] }))]), reads(op("gt", RESULT, lit(0))))
    const { evidence, from } = await asked(tsir, "C.value", () => 0)
    expect(from).toEqual([])
    expect(evidence).toMatchObject({ confirmed: false })
  }, SOLVER_TEST_TIMEOUT_MS)

  it("nothing is asked of a constructor that nobody can call, and the answer is the one of before", async () => {
    const tsir = program(constructor([made(v("n"))]), reads(op("gt", RESULT, lit(0))))
    const { evidence, from } = await asked(tsir, "C.value", ([n]) => n, 1, () => false)
    expect(from).toEqual([])
    expect(evidence.confirmed).toBe(false)
    expect((await asked(tsir, "C.value", ([n]) => n, 1, () => true)).evidence.confirmed).toBe(true)
  }, SOLVER_TEST_TIMEOUT_MS)

  it("the queries that a verdict stands on do not change: they know nothing of the constructor", () => {
    const tsir = program(constructor([made(v("n"))]), reads(op("gt", RESULT, lit(0))))
    const text = JSON.stringify(planQueries(tsir, "C.value", 1))
    expect(text).not.toContain("l:new")
    expect(JSON.stringify(planQueries(tsir, "C.value", 1, undefined, tsir.functions[0]))).toContain("l:new")
    // An object literal and a `throw` are outside the encoded subset there, as before.
    expect(encodeFunction(tsir, "C.constructor", 1).unsupported).toContain("object literal expression")
    const throwing = program(constructor([made(v("n"))]), fn("C.value", [["self", OBJ]], NUM, [when(op("lt", N, lit(0)), [raise]), ret(N)], { ensures: [op("ge", RESULT, lit(0))] }))
    for (const maker of [undefined, throwing.functions[0]]) expect(planQueries(throwing, "C.value", 1, undefined, maker).map(({ unsupported }) => unsupported)).toEqual([["throw statement"], ["throw statement"]])
  })
})
