// T-PS-15: precision follow-ups of the T-PS-10/12/11 review. Each shape was
// `unconfirmed` or `unknown` although a sharper encoding answers it; every
// expectation below is checked against Node (the comment gives the real
// value). Soundness stays the gate: BOUNDED only where Node agrees on every
// input, REFUTED only through a confirming replay.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { RESULT_LOCAL } from "@ts-lean/tsir"
import { FORM_IDS } from "@ts-lean/tsir/builtins"
import type { FormId } from "@ts-lean/tsir/builtins"
import { inputClass, reifyInputs, replayCounterexample } from "../src/reify.ts"
import type { ReplayTarget } from "../src/replay-target.ts"
import { solveQueries } from "../src/solve.ts"
import { inProcessTarget } from "./support/in-process-target.ts"

const target = inProcessTarget()

const SP = { file: "index.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const STR: TsirType = { k: "str" }
const P_REF: TsirType = { k: "ref", decl: "t:index.ts#P" } as TsirType
const v = (name: string, type: TsirType = NUM): TsirExpr => ({ k: "var", ref: `l:${name}`, type, span: SP }) as unknown as TsirExpr
const lit = (value: number | string): TsirExpr => ({ k: "lit", value, type: typeof value === "number" ? NUM : STR, span: SP }) as unknown as TsirExpr
const neg = (value: number): TsirExpr => ({ k: "num", op: "neg", args: [lit(value)], type: NUM, span: SP }) as unknown as TsirExpr
const op = (o: string, ...args: TsirExpr[]): TsirExpr => ({ k: "num", op: o, args, type: ["lt", "le", "gt", "ge", "eq", "ne"].includes(o) ? BOOL : NUM, span: SP }) as unknown as TsirExpr
const and = (...xs: TsirExpr[]): TsirExpr => xs.reduce((l, r) => ({ k: "logic", op: "and", l, r, type: BOOL, span: SP }) as unknown as TsirExpr)
const or = (l: TsirExpr, r: TsirExpr): TsirExpr => ({ k: "logic", op: "or", l, r, type: BOOL, span: SP }) as unknown as TsirExpr
const not = (arg: TsirExpr): TsirExpr => ({ k: "not", arg, type: BOOL, span: SP }) as unknown as TsirExpr
const field = (obj: TsirExpr, name: string, type: TsirType = NUM): TsirExpr => ({ k: "field", obj, name, optionalChain: false, type, span: SP }) as unknown as TsirExpr
const strEq = (l: TsirExpr, r: TsirExpr): TsirExpr => ({ k: "eq", l, r, negate: false, type: BOOL, span: SP }) as unknown as TsirExpr
/** A `Math.<member>` libCall as the front records it: the form is the call's `FormId` (`FORM_IDS`), null for none (T-RUN-05). */
const mathForm = (member: string): FormId | null => FORM_IDS.find((f) => f === `Math.${member}`) ?? null
const math = (member: string, arg: TsirExpr): TsirExpr => ({ k: "libCall", model: `lib:es/Math#${member}`, form: mathForm(member), receiver: null, args: [arg], type: NUM, span: SP })
const R = { k: "var", ref: RESULT_LOCAL, type: NUM, span: SP } as unknown as TsirExpr
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as TsirStmt
const iff = (cond: TsirExpr, then: TsirStmt[]): TsirStmt => ({ k: "if", cond, then, else: [] }) as TsirStmt
const earlyMinusOne = (cond: TsirExpr): TsirStmt[] => [iff(cond, [ret(neg(1))]), ret(lit(1))]

const P_DECL = { k: "record", id: "t:index.ts#P", name: "P", exact: false, fields: [
  { name: "x", type: NUM, optional: false },
  { name: "s", type: STR, optional: false },
  { name: "f", type: BOOL, optional: false },
  { name: "xs", type: { k: "array", elem: NUM, readonly: true }, optional: false },
] } as unknown as TsirTypeDecl
const Q_DECL = { k: "record", id: "t:index.ts#Q", name: "Q", exact: false, fields: [{ name: "inner", type: P_REF, optional: false }, { name: "y", type: NUM, optional: false }] } as unknown as TsirTypeDecl

interface Param { readonly name: string; readonly type?: TsirType }

function moduleOf(name: string, params: readonly Param[], body: readonly TsirStmt[], ensures: readonly TsirExpr[], requires: readonly TsirExpr[] = []): TsirModule {
  return {
    path: "index.ts",
    types: [P_DECL, Q_DECL],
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

const tempDirs: string[] = []
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function moduleFile(source: string): string {
  const dir = mkdtempSync(join(tmpdir(), "tslean-precision-"))
  tempDirs.push(dir)
  writeFileSync(join(dir, "index.ts"), source)
  return join(dir, "index.ts")
}

async function specOf(tsir: TsirModule): Promise<Awaited<ReturnType<typeof solveQueries>>[number] | undefined> {
  return (await solveQueries(tsir, tsir.functions[0]!.name, 3, { timeoutMs: 60_000 })).find((q) => q.name === "spec")
}

const nonNaN = (x: string): TsirExpr => op("eq", v(x), v(x))

describe("order duality over fractions (item 1)", () => {
  it("!(a < b) && !(a >= b) is unreachable for non-NaN operands: BOUNDED (was a havoc model a = -0.5, b = 8855)", async () => {
    // Node: for every non-NaN a, b exactly one of a < b, a >= b holds.
    const tsir = moduleOf("notLtControl", [{ name: "a" }, { name: "b" }], earlyMinusOne(and(not(op("lt", v("a"), v("b"))), not(op("ge", v("a"), v("b"))))), [op("gt", R, lit(0))], [and(nonNaN("a"), nonNaN("b"))])
    expect(await specOf(tsir)).toMatchObject({ kind: "bounded" })
  }, 120_000)

  it("a <= b && b <= a && a !== b is unreachable: BOUNDED (antisymmetry of a fraction against a number)", async () => {
    const tsir = moduleOf("eqLe", [{ name: "a" }, { name: "b" }], earlyMinusOne(and(op("le", v("a"), v("b")), op("le", v("b"), v("a")), op("ne", v("a"), v("b")))), [op("gt", R, lit(0))])
    expect(await specOf(tsir)).toMatchObject({ kind: "bounded" })
  }, 120_000)

  it("x <= x holds for every non-NaN x, fractions included (no inconsistency from equal operands): BOUNDED", async () => {
    const tsir = moduleOf("leSelf", [{ name: "x" }], earlyMinusOne(not(op("le", v("x"), v("x")))), [op("gt", R, lit(0))], [nonNaN("x")])
    expect(await specOf(tsir)).toMatchObject({ kind: "bounded" })
  }, 120_000)

  it("the NaN rows stay exact: without the requires, !(a < b) && !(a >= b) is an exact counterexample", async () => {
    // Node: notLt(NaN, 0) === -1.
    const tsir = moduleOf("notLt", [{ name: "a" }, { name: "b" }], earlyMinusOne(and(not(op("lt", v("a"), v("b"))), not(op("ge", v("a"), v("b"))))), [op("gt", R, lit(0))])
    expect(await specOf(tsir)).toMatchObject({ kind: "counterexample", exact: true })
  }, 120_000)

  it("a real order bug over fractions is still found: 0 < a && a < 1 is a havoc counterexample", async () => {
    // Node: unit(0.5) === -1.
    const tsir = moduleOf("unit", [{ name: "a" }], earlyMinusOne(and(op("lt", lit(0), v("a")), op("lt", v("a"), lit(1)))), [op("gt", R, lit(0))])
    expect(await specOf(tsir)).toMatchObject({ kind: "counterexample", exact: false })
  }, 120_000)
})

describe("record inputs are decoded for replay (item 2)", () => {
  const tsir = moduleOf("rec", [{ name: "p", type: P_REF }, { name: "q", type: { k: "ref", decl: "t:index.ts#Q" } as TsirType }], [ret(lit(1))], [])
  const fn = tsir.functions[0]!

  it("decodes a record datatype value into a plain object with its declared fields (nested records, arrays, strings)", () => {
    const model = `(define-fun |v:l:p| () |rec:t:index.ts#P|
  (|mk:t:index.ts#P| (jsInt (- 3)) (seq.++ (seq.unit #x0068) (seq.unit #x0069)) true (seq.unit (jsInt 7))))
(define-fun |v:l:q| () |rec:t:index.ts#Q|
  (|mk:t:index.ts#Q| (|mk:t:index.ts#P| jsNaN (as seq.empty (Seq (_ BitVec 16))) false (as seq.empty (Seq JsNum))) (jsFrac 0 (/ 1.0 4.0))))`
    const inputs = reifyInputs(model, fn, [0.5, 1.5], tsir)
    expect(inputs.args).toEqual([{ x: -3, s: "hi", f: true, xs: [7] }, { inner: { x: Number.NaN, s: "", f: false, xs: [] }, y: 0.5 }])
    expect(inputs.fractions).toHaveLength(1)
  })

  it("an unbound record parameter gets the record of its fields' defaults", () => {
    const inputs = reifyInputs("", fn, [0.5], tsir)
    expect(inputs.args).toEqual([{ x: 0, s: "", f: false, xs: [] }, { inner: { x: 0, s: "", f: false, xs: [] }, y: 0 }])
    expect(inputs.defaulted).toEqual(["p", "q"])
  })

  it("a value of the wrong constructor or arity is an encoder bug, never defaulted", () => {
    expect(() => reifyInputs("(define-fun |v:l:p| () |rec:t:index.ts#P| (|mk:t:index.ts#Q| (jsInt 1) (jsInt 2)))", fn, [0.5], tsir)).toThrow(/is not a P record/)
    expect(() => reifyInputs("(define-fun |v:l:p| () |rec:t:index.ts#P| (|mk:t:index.ts#P| (jsInt 1)))", fn, [0.5], tsir)).toThrow(/declares 4/)
  })

  it("recField(p, q) with p.x === q.y is REFUTED by replay (was 'model sort for ref is not decodable')", async () => {
    // Node: recField({ x: 0, … }, { inner: …, y: 0 }) === -1.
    const body = earlyMinusOne(op("eq", field(v("p", P_REF), "x"), field(v("q", { k: "ref", decl: "t:index.ts#Q" } as TsirType), "y")))
    const recField = moduleOf("recField", [{ name: "p", type: P_REF }, { name: "q", type: { k: "ref", decl: "t:index.ts#Q" } as TsirType }], body, [op("gt", R, lit(0))])
    const result = await specOf(recField)
    expect(result).toMatchObject({ kind: "counterexample", exact: true })
    if (result?.kind !== "counterexample") return
    const path = moduleFile("interface P { readonly x: number; readonly s: string; readonly f: boolean; readonly xs: readonly number[] }\ninterface Q { readonly inner: P; readonly y: number }\nexport function recField(p: P, q: Q): number {\n  if (p.x === q.y) return -1\n  return 1\n}\n")
    const evidence = await replayCounterexample(path, recField, "recField", { model: result.model, depth: result.depth, query: "spec", exact: true }, { target })
    expect(evidence.confirmed).toBe(true)
    expect(evidence.replay.detail).toBe(-1)
    const [p, q] = evidence.args as [{ x: number }, { y: number }]
    expect(p.x).toBe(q.y)
  }, 120_000)

  it("a record's string and boolean fields constrain the counterexample (Node: recMixed({ x: 4, s: 'hi', f: true, xs: [0, 0] }) === -1)", async () => {
    const p = v("p", P_REF)
    const cond = and(field(p, "f", BOOL), strEq(field(p, "s", STR), lit("hi")), op("eq", field(field(p, "xs", { k: "array", elem: NUM, readonly: true } as TsirType), "length"), lit(2)), op("gt", field(p, "x"), lit(3)))
    const recMixed = moduleOf("recMixed", [{ name: "p", type: P_REF }], earlyMinusOne(cond), [op("gt", R, lit(0))])
    const result = await specOf(recMixed)
    expect(result).toMatchObject({ kind: "counterexample", exact: true })
    if (result?.kind !== "counterexample") return
    const path = moduleFile("interface P { readonly x: number; readonly s: string; readonly f: boolean; readonly xs: readonly number[] }\nexport function recMixed(p: P): number {\n  if (p.f && p.s === \"hi\" && p.xs.length === 2 && p.x > 3) return -1\n  return 1\n}\n")
    const evidence = await replayCounterexample(path, recMixed, "recMixed", { model: result.model, depth: result.depth, query: "spec", exact: true }, { target })
    expect(evidence.confirmed).toBe(true)
    expect(evidence.args[0]).toMatchObject({ s: "hi", f: true })
  }, 120_000)

  it("an unsafe integer in a read number field makes the model non-exact (replay cannot decode 2^53 + 1)", async () => {
    // p.x > 2^53 is satisfiable only by unsafe integers and Infinity; with
    // p.x - p.x === 0 (Node: false for ±Infinity and NaN) only unsafe ones.
    const px = field(v("p", P_REF), "x")
    const tsir = moduleOf("unsafeField", [{ name: "p", type: P_REF }], earlyMinusOne(op("gt", px, lit(9007199254740991))), [op("gt", R, lit(0))], [op("eq", op("sub", px, px), lit(0))])
    expect(await specOf(tsir)).toMatchObject({ kind: "counterexample", exact: false })
  }, 120_000)
})

describe("Math.floor / ceil / trunc / round of one number (item 4)", () => {
  const x = v("x")
  it("Math.floor(x) <= x for every non-NaN x: BOUNDED (was unknown: library call)", async () => {
    expect(await specOf(moduleOf("floorOk", [{ name: "x" }], [ret(math("floor", x))], [op("le", R, x)], [nonNaN("x")]))).toMatchObject({ kind: "bounded" })
  }, 120_000)
  it("Math.ceil(x) >= x for every non-NaN x: BOUNDED", async () => {
    expect(await specOf(moduleOf("ceilOk", [{ name: "x" }], [ret(math("ceil", x))], [op("ge", R, x)], [nonNaN("x")]))).toMatchObject({ kind: "bounded" })
  }, 120_000)
  it("|Math.trunc(x)| <= |x|: trunc(x) <= x for x >= 0 and >= x for x < 0: BOUNDED", async () => {
    const r = R
    const ens = or(and(op("ge", x, lit(0)), op("le", r, x)), and(op("lt", x, lit(0)), op("ge", r, x)))
    expect(await specOf(moduleOf("truncOk", [{ name: "x" }], [ret(math("trunc", x))], [ens], [nonNaN("x")]))).toMatchObject({ kind: "bounded" })
  }, 120_000)
  it("Math.floor(x) <= x without the requires: exact counterexample x = NaN (Node: NaN <= NaN is false)", async () => {
    const result = await specOf(moduleOf("floorNaN", [{ name: "x" }], [ret(math("floor", x))], [op("le", R, x)]))
    expect(result).toMatchObject({ kind: "counterexample", exact: true })
    if (result?.kind === "counterexample") expect(result.model).toMatch(/\|v:l:x\| \(\) JsNum\s+jsNaN/)
  }, 120_000)
  it("Math.floor(x) >= x is refuted on a fraction (Node: Math.floor(0.5) === 0 < 0.5), through replay", async () => {
    const tsir = moduleOf("floorBug", [{ name: "x" }], [ret(math("floor", x))], [op("ge", R, x)], [nonNaN("x")])
    const result = await specOf(tsir)
    expect(result).toMatchObject({ kind: "counterexample", exact: false })
    if (result?.kind !== "counterexample") return
    const path = moduleFile("export function floorBug(x: number): number {\n  return Math.floor(x)\n}\n")
    const evidence = await replayCounterexample(path, tsir, "floorBug", { model: result.model, depth: result.depth, query: "spec", exact: false }, { target })
    expect(evidence.confirmed).toBe(true)
    const [given] = evidence.args as [number]
    expect(Number.isInteger(given)).toBe(false)
    expect(Math.floor(given)).toBeLessThan(given)
  }, 120_000)
  it("Math.round(x) !== 3 is an exact counterexample x = 3; a fraction result is a safe integer (no-fail on a requires-finite x)", async () => {
    expect(await specOf(moduleOf("roundBug", [{ name: "x" }], [ret(math("round", x))], [op("ne", R, lit(3))]))).toMatchObject({ kind: "counterexample", exact: true })
    // Math.round(x) for a safe-integer or fractional x is a safe integer.
    const safe = and(op("le", neg(9007199254740991), x), op("le", x, lit(9007199254740991)))
    const noFail = (await solveQueries(moduleOf("roundSafe", [{ name: "x" }], [ret(math("round", x))], [], [safe]), "roundSafe", 3, { timeoutMs: 60_000 })).find((q) => q.name === "no-fail")
    expect(noFail).toMatchObject({ kind: "bounded" })
  }, 120_000)
  it("Math.floor on a non-number or with another arity stays unsupported", async () => {
    // Two arguments: no form accepts the call, so the front records `form: null`.
    const two: TsirExpr = { k: "libCall", model: "lib:es/Math#floor", form: null, receiver: null, args: [x, x], type: NUM, span: SP }
    expect(await specOf(moduleOf("floor2", [{ name: "x" }], [ret(two)], [op("le", R, x)]))).toMatchObject({ kind: "unknown" })
  }, 120_000)
  it("Math.abs(x) is x or its negation, never negative and never -0, exact on a fraction (T-P6-782)", async () => {
    const abs = math("abs", x)
    const neg: TsirExpr = { k: "num", op: "neg", args: [x], type: NUM, span: SP }
    const same = or(and(op("ge", x, lit(0)), op("eq", R, x)), and(op("lt", x, lit(0)), op("eq", R, neg)))
    // 1 / r tells the two zeros apart.
    const above = or(op("gt", R, lit(0)), op("gt", op("div", lit(1), R), lit(0)))
    for (const claim of [op("ge", R, lit(0)), same, above]) expect(await specOf(moduleOf("absX", [{ name: "x" }], [ret(abs)], [claim], [nonNaN("x")]))).toMatchObject({ kind: "bounded" })
  }, 120_000)
  it("an answer that stands on Math.abs of a fraction is exact, one that stands on a rounding is not (T-P6-782)", async () => {
    const half: TsirExpr = { k: "lit", value: 0.5, type: NUM, span: SP }
    // `Math.abs(0.5) === x` for x = 1, and `Math.floor(x) === x`, which only a fraction breaks. A fraction is no integer, so no `===` is the failure.
    expect(await specOf(moduleOf("absHalf", [{ name: "x" }], [ret(math("abs", half))], [op("eq", R, x)], [op("eq", x, lit(1))]))).toMatchObject({ kind: "counterexample", exact: true })
    expect(await specOf(moduleOf("floorSame", [{ name: "x" }], [ret(math("floor", x))], [op("eq", R, x)], [nonNaN("x")]))).toMatchObject({ kind: "counterexample", exact: false })
  }, 120_000)
  it("a claim about Math.abs(x) that only NaN breaks, and one that only -0 breaks: the counterexample is that number, and Node confirms it (T-P6-782)", async () => {
    // `Math.abs(x) >= 0`, and `Math.abs(x) !== 0 || 1 / x > 0`.
    const rows = [["absNaN", op("ge", R, lit(0)), NaN], ["absZero", or(op("ne", R, lit(0)), op("gt", op("div", lit(1), x), lit(0))), -0]] as const
    for (const [name, claim, only] of rows) {
      const tsir = moduleOf(name, [{ name: "x" }], [ret(math("abs", x))], [claim])
      const result = await specOf(tsir)
      expect(result, name).toMatchObject({ kind: "counterexample", exact: true })
      if (result?.kind !== "counterexample") return
      const path = moduleFile(`export function ${name}(x: number): number {\n  return Math.abs(x)\n}\n`)
      const evidence = await replayCounterexample(path, tsir, name, { model: result.model, depth: result.depth, query: "spec", exact: true }, { target })
      expect([evidence.confirmed, evidence.args], name).toEqual([true, [only]])
    }
  }, 120_000)
})

describe("block and re-solve after an unconfirmed havoc model (item 3)", () => {
  // if ((a > 1 && a < 2 && b === 6) || (a > 0 && a < 1 && b === 5)) return -1
  // The forced first model a = 3.5, b = 6 stands in for an over-approximation
  // artifact: Node does not confirm it with the model's magnitude (3.5) nor
  // with a representative (±0.5, 6).
  const a = v("a")
  const b = v("b")
  const band = moduleOf("band", [{ name: "a" }, { name: "b" }], earlyMinusOne(or(
    and(op("gt", a, lit(1)), op("lt", a, lit(2)), op("eq", b, lit(6))),
    and(op("gt", a, lit(0)), op("lt", a, lit(1)), op("eq", b, lit(5))),
  )), [op("gt", R, lit(0))])
  const source = "export function band(a: number, b: number): number {\n  if ((a > 1 && a < 2 && b === 6) || (a > 0 && a < 1 && b === 5)) return -1\n  return 1\n}\n"
  const classA = "(define-fun |v:l:a| () JsNum\n  (jsFrac 3 (/ 1.0 2.0)))\n(define-fun |v:l:b| () JsNum\n  (jsInt 6))"
  const bandJs = (x: number, y: number): number => ((x > 1 && x < 2 && y === 6) || (x > 0 && x < 1 && y === 5) ? -1 : 1)

  it("the class of a model: every bound value fixed, fractions by their exact value (T-PS-17)", () => {
    const fn = band.functions[0]!
    expect(inputClass(classA, fn, band)).toBe("(and (= |v:l:a| (jsFrac 3 (/ 1.0 2.0))) (= |v:l:b| (jsInt 6)))")
    // Unbound parameters are left free; no bound parameter → no class.
    expect(inputClass("(define-fun |v:l:b| () JsNum jsNaN)", fn, band)).toBe("(= |v:l:b| jsNaN)")
    expect(inputClass("", fn, band)).toBeUndefined()
  })

  it("an unconfirmed havoc model is blocked and the query re-solved: the next model confirms (REFUTED, 1 round)", async () => {
    const path = moduleFile(source)
    const evidence = await replayCounterexample(path, band, "band", { model: classA, depth: 3, query: "spec", exact: false }, { target })
    expect(evidence.confirmed).toBe(true)
    expect(evidence.refinements).toBe(1)
    const [x, y] = evidence.args as [number, number]
    expect(bandJs(x, y)).toBe(-1)
    expect(evidence.replay.detail).toBe(-1)
    // The evidence carries the model that confirmed, not the first one.
    expect(evidence.model).not.toBe(classA)
  }, 120_000)

  it("re-solving tries a second fraction magnitude at the same position (T-PS-17; was unsat: every fraction of `a` was blocked)", async () => {
    // Only 0.25 < a < 0.5 reaches -1: outside both representative sets.
    const quarter = moduleOf("quarter", [{ name: "a" }], earlyMinusOne(and(op("gt", a, lit(0.25)), op("lt", a, lit(0.5)))), [op("gt", R, lit(0))])
    const path = moduleFile("export function quarter(a: number): number {\n  if (a > 0.25 && a < 0.5) return -1\n  return 1\n}\n")
    const evidence = await replayCounterexample(path, quarter, "quarter", { model: "(define-fun |v:l:a| () JsNum (jsFrac 3 (/ 1.0 2.0)))", depth: 3, query: "spec", exact: false }, { target })
    expect(evidence.confirmed).toBe(true)
    expect(evidence.refinements).toBe(1)
    const [x] = evidence.args as [number]
    expect(x > 0.25 && x < 0.5).toBe(true)
  }, 120_000)

  it("refine: 0 keeps the first answer, unconfirmed", async () => {
    const path = moduleFile(source)
    const evidence = await replayCounterexample(path, band, "band", { model: classA, depth: 3, query: "spec", exact: false }, { target, refine: 0 })
    expect(evidence.confirmed).toBe(false)
    expect(evidence.refinements).toBeUndefined()
  }, 120_000)

  it("a model that the program may not be able to make confirms nothing, and the next one is tried, also after an exact one (T-P6-647)", async () => {
    const path = moduleFile(source)
    // The first `most` inputs hold a value that nobody makes.
    const unmade = (most: number): ReplayTarget => {
      let asked = 0
      return { replay: async (request) => ((asked += 1) > most ? target.replay(request) : { ts: { k: "unmade", reason: "nobody makes it" }, lean: { k: "skipped", reason: "not replayed: nobody makes it" }, request: null, faults: [] }) }
    }
    for (const exact of [true, false]) {
      const cex = { model: "(define-fun |v:l:a| () JsNum (jsInt 1))", depth: 3, query: "spec", exact } as const
      const confirmed = await replayCounterexample(path, band, "band", cex, { target: unmade(1) })
      expect(confirmed).toMatchObject({ confirmed: true, refinements: 1 })
      const none = await replayCounterexample(path, band, "band", cex, { target: unmade(99), refine: 2 })
      expect(none).toMatchObject({ confirmed: false, refinements: 2, replay: { status: "failed", detail: "nobody makes it" }, lean: { k: "skipped" }, findings: [] })
      expect(none.reason).toBe("not replayed: nobody makes it (2 further model(s) re-solved with the replayed inputs blocked, none confirmed)")
    }
  }, 120_000)

  it("an input that stands in for the model's counts when it confirms and the requires take it, with its own arguments; else nothing is known (T-P6-648)", async () => {
    const path = moduleFile(source)
    const at = (args: readonly unknown[]): ReplayTarget => ({
      replay: async (request) => ({ ...(await target.replay({ ...request, args })), made: [{ at: "a", call: "made()" }], near: { args, reason: "nobody makes that one" } }),
    })
    const cex = { model: "(define-fun |v:l:a| () JsNum (jsInt 9))", depth: 3, query: "spec", exact: true } as const
    const replayed = (args: readonly unknown[], module = band) => replayCounterexample(path, module, "band", cex, { target: at(args), refine: 0 })
    expect(await replayed([1.5, 6])).toMatchObject({ confirmed: true, args: [1.5, 6], made: [{ at: "a", call: "made()" }], replay: { status: "ok", detail: -1 } })
    const none = await replayed([3, 3])
    expect(none).toMatchObject({ confirmed: false, unmade: true, replay: { status: "failed", detail: "nobody makes that one" }, reason: "not replayed: nobody makes that one", args: [9, expect.anything()] })
    expect(none.made).toBeUndefined()
    // The same input, where the requires do not take it.
    const strict = { ...band, functions: band.functions.map((fn) => ({ ...fn, specs: { ...fn.specs!, requires: [op("gt", a, lit(5))] } })) }
    expect(await replayed([1.5, 6], strict)).toMatchObject({ confirmed: false, unmade: true, args: [9, expect.anything()] })
  }, 120_000)

  it("an exact counterexample is never re-solved: its non-confirmation stays an encoder bug", async () => {
    const path = moduleFile(source)
    const evidence = await replayCounterexample(path, band, "band", { model: classA, depth: 3, query: "spec", exact: true }, { target })
    expect(evidence.confirmed).toBe(false)
    expect(evidence.reason).toMatch(/^encoder bug/)
    expect(evidence.refinements).toBeUndefined()
  }, 120_000)

  it("when every other model is blocked the answer stays unconfirmed (never BOUNDED)", async () => {
    // a === 0.5 fixes the only input; a + a is a havoc, so a + a !== 1 has a
    // model, which Node does not confirm (0.5 + 0.5 === 1). Blocking it
    // leaves the query unsat, which says nothing about BOUNDED.
    const only = moduleOf("onlyHalf", [{ name: "a" }], earlyMinusOne(op("ne", op("add", a, a), lit(1))), [op("gt", R, lit(0))], [op("eq", a, lit(0.5))])
    const path = moduleFile("export function onlyHalf(a: number): number {\n  if (a + a !== 1) return -1\n  return 1\n}\n")
    const spec = await specOf(only)
    expect(spec).toMatchObject({ kind: "counterexample", exact: false })
    if (spec?.kind !== "counterexample") return
    const evidence = await replayCounterexample(path, only, "onlyHalf", { model: spec.model, depth: spec.depth, query: "spec", exact: false }, { target })
    expect(evidence.confirmed).toBe(false)
    expect(evidence.reason).toMatch(/havoc over-approximation/)
  }, 120_000)
})
