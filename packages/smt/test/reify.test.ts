import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import type { TsirExpr, TsirFunction, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { RESULT_LOCAL } from "@ts-lean/tsir"
import { runCheck } from "../src/check.ts"
import { recordCtorSymbol } from "../src/names.ts"
import {
  EncoderBug,
  evalEnsures,
  parseModel,
  FRACTION_SETS,
  reifyArgs,
  reifyInputs,
  replayCounterexample,
  symbolForParam,
} from "../src/reify.ts"
import { inProcessTarget } from "./support/in-process-target.ts"
import { SOLVER_TEST_TIMEOUT_MS, SOLVER_TIMEOUT_MS } from "./support/solver-bound.ts"

const target = inProcessTarget()

const tempDirs: string[] = []

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const SCALAR_MODEL = [
  "(define-fun |v:l:input.ts_f_x| () Int",
  "  4)",
  "(define-fun |v:l:input.ts_f_flag| () Bool",
  "  true)",
  '(define-fun |v:l:input.ts_f_name| () String',
  '  "hi")',
].join("\n")

const scalarFn = (params: Array<{ name: string; type: unknown }>): TsirFunction =>
  ({
    id: "v:input.ts#f",
    name: "f",
    exported: true,
    typeParams: [],
    params: params.map((p) => ({ id: `l:input.ts_f_${p.name}`, name: p.name, type: p.type })),
    result: { k: "num" },
    throws: null,
    effects: {},
    ownership: null,
    body: [],
    span: { file: "input.ts", start: 0, end: 0, line: 1, column: 1 },
    specs: null,
  }) as unknown as TsirFunction

const NUM = { k: "num" } as const
const BOOL = { k: "bool" } as const
const STR = { k: "str" } as const

describe("parseModel", () => {
  it("extracts name, sort and value from define-fun bindings", () => {
    const entries = parseModel(SCALAR_MODEL)
    expect(entries.map((e) => e.name)).toEqual(["|v:l:input.ts_f_x|", "|v:l:input.ts_f_flag|", "|v:l:input.ts_f_name|"])
    expect(entries.map((e) => e.sort)).toEqual(["Int", "Bool", "String"])
    expect(entries.map((e) => e.value)).toEqual(["4", "true", '"hi"'])
  })

  it("reads balanced s-expression values (seq literals) atomically", () => {
    const model = '(define-fun xs () (Seq Int)\n  (seq.++ (as seq.empty (Seq Int)) (seq.unit 7)))'
    const entries = parseModel(model)
    expect(entries).toHaveLength(1)
    expect(entries[0]?.value).toBe("(seq.++ (as seq.empty (Seq Int)) (seq.unit 7))")
  })
})

describe("reifyArgs", () => {
  it("decodes scalars into real values in parameter order", () => {
    const fn = scalarFn([
      { name: "x", type: NUM },
      { name: "flag", type: BOOL },
      { name: "name", type: STR },
    ])
    expect(reifyArgs(SCALAR_MODEL, fn)).toEqual([4, true, "hi"])
  })

  it("decodes the encoder's (jsInt N) and Z3's (- N) model shapes", () => {
    const fn = scalarFn([{ name: "x", type: NUM }])
    expect(reifyArgs("(define-fun |v:l:input.ts_f_x| () Int\n  (jsInt 4503599627370496))", fn)).toEqual([4503599627370496])
    expect(reifyArgs("(define-fun |v:l:input.ts_f_x| () Int\n  (- 5))", fn)).toEqual([-5])
  })

  it("decodes bigint as a real BigInt and literal constants by value type", () => {
    const fn = scalarFn([
      { name: "x", type: { k: "bigint" } },
      { name: "tag", type: { k: "lit", value: "fixed" } },
    ])
    const model = '(define-fun |v:l:input.ts_f_x| () Int\n  9)\n(define-fun |v:l:input.ts_f_tag| () String\n  "fixed")'
    const args = reifyArgs(model, fn)
    expect(args[0]).toBe(9n)
    expect(args[1]).toBe("fixed")
  })

  it("decodes the encoder's Seq (_ BitVec 16) strings and Seq JsNum arrays", () => {
    const fn = scalarFn([
      { name: "s", type: STR },
      { name: "xs", type: { k: "array", elem: NUM, readonly: false } },
      { name: "e", type: STR },
    ])
    const model = [
      "(define-fun |v:l:input.ts_f_s| () (Seq (_ BitVec 16))\n  (seq.++ (seq.unit #x0078) (seq.unit #x0079)))",
      "(define-fun |v:l:input.ts_f_xs| () (Seq JsNum)\n  (seq.++ (seq.unit (jsInt (- 7))) (seq.unit jsNaN) (seq.unit jsPosInf)))",
      "(define-fun |v:l:input.ts_f_e| () (Seq (_ BitVec 16))\n  (as seq.empty (Seq (_ BitVec 16))))",
    ].join("\n")
    expect(reifyArgs(model, fn)).toEqual(["xy", [-7, Number.NaN, Number.POSITIVE_INFINITY], ""])
  })

  it("decodes every JsNum constructor: negative ints, NaN, infinities, fraction representatives", () => {
    const fn = scalarFn([
      { name: "a", type: NUM },
      { name: "b", type: NUM },
      { name: "c", type: NUM },
      { name: "d", type: NUM },
      { name: "e", type: NUM },
      { name: "f", type: NUM },
    ])
    const model = [
      "(define-fun |v:l:input.ts_f_a| () JsNum\n  (jsInt (- 1)))",
      "(define-fun |v:l:input.ts_f_b| () JsNum\n  jsNaN)",
      "(define-fun |v:l:input.ts_f_c| () JsNum\n  jsNegInf)",
      "(define-fun |v:l:input.ts_f_d| () JsNum\n  (jsFrac 4 (/ 1.0 4.0)))",
      "(define-fun |v:l:input.ts_f_e| () JsNum\n  (jsFrac (- 3) (/ 3.0 8.0)))",
      "(define-fun |v:l:input.ts_f_f| () JsNum\n  (jsFrac 4 0.25))",
    ].join("\n")
    // A fraction (jsFrac k f) is k + f (T-PS-17): by default the model's own
    // value, 4.25 and -2.625.
    expect(reifyInputs(model, fn)).toEqual({ args: [-1, Number.NaN, Number.NEGATIVE_INFINITY, 4.25, -2.625, 4.25], defaulted: [], fractions: ["d=4.25", "e=-2.625", "f=4.25"] })
    // The representative sets: equal values get equal representatives,
    // distinct ones distinct representatives.
    expect(reifyInputs(model, fn, FRACTION_SETS[0]).args.slice(3)).toEqual([0.5, 1.5, 0.5])
    expect(reifyInputs(model, fn, FRACTION_SETS[1]).args.slice(3)).toEqual([-0.5, -1.5, -0.5])
  })

  it("makes no default of more than 100,000 values: records that hold the next one twice (T-P6-448)", () => {
    const levels = 30
    const chain = {
      path: "input.ts",
      types: Array.from({ length: levels }, (_, i) => {
        const type = i === levels - 1 ? NUM : { k: "ref", decl: `t:input.ts#R${i + 1}` }
        return { k: "record", id: `t:input.ts#R${i}`, name: `R${i}`, exact: true, fields: ["a", "b"].map((name) => ({ name, type, optional: false })) }
      }),
      functions: [], constants: [],
    } as unknown as TsirModule
    const at = (i: number) => scalarFn([{ name: "r", type: { k: "ref", decl: `t:input.ts#R${i}` } as TsirType }])
    expect(() => reifyInputs("", at(0), "model", chain)).toThrow("reify f/r: a value of its type has more than 100000 parts, and replay makes none that large")
    // 16 levels: 2^16 - 1 records and numbers.
    expect(JSON.stringify(reifyInputs("", at(levels - 15), "model", chain).args).match(/[{0]/g)).toHaveLength(2 ** 16 - 1)
  })

  it("gives a parameter absent from the model its type's default and records it", () => {
    const fn = scalarFn([
      { name: "x", type: NUM },
      { name: "missing", type: NUM },
      { name: "s", type: STR },
      { name: "flag", type: BOOL },
    ])
    expect(reifyInputs("(define-fun |v:l:input.ts_f_x| () JsNum\n  (jsInt 3))", fn)).toEqual({ args: [3, 0, "", false], defaulted: ["missing", "s", "flag"], fractions: [] })
  })

  it("a parameter that the model does not bind has the simplest value of its type (T-P6-639)", () => {
    const id = (name: string) => `t:input.ts#${name}` as const
    const ref = (name: string): TsirType => ({ k: "ref", decl: id(name) })
    const field = (name: string, type: TsirType, optional = false) => ({ name, type, optional })
    const lib = (name: string): TsirType => ({ k: "opaque", origin: { k: "lib", name } })
    const FN: TsirType = { k: "fn", params: [], result: NUM, throws: null }
    const option = (some: TsirType, none: "undef" | "null" | "both"): TsirType => ({ k: "option", some, none })
    const module: TsirModule = {
      path: "input.ts", functions: [], constants: [], externals: [], assumptions: [],
      types: [
        { k: "alias", id: id("Name"), name: "Name", target: STR }, { k: "enum", id: id("Mode"), name: "Mode", members: ["on", "off"] },
        { k: "record", id: id("Opt"), name: "Opt", exact: true, fields: [field("a", NUM), field("b", ref("Opt"), true), field("c", FN, true)] },
        { k: "record", id: id("Node"), name: "Node", exact: true, fields: [field("next", ref("Tree"))] },
        { k: "record", id: id("Leaf"), name: "Leaf", exact: true, fields: [field("v", ref("Mode"))] },
        { k: "union", id: id("Tree"), name: "Tree", tagField: "tag", variants: [{ tag: "node", record: id("Node") }, { tag: "leaf", record: id("Leaf") }] },
        { k: "record", id: id("Calls"), name: "Calls", exact: true, fields: [field("f", FN)] },
        { k: "union", id: id("None"), name: "None", tagField: "tag", variants: [{ tag: "calls", record: id("Calls") }, { tag: "node", record: id("Nodes") }] },
        { k: "record", id: id("Nodes"), name: "Nodes", exact: true, fields: [field("next", ref("None"))] },
        { k: "typeofUnion", id: id("Mixed"), name: "Mixed", members: [BOOL, NUM] },
      ],
    }
    const made = (type: TsirType): unknown => reifyInputs("", scalarFn([{ name: "x", type }]), "model", module).args[0]
    expect([{ k: "undef" }, { k: "void" }, { k: "null" }, lib("unknown"), option(NUM, "undef"), option(FN, "undef"), option(NUM, "null"), option(NUM, "both")].map((type) => made(type as TsirType)))
      .toStrictEqual([undefined, undefined, null, undefined, undefined, undefined, null, undefined])
    expect(made({ k: "tuple", elems: [NUM, ref("Name"), ref("Mixed")], readonly: true })).toStrictEqual([0, "", false])
    expect(made({ k: "map", key: STR, value: NUM, plain: true })).toStrictEqual({})
    expect([made({ k: "map", key: STR, value: NUM }), made({ k: "set", elem: STR }), made(lib("es/Date"))]).toStrictEqual([new Map(), new Set(), new Date(0)])
    // A field that can be left out is left out; a union has the first variant that has an end.
    expect([made(ref("Opt")), made(ref("Tree"))]).toStrictEqual([{ a: 0 }, { v: "on", tag: "leaf" }])
    expect(made({ k: "tuple", elems: [ref("Tree"), ref("Tree")], readonly: true })).toStrictEqual([{ v: "on", tag: "leaf" }, { v: "on", tag: "leaf" }])
    const refused = (type: TsirType) => () => made(type)
    expect(refused(ref("None"))).toThrow("reify f/x.f: a function, and replay makes none")
    expect(refused(ref("Nodes"))).toThrow("reify f/x.next.f: a function, and replay makes none")
    expect(refused(lib("es/RegExp"))).toThrow("reify f/x: a value of the type `RegExp`, which ts-lean does not know, and replay makes none")
    expect(refused({ k: "opaque", origin: { k: "package", pkg: "p", module: "m", export: "Thing" } })).toThrow("a value of the type `Thing`, which ts-lean does not know")
    expect(refused({ k: "lib", model: "pkg:effect/Effect#type" as never, args: [] })).toThrow("a value of the library type `pkg:effect/Effect#type`, and replay makes none")
    expect(refused({ k: "lib", model: "lib:ts/__type#type" as never, args: [] })).toThrow("a value of the type `{}`, and replay makes none")
    expect(refused(ref("Elsewhere"))).toThrow("reify f/x: a value of a type that the module does not declare, and replay makes none")
    expect(refused(ref("Elsewhere"))).not.toThrow(EncoderBug)
  })

  it("makes a variant with the tag its record leaves out, read from the model, nested and by default (T-P6-352)", () => {
    const id = (name: string) => `t:input.ts#${name}` as const
    const ref = (name: string): TsirType => ({ k: "ref", decl: id(name) })
    const record = (name: string, ...fields: (readonly [string, TsirType])[]): TsirTypeDecl => ({ k: "record", id: id(name), name, exact: true, fields: fields.map(([n, type]) => ({ name: n, type, optional: false })) })
    const module: TsirModule = {
      path: "input.ts", functions: [], constants: [], externals: [], assumptions: [],
      types: [
        record("A", ["v", NUM]), record("No", ["a", ref("A")]), record("Plain", ["v", NUM]), { k: "record", id: id("Own"), name: "Own", exact: true, fields: [{ name: "v", type: NUM, optional: false }], constants: [{ name: "type", value: "own" }] },
        { k: "union", id: id("U"), name: "U", tagField: "_tag", variants: [{ tag: "A", record: id("A") }] },
        { k: "union", id: id("R"), name: "R", tagField: "ok", variants: [{ tag: false, record: id("No") }] },
        // The record leaves out two properties: a value has both.
        { k: "union", id: id("S"), name: "S", tagField: "kind", variants: [{ tag: "no", record: id("No") }] },
      ],
    }
    const fn = scalarFn([{ name: "x", type: ref("No") }, { name: "xs", type: { k: "array", elem: ref("A"), readonly: true } }, { name: "plain", type: ref("Plain") }, { name: "missing", type: ref("No") }, { name: "own", type: ref("Own") }])
    const a = (n: number) => `(${recordCtorSymbol(id("A"))} (jsInt ${n}))`
    const bound = (name: string, sort: string, value: string) => `(define-fun |v:l:input.ts_f_${name}| () ${sort}\n  ${value})`
    const model = [bound("x", "R", `(${recordCtorSymbol(id("No"))} ${a(1)})`), bound("xs", "(Seq R)", `(seq.unit ${a(2)})`), bound("plain", "R", `(${recordCtorSymbol(id("Plain"))} (jsInt 3))`)].join("\n")
    expect(reifyArgs(model, fn, module)).toEqual([{ ok: false, kind: "no", a: { _tag: "A", v: 1 } }, [{ _tag: "A", v: 2 }], { v: 3 }, { ok: false, kind: "no", a: { _tag: "A", v: 0 } }, { type: "own", v: 0 }])
  })

  it("never defaults a parameter that is present with an undecodable value", () => {
    const fn = scalarFn([{ name: "x", type: NUM }])
    expect(() => reifyArgs("(define-fun |v:l:input.ts_f_x| () JsNum\n  (seq.unit jsNaN))", fn)).toThrow(EncoderBug)
  })

  it("accepts an unsafe integer binary64 represents and refuses one it does not", () => {
    const fn = scalarFn([{ name: "x", type: NUM }])
    expect(reifyArgs("(define-fun |v:l:input.ts_f_x| () Int\n  2305843009213693952)", fn)).toEqual([2 ** 61])
    expect(() => reifyArgs("(define-fun |v:l:input.ts_f_x| () Int\n  2305843009213693953)", fn)).toThrow(EncoderBug)
  })

  it("refuses a model value the parameter's literal type cannot hold", () => {
    const fn = scalarFn([{ name: "one", type: { k: "lit", value: 1 } }])
    expect(() => reifyArgs("(define-fun |v:l:input.ts_f_one| () JsNum\n  jsNaN)", fn)).toThrow(/literal type 1 cannot hold/)
    // `-0 === 0`, so -0 is a value of the type `0`, and of no other.
    const zero = scalarFn([{ name: "one", type: { k: "lit", value: 0 } }])
    expect(reifyArgs("(define-fun |v:l:input.ts_f_one| () JsNum\n  jsNegZero)", zero)).toEqual([-0])
    expect(() => reifyArgs("(define-fun |v:l:input.ts_f_one| () JsNum\n  jsNegZero)", fn)).toThrow(/literal type 1 cannot hold/)
    expect(reifyArgs("(define-fun |v:l:input.ts_f_one| () JsNum\n  (jsInt 1))", fn)).toEqual([1])
  })

  it("builds the encoder's quoted symbol for a parameter (T-PS-16: `/` is escaped, `:` `#` `.` kept)", () => {
    expect(symbolForParam({ id: "l:input.ts#f/x", name: "x", type: NUM })).toBe("|v:l:input.ts#f%002Fx|")
    // The old mapping spelled these three alike (`l_x_2`).
    const spelled = (["l:x#2", "l:x_2", "l:x:2"] as const).map((id) => symbolForParam({ id, name: "x", type: NUM }))
    expect(new Set(spelled).size).toBe(3)
  })
})

describe("evalEnsures", () => {
  const bindings = new Map<string, unknown>([
    ["l:x", 4],
    [RESULT_LOCAL, 3],
  ])

  it("evaluates num relations over replayed bindings", () => {
    const lt: TsirExpr = { k: "num", op: "lt", args: [resultVar(), numVar("x")], type: BOOL, span: SPAN } as unknown as TsirExpr
    expect(evalEnsures(lt, bindings)).toBe(true)
    const ge: TsirExpr = { k: "num", op: "ge", args: [resultVar(), numVar("x")], type: BOOL, span: SPAN } as unknown as TsirExpr
    expect(evalEnsures(ge, bindings)).toBe(false)
  })

  it("evaluates strict equality with negation", () => {
    const eq: TsirExpr = { k: "eq", strict: true, negate: false, l: resultVar(), r: lit(3), type: BOOL, span: SPAN } as unknown as TsirExpr
    expect(evalEnsures(eq, bindings)).toBe(true)
    const ne: TsirExpr = { k: "eq", strict: true, negate: true, l: resultVar(), r: lit(3), type: BOOL, span: SPAN } as unknown as TsirExpr
    expect(evalEnsures(ne, bindings)).toBe(false)
  })

  it("throws EncoderBug for kinds outside the v0 evaluator", () => {
    const call: TsirExpr = { k: "call", callee: "v:x#g", args: [], type: BOOL, span: SPAN } as unknown as TsirExpr
    expect(() => evalEnsures(call, bindings)).toThrow(EncoderBug)
  })

  it("throws EncoderBug for an unknown binding", () => {
    const bad: TsirExpr = { k: "var", ref: "l:nope", type: BOOL, span: SPAN } as unknown as TsirExpr
    expect(() => evalEnsures(bad, bindings)).toThrow(EncoderBug)
  })
})

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
function numVar(name: string): TsirExpr {
  return { k: "var", ref: `l:${name}`, type: { k: "num" }, span: SPAN } as unknown as TsirExpr
}
function resultVar(): TsirExpr {
  return { k: "var", ref: RESULT_LOCAL, type: { k: "num" }, span: SPAN } as unknown as TsirExpr
}
function lit(value: number): TsirExpr {
  return { k: "lit", value, type: { k: "num" }, span: SPAN } as unknown as TsirExpr
}

describe("replayCounterexample", () => {
  function makeModule(body: string, specEnsures: unknown): { dir: string; tsir: TsirModule } {
    const dir = mkdtempSync(join(tmpdir(), "tslean-reify-"))
    tempDirs.push(dir)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, "index.ts"), body)
    const tsir = {
      path: "index.ts",
      types: [],
      functions: [
        {
          id: "v:index.ts#dec",
          name: "dec",
          exported: true,
          typeParams: [],
          params: [{ id: "l:index.ts_dec_x", name: "x", type: NUM }],
          result: NUM,
          throws: null,
          effects: {},
          ownership: null,
          body: [],
          span: { file: "index.ts", start: 0, end: 0, line: 1, column: 1 },
          specs: specEnsures === null ? null : { requires: [], ensures: specEnsures as unknown[] },
        },
      ],
      constants: [],
      externals: [],
      assumptions: [],
      diagnostics: [],
      project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
      dependencies: {},
      contentHash: "test-only",
    } as unknown as TsirModule
    return { dir, tsir }
  }

  // the encoder's symbol for `l:index.ts_dec_x` (smtName keeps the dot)
  const MODEL = "(define-fun |v:l:index.ts_dec_x| () Int\n  0)"

  it("confirms a real violation: real TS result violates the ensures → REFUTED (EV-13a shape)", async () => {
    // dec(x) = x - 1; ensures: __result < x. The model says x = 0: real
    // result -1 violates nothing less-than... actually -1 < 0 HOLDS — so
    // this fixture instead ensures __result >= x, violated by -1.
    const ensures = [{ k: "num", op: "ge", args: [resultVar(), numVar("index.ts_dec_x")], type: BOOL, span: SPAN }]
    const { dir, tsir } = makeModule("export function dec(x: number): number {\n  return x - 1\n}\n", ensures)
    const evidence = await replayCounterexample(join(dir, "index.ts"), tsir, "dec", { model: MODEL, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence.confirmed).toBe(true)
    expect(evidence.args).toEqual([0])
    expect(evidence.replay.status).toBe("ok")
    expect(evidence.replay.detail).toBe(-1)
    expect(evidence.model).toBe(MODEL)
  })

  it("marks a counterexample unconfirmed when the real result satisfies every ensures", async () => {
    const ensures = [{ k: "num", op: "le", args: [resultVar(), numVar("index.ts_dec_x")], type: BOOL, span: SPAN }]
    const { dir, tsir } = makeModule("export function dec(x: number): number {\n  return x - 1\n}\n", ensures)
    const evidence = await replayCounterexample(join(dir, "index.ts"), tsir, "dec", { model: MODEL, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence.confirmed).toBe(false)
    expect(evidence.reason).toContain("encoder bug")
  })

  it("confirms when the real TypeScript throws on the reified input", async () => {
    const { dir, tsir } = makeModule(
      "export function dec(x: number): number {\n  if (x === 0) throw new RangeError('x must be positive')\n  return x - 1\n}\n",
      null,
    )
    const evidence = await replayCounterexample(join(dir, "index.ts"), tsir, "dec", { model: MODEL, depth: 1, query: "no-fail" }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence.confirmed).toBe(true)
    expect(evidence.replay.status).toBe("thrown")
    // The real message, not the "[object Object]" a tsl-value printed as (D-06, T-RUN-01).
    expect(evidence.replay.detail).toBe("x must be positive")
  })

  it("reports a thrown primitive by its value and a bigint result as the bigint itself", async () => {
    const thrower = makeModule("export function dec(x: number): number {\n  if (x === 0) throw 'zero'\n  return x - 1\n}\n", null)
    const thrown = await replayCounterexample(join(thrower.dir, "index.ts"), thrower.tsir, "dec", { model: MODEL, depth: 1, query: "no-fail" }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(thrown.replay).toEqual({ status: "thrown", detail: "zero" })
    const big = makeModule("export function dec(x: number): number {\n  return BigInt(x) as unknown as number\n}\n", null)
    const result = await replayCounterexample(join(big.dir, "index.ts"), big.tsir, "dec", { model: MODEL, depth: 1, query: "no-fail" }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(result.confirmed).toBe(true)
    expect(result.replay.detail).toBe(BigInt(0))
  })

  it("a call-stack overflow is outside the model, not a throw: it never confirms (C06.5)", async () => {
    const { dir, tsir } = makeModule("export function dec(x: number): number {\n  return dec(x + 1)\n}\n", null)
    for (const query of ["no-fail", "spec"] as const) {
      const ensures = [{ k: "num", op: "ge", args: [resultVar(), numVar("index.ts_dec_x")], type: BOOL, span: SPAN }]
      const mod = query === "spec" ? makeModule("export function dec(x: number): number {\n  return dec(x + 1)\n}\n", ensures) : { dir, tsir }
      const evidence = await replayCounterexample(join(mod.dir, "index.ts"), mod.tsir, "dec", { model: MODEL, depth: 1, query }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(evidence.confirmed).toBe(false)
      expect(evidence.replay.status).toBe("outside")
      expect(evidence.reason).toMatch(/^outside the model: call-stack RangeError/)
    }
  })

  it("each replay runs on a fresh copy of the module: state never carries over between attempts", async () => {
    const { dir, tsir } = makeModule("let calls = 0\nexport function dec(x: number): number {\n  calls += 1\n  return calls\n}\n", null)
    for (let i = 0; i < 2; i += 1) {
      const evidence = await replayCounterexample(join(dir, "index.ts"), tsir, "dec", { model: MODEL, depth: 1, query: "no-fail" }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
      expect(evidence.replay).toEqual({ status: "ok", detail: 1 })
    }
  })

  it("records reification failure as an unconfirmed encoder bug", async () => {
    const ensures = [{ k: "num", op: "ge", args: [resultVar(), numVar("index.ts_dec_x")], type: BOOL, span: SPAN }]
    const { dir, tsir } = makeModule("export function dec(x: number): number {\n  return x - 1\n}\n", ensures)
    const badModel = "(define-fun |v:l:index.ts_dec_x| () JsNum\n  (seq.unit jsNaN))"
    const evidence = await replayCounterexample(join(dir, "index.ts"), tsir, "dec", { model: badModel, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence.confirmed).toBe(false)
    expect(evidence.reason).toContain("encoder bug")
    expect(evidence.reason).toContain("not a JsNum value")
  })

  it("never confirms against a module that does not load (the runner's error is not a throw)", async () => {
    const ensures = [{ k: "num", op: "ge", args: [resultVar(), numVar("index.ts_dec_x")], type: BOOL, span: SPAN }]
    const { dir, tsir } = makeModule("export function dec(x: number): number {\n  return x - 1\n}\n", ensures)
    const evidence = await replayCounterexample(join(dir, "missing.ts"), tsir, "dec", { model: MODEL, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence.confirmed).toBe(false)
    expect(evidence.replay.status).toBe("failed")
    expect(evidence.reason).toContain("cannot load module")
  })

  it("confirms a no-fail counterexample only when the real result is not a safe integer", async () => {
    const { dir, tsir } = makeModule("export function dec(x: number): number {\n  return x - 1\n}\n", null)
    const nan = await replayCounterexample(join(dir, "index.ts"), tsir, "dec", { model: "(define-fun |v:l:index.ts_dec_x| () JsNum\n  jsNaN)", depth: 1, query: "no-fail" }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(nan.confirmed).toBe(true)
    expect(nan.replay).toEqual({ status: "ok", detail: Number.NaN })
    const safe = await replayCounterexample(join(dir, "index.ts"), tsir, "dec", { model: MODEL, depth: 1, query: "no-fail", exact: false }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(safe.confirmed).toBe(false)
    expect(safe.reason).toContain("not confirmed (havoc over-approximation)")
  }, SOLVER_TEST_TIMEOUT_MS)

  it("does not confirm inputs the requires exclude", async () => {
    const ensures = [{ k: "num", op: "ge", args: [resultVar(), numVar("index.ts_dec_x")], type: BOOL, span: SPAN }]
    const { dir, tsir } = makeModule("export function dec(x: number): number {\n  return x - 1\n}\n", ensures)
    const fn = tsir.functions[0]!
    const withRequires = { ...tsir, functions: [{ ...fn, specs: { requires: [{ k: "num", op: "gt", args: [numVar("index.ts_dec_x"), lit(5)], type: BOOL, span: SPAN }], ensures } }] } as unknown as TsirModule
    const evidence = await replayCounterexample(join(dir, "index.ts"), withRequires, "dec", { model: MODEL, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence.confirmed).toBe(false)
    expect(evidence.reason).toContain("violate the requires")
  })

  it("records a missing ensures as unconfirmable", async () => {
    const { dir, tsir } = makeModule("export function dec(x: number): number {\n  return x - 1\n}\n", null)
    const evidence = await replayCounterexample(join(dir, "index.ts"), tsir, "dec", { model: MODEL, depth: 1 }, { target, timeoutMs: SOLVER_TIMEOUT_MS })
    expect(evidence.confirmed).toBe(false)
    expect(evidence.reason).toContain("no ensures")
  })
})

describe("runCheck applies its timeout parameter", () => {
  it("accepts a script and returns a status with the parameter set in-script", async () => {
    // The solve.ts driver prepends its own (set-option) — last wins, so the
    // parameter and the driver agree. A trivial unsat check proves the
    // option string does not corrupt parsing.
    const result = await runCheck("(declare-fun x () Int)\n(assert (> x 1))\n(assert (< x 0))", SOLVER_TIMEOUT_MS)
    expect(result.status).toBe("unsat")
  }, SOLVER_TEST_TIMEOUT_MS)
})
