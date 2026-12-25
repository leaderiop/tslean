import { describe, expect, it } from "vitest"
import type { TsirConst, TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { BIND_COST, DEPTH_BUDGET, ELEMENT_COST, FRAME_COST, runConstant, numberOf, reference, show } from "../src/model-run.ts"
import type { Evaluation } from "../src/model-run.ts"
import { leanNumLiteral } from "../src/print.ts"
import { indexProgram } from "../src/program.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/** T-OUT-17 (C10.14): the reference run of a module constant's initialiser (`model-run.ts`) in isolation, on TSIR built by
 * hand: the numeric rows of `lean/TsLean/Num.lean` against the JavaScript they model, the library rows, the statements,
 * and the depth estimate. `constant-initialiser-17.test.ts` runs the same judgement against real Lean; this file is the
 * fast half (no Lean), which is what a mutation of the run is killed by. */

const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const STR: TsirType = { k: "str" }
const SPAN = { file: "input.ts", start: 0, end: 0, line: 3, column: 7 }
const PATH = "input.ts"
const at = (e: Record<string, unknown>, type: TsirType = NUM): TsirExpr => ({ type, span: SPAN, ...e }) as unknown as TsirExpr

const lit = (value: number | string | boolean | null, type: TsirType = typeof value === "string" ? STR : typeof value === "boolean" ? BOOL : NUM): TsirExpr => at({ k: "lit", value }, type)
const num = (op: string, ...args: readonly TsirExpr[]): TsirExpr => at({ k: "num", op, args }, ["lt", "le", "gt", "ge", "eq", "ne"].includes(op) ? BOOL : NUM)
const libConst = (model: string): TsirExpr => at({ k: "libConst", model })
const call = (callee: string, ...args: readonly TsirExpr[]): TsirExpr => at({ k: "call", callee: callee.startsWith("l:") ? callee : `v:${PATH}#${callee}`, args })
const libCall = (form: string, receiver: TsirExpr | null, ...args: readonly TsirExpr[]): TsirExpr => at({ k: "libCall", model: `lib:es/test#${form}`, form, receiver, args })
const arrayOf = (...items: readonly TsirExpr[]): TsirExpr => at({ k: "array", items: items.map((value) => ({ k: "item", value })) }, { k: "array", elem: NUM, readonly: false })
const local = (name: string, type: TsirType = NUM): TsirExpr => at({ k: "var", ref: `l:${name}` }, type)
const lambda = (params: readonly string[], body: TsirExpr): TsirExpr => at({ k: "lambda", params: params.map((p) => ({ id: `l:${p}`, name: p, type: NUM })), body, captures: [] }, { k: "fn", params: params.map(() => NUM), result: body.type, throws: null })
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as unknown as TsirStmt
const stmt = (s: Record<string, unknown>): TsirStmt => s as unknown as TsirStmt
const letOf = (name: string, init: TsirExpr, mutable = true): TsirStmt => stmt({ k: "let", id: `l:${name}`, name, type: init.type, mutable, init })
const assignTo = (name: string, value: TsirExpr): TsirStmt => stmt({ k: "assign", target: { k: "local", local: `l:${name}` }, value })

const constOf = (name: string, value: TsirExpr, type: TsirType = value.type): TsirConst =>
  ({ id: `v:${PATH}#${name}`, name, exported: true, type, value, span: SPAN }) as unknown as TsirConst

/** Run `value` as the initialiser of a constant of a module that holds `parts`. */
function run(value: TsirExpr, parts: { readonly functions?: ReturnType<typeof functionOf>[]; readonly constants?: TsirConst[] } = {}): Evaluation {
  const target = constOf("C", value)
  const mod = moduleOf(PATH, { functions: parts.functions ?? [], constants: [...(parts.constants ?? []), target] })
  return runConstant(target, indexProgram([mod]))
}
const shown = (value: TsirExpr, parts: Parameters<typeof run>[1] = {}): string => {
  const result = run(value, parts)
  if (result.verdict.k !== "completes") throw new Error(`${result.verdict.k}: ${"why" in result.verdict ? result.verdict.why : ""}`)
  return show(result.value)
}
const failureOf = (value: TsirExpr, parts: Parameters<typeof run>[1] = {}): string => {
  const { verdict } = run(value, parts)
  if (verdict.k !== "fails") throw new Error(`expected a failure, got ${verdict.k}`)
  return verdict.why
}

describe("the numbers of the model", () => {
  it("a literal is the number leanNumLiteral emits", () => {
    const values = [0, -0, 1, -1, 0.5, -2.5, 1.5e-300, Number.EPSILON, 5e-324, NaN, Infinity, -Infinity, 2 ** 53, 2 ** 60, 1e21, 1e300, Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER, 2 ** 53 + 2, -(2 ** 70)]
    for (const v of values) {
      const text = leanNumLiteral(v)
      const expected = text === "TsLean.JsNum.nan" ? "NaN" : text === "TsLean.JsNum.posInf" ? "Infinity" : text === "TsLean.JsNum.negInf" ? "-Infinity" : text === "TsLean.JsNum.frac" ? "frac" : /^\(TsLean\.JsNum\.int \(?(-?\d+)\)?\)$/.exec(text)![1]!
      expect(show(numberOf(v)), `${v}`).toBe(expected)
    }
    expect(shown(lit(-0))).toBe("0")
    expect(shown(lit(null, NUM))).toBe("NaN")
    expect(shown(libConst("lib:es/Number#MAX_SAFE_INTEGER"))).toBe("9007199254740991")
    expect(shown(libConst("lib:es/Math#PI"))).toBe("frac")
    expect(shown(libConst("lib:es/Infinity#value"))).toBe("Infinity")
  })

  // The operands with no non-integral number: the model is JavaScript's own arithmetic wherever it has an answer.
  const MAX = Number.MAX_SAFE_INTEGER
  const OPERANDS = [0, 1, -1, 2, 7, -7, 1000, 3037000500, MAX, -MAX, MAX + 1, 2 ** 60, NaN, Infinity, -Infinity]
  const unsafe = (x: number): boolean => Number.isFinite(x) && Math.abs(x) > MAX
  const modelNumber = (x: number): string => (Number.isNaN(x) ? "NaN" : x === Infinity ? "Infinity" : x === -Infinity ? "-Infinity" : Number.isInteger(x) ? BigInt(x).toString() : "frac")
  /** Whether the model has no answer where JavaScript has one: an unsafe operand or result of two integers, or a
   * division by zero (whose result depends on the sign of the zero the model folds). An infinity or a NaN absorbs the
   * other operand before the safe range is looked at. */
  const refused = (op: string, a: number, b: number, r: number): boolean => {
    const ints = Number.isFinite(a) && Number.isFinite(b)
    if (op === "add" || op === "sub" || op === "mul") return ints && (unsafe(a) || unsafe(b) || unsafe(r))
    if (op === "div") return (ints && (unsafe(a) || unsafe(b))) || (b === 0 && !Number.isNaN(a) && a !== 0)
    return false
  }
  const JS: Record<string, (a: number, b: number) => number | boolean> = {
    add: (a, b) => a + b,
    sub: (a, b) => a - b,
    mul: (a, b) => a * b,
    div: (a, b) => a / b,
    mod: (a, b) => a % b,
    lt: (a, b) => a < b,
    le: (a, b) => a <= b,
    gt: (a, b) => a > b,
    ge: (a, b) => a >= b,
    eq: (a, b) => a === b,
    ne: (a, b) => a !== b,
  }
  it("every arithmetic and relational row agrees with JavaScript where the model answers, and fails exactly where it does not", () => {
    let answered = 0
    let failed = 0
    for (const [op, f] of Object.entries(JS)) {
      for (const a of OPERANDS) {
        for (const b of OPERANDS) {
          const r = f(a, b)
          const expr = num(op, lit(a), lit(b))
          const result = run(expr)
          const label = `${a} ${op} ${b}`
          if (typeof r === "number" && refused(op, a, b, r)) {
            expect(result.verdict.k, label).toBe("fails")
            failed++
            continue
          }
          expect(result.verdict.k, label).toBe("completes")
          const want = typeof r === "number" ? (Number.isInteger(r) || !Number.isFinite(r) ? modelNumber(Object.is(r, -0) ? 0 : r) : "frac") : String(r)
          expect(show(result.value), label).toBe(want)
          answered++
        }
      }
    }
    expect(answered).toBeGreaterThan(1200)
    expect(failed).toBeGreaterThan(150)
  })

  it("an exact division is an integer and any other quotient is the erased non-integral number", () => {
    expect(shown(num("div", lit(6), lit(3)))).toBe("2")
    expect(shown(num("div", lit(7), lit(2)))).toBe("frac")
    expect(shown(num("div", lit(-7), lit(2)))).toBe("frac")
    expect(shown(num("div", lit(0), lit(0)))).toBe("NaN")
    expect(failureOf(num("div", lit(1), lit(0)))).toMatch(/division by zero/)
    expect(failureOf(num("div", lit(1), lit(0)))).toMatch(/at 3:7/)
  })

  it("floor division and the remainder keep the sign JavaScript gives them", () => {
    expect(shown(num("floorDiv", lit(7), lit(2)))).toBe("3")
    expect(shown(num("floorDiv", lit(-7), lit(2)))).toBe("-4")
    expect(shown(num("floorDiv", lit(7), lit(-2)))).toBe("-4")
    expect(shown(num("floorDiv", lit(Infinity), lit(2)))).toBe("Infinity")
    expect(shown(num("floorDiv", lit(5), lit(Infinity)))).toBe("0")
    expect(failureOf(num("floorDiv", lit(MAX + 1), lit(2)))).toMatch(/beyond the safe range/)
    expect(failureOf(num("floorDiv", lit(1), lit(0)))).toMatch(/division by zero/)
    expect(shown(num("mod", lit(-7), lit(2)))).toBe("-1")
    expect(shown(num("mod", lit(7), lit(-2)))).toBe("1")
    expect(shown(num("mod", lit(MAX + 1), lit(3)))).toBe(String((BigInt(MAX) + 1n) % 3n))
    expect(shown(num("mod", lit(5), lit(Infinity)))).toBe("5")
    expect(shown(num("mod", lit(Infinity), lit(5)))).toBe("NaN")
    expect(shown(num("neg", lit(5)))).toBe("-5")
    expect(shown(num("neg", lit(0)))).toBe("0")
    expect(shown(num("neg", lit(Infinity)))).toBe("-Infinity")
    expect(shown(num("neg", lit(0.5)))).toBe("frac")
  })

  // The non-integral number: its value is erased, so an operation that needs the value fails and one that does not is decided.
  const F = 0.5
  it("a non-integral operand fails every operation that needs its value, and only those", () => {
    const failing: readonly [string, number, number][] = [
      ["add", F, 1], ["add", 1, F], ["add", F, F], ["sub", F, 1], ["sub", F, F], ["mul", F, 2], ["mul", 2, F], ["mul", F, F], ["div", F, 2], ["div", 1, F], ["div", F, F],
      ["mod", F, 2], ["mod", 2, F], ["lt", F, 1], ["lt", 1, F], ["lt", F, F], ["le", F, 1], ["gt", F, 1], ["ge", 1, F], ["eq", F, F], ["ne", F, F], ["floorDiv", F, 2],
    ]
    for (const [op, a, b] of failing) expect(run(num(op, lit(a), lit(b))).verdict.k, `${a} ${op} ${b}`).toBe("fails")
    const decided: readonly [string, number, number, string][] = [
      ["add", F, NaN, "NaN"], ["add", F, Infinity, "Infinity"], ["add", -Infinity, F, "-Infinity"], ["sub", F, Infinity, "-Infinity"], ["mul", F, 0, "0"], ["mul", 0, F, "0"],
      ["mul", NaN, F, "NaN"], ["mul", F, Infinity, "frac"], ["lt", F, Infinity, "true"], ["lt", F, -Infinity, "false"], ["lt", Infinity, F, "false"], ["lt", -Infinity, F, "true"],
      ["le", F, Infinity, "true"], ["gt", Infinity, F, "true"], ["ge", -Infinity, F, "false"], ["lt", F, NaN, "false"], ["eq", F, 1, "false"], ["eq", 1, F, "false"], ["eq", F, NaN, "false"],
      ["eq", F, Infinity, "false"], ["ne", F, 1, "true"], ["mod", F, NaN, "NaN"], ["mod", Infinity, F, "NaN"], ["div", F, NaN, "NaN"], ["div", 5, Infinity, "0"],
    ].filter(([op, a, b]) => !(op === "mul" && a === F && b === Infinity)) as never
    for (const [op, a, b, want] of decided) expect(shown(num(op, lit(a), lit(b))), `${a} ${op} ${b}`).toBe(want)
    // `0.1 + 0.2` and `1 - 0.2`, the headline: the sum of two erased values.
    expect(failureOf(num("add", lit(0.1), lit(0.2)))).toMatch(/non-integral/)
    expect(failureOf(num("mul", lit(100), num("sub", lit(1), lit(0.2))))).toMatch(/`1 - <a non-integral number>`/)
  })

  it("an unsafe integer fails an addition, a subtraction, a product and a quotient, and stays an integer elsewhere", () => {
    expect(failureOf(num("add", libConst("lib:es/Number#MAX_SAFE_INTEGER"), lit(1)))).toMatch(/9007199254740991 \+ 1/)
    expect(failureOf(num("sub", lit(-MAX), lit(1)))).toMatch(/beyond the safe range/)
    expect(failureOf(num("mul", lit(3037000500), lit(3037000500)))).toMatch(/beyond the safe range/)
    expect(shown(num("mul", lit(94906265), lit(94906265)))).toBe(String(94906265n * 94906265n))
    expect(shown(num("lt", lit(2 ** 60), lit(2 ** 61)))).toBe("true")
    expect(shown(num("eq", lit(2 ** 60), lit(2 ** 60)))).toBe("true")
    expect(shown(num("neg", lit(2 ** 60)))).toBe(String(-(2n ** 60n)))
  })

  it("the Math rows", () => {
    const m = (form: string, ...args: number[]): TsirExpr => libCall(`Math.${form}`, null, ...args.map((a) => lit(a)))
    for (const f of ["floor", "ceil", "trunc", "round", "sign"]) expect(run(m(f, F)).verdict.k, f).toBe("fails")
    expect(shown(m("abs", F))).toBe("frac")
    for (const f of ["floor", "ceil", "trunc", "round"]) {
      expect(shown(m(f, 7)), f).toBe("7")
      expect(shown(m(f, NaN)), f).toBe("NaN")
      expect(shown(m(f, -Infinity)), f).toBe("-Infinity")
    }
    expect(shown(m("abs", -5))).toBe("5")
    expect(shown(m("abs", -Infinity))).toBe("Infinity")
    expect(shown(m("abs", 2 ** 60))).toBe(String(2n ** 60n))
    expect(shown(m("sign", -5))).toBe("-1")
    expect(shown(m("sign", 0))).toBe("0")
    expect(shown(m("sign", Infinity))).toBe("1")
    expect(shown(m("sign", NaN))).toBe("NaN")
    expect(shown(m("max", 1, 5, 3))).toBe("5")
    expect(shown(m("min", 1, 5, 3))).toBe("1")
    expect(shown(m("max"))).toBe("-Infinity")
    expect(shown(m("min"))).toBe("Infinity")
    expect(shown(m("max", 1, NaN, F))).toBe("NaN")
    expect(failureOf(m("max", 1, F))).toMatch(/Math\.max/)
    expect(failureOf(m("min", F, Infinity))).toMatch(/Math\.min/)
    expect(shown(m("max", Infinity, 4))).toBe("Infinity")
    expect(shown(m("min", -Infinity, 4))).toBe("-Infinity")
    expect(shown(m("pow", 2, 10))).toBe("1024")
    expect(shown(m("pow", 0, 0))).toBe("1")
    expect(shown(m("pow", -1, 5))).toBe("-1")
    expect(shown(m("pow", 1, 2 ** 40))).toBe("1")
    expect(failureOf(m("pow", 2, 60))).toMatch(/unsupported|does not support/)
    expect(failureOf(m("pow", 2, -1))).toMatch(/non-integral/)
    expect(failureOf(m("pow", 2, F))).toMatch(/non-integral/)
    expect(shown(m("pow", NaN, 0))).toBe("1")
    expect(shown(m("pow", 1, Infinity))).toBe("NaN")
    expect(failureOf(m("pow", 2, 1000))).toMatch(/does not support/)
    expect(shown(libCall("Math.floor", null, num("floorDiv", lit(7), lit(2))))).toBe("3")
  })
})

describe("the library rows", () => {
  const arr = (...xs: number[]): TsirExpr => arrayOf(...xs.map((x) => lit(x)))
  const double = lambda(["x"], num("mul", local("x"), lit(2)))

  it("map, filter, find, some, every, reduce and their index forms", () => {
    expect(shown(libCall("Array.map", arr(1, 2, 3), double))).toBe("[2, 4, 6]")
    expect(shown(libCall("Array.map:idx", arr(5, 6), lambda(["x", "i"], num("add", local("x"), local("i")))))).toBe("[5, 7]")
    expect(shown(libCall("Array.filter", arr(1, 2, 3, 4), lambda(["x"], num("gt", local("x"), lit(2)))))).toBe("[3, 4]")
    expect(shown(libCall("Array.find", arr(1, 2, 3), lambda(["x"], num("gt", local("x"), lit(1)))))).toBe("2")
    expect(shown(libCall("Array.find", arr(1, 2, 3), lambda(["x"], num("gt", local("x"), lit(9)))))).toBe("undefined")
    expect(shown(libCall("Array.some", arr(1, 2, 3), lambda(["x"], num("gt", local("x"), lit(2)))))).toBe("true")
    expect(shown(libCall("Array.every", arr(1, 2, 3), lambda(["x"], num("gt", local("x"), lit(2)))))).toBe("false")
    expect(shown(libCall("Array.reduce", arr(1, 2, 3), lambda(["a", "b"], num("add", local("a"), local("b"))), lit(10)))).toBe("16")
    // a callback that leaves the model fails the call
    expect(failureOf(libCall("Array.map", arr(0.5, 1), double))).toMatch(/non-integral/)
    // a predicate that is true stops `some` before the failing element
    expect(shown(libCall("Array.some", arrayOf(lit(3), lit(0.5)), lambda(["x"], num("eq", local("x"), lit(3)))))).toBe("true")
  })

  it("flat, concat, slice, at, includes and indexOf", () => {
    expect(shown(libCall("Array.flat", arrayOf(arr(1), arr(2, 3))))).toBe("[1, 2, 3]")
    expect(shown(libCall("Array.concat", arr(1, 2), arr(3)))).toBe("[1, 2, 3]")
    expect(shown(libCall("Array.slice", arr(1, 2, 3, 4), lit(1), lit(3)))).toBe("[2, 3]")
    expect(shown(libCall("Array.slice", arr(1, 2, 3, 4), lit(-2)))).toBe("[3, 4]")
    expect(shown(libCall("Array.slice", arr(1, 2, 3, 4), lit(NaN), lit(Infinity)))).toBe("[1, 2, 3, 4]")
    expect(failureOf(libCall("Array.slice", arr(1, 2, 3, 4), lit(0.5), lit(3)))).toMatch(/slice/)
    expect(shown(libCall("Array.at", arr(1, 2, 3), lit(-1)))).toBe("3")
    expect(shown(libCall("Array.at", arr(1, 2, 3), lit(10)))).toBe("undefined")
    expect(shown(libCall("Array.at", arr(1, 2, 3), lit(NaN)))).toBe("1")
    expect(shown(libCall("Array.at", arr(1, 2, 3), lit(Infinity)))).toBe("undefined")
    expect(failureOf(libCall("Array.at", arr(1, 2, 3), lit(0.5)))).toMatch(/at\(/)
    expect(shown(libCall("Array.includes:num", arr(1, 2, 3), lit(2)))).toBe("true")
    expect(shown(libCall("Array.includes:num", arr(NaN), lit(NaN)))).toBe("true")
    expect(shown(libCall("Array.indexOf:num", arr(NaN), lit(NaN)))).toBe("-1")
    expect(shown(libCall("Array.indexOf:num", arr(4, 5, 6), lit(6)))).toBe("2")
    // two non-integral numbers cannot be told apart: a failure only when they are compared before a hit
    expect(run(libCall("Array.includes:num", arr(0.5, 1), lit(0.5))).verdict.k).toBe("fails")
    expect(shown(libCall("Array.includes:num", arr(0.5, 1), lit(1)))).toBe("true")
    expect(shown(libCall("Array.includes:num", arr(1, 2), lit(0.5)))).toBe("false")
    expect(run(libCall("Array.indexOf:num", arr(0.5, 6), lit(0.7))).verdict.k).toBe("fails")
  })

  it("sets keep first positions, and two non-integral members cannot be told apart", () => {
    const setOf = (...xs: TsirExpr[]): TsirExpr => at({ k: "libCall", model: "lib:es/Set#new", form: "Set.new:array", receiver: null, args: [arrayOf(...xs)] }, { k: "set", elem: NUM })
    expect(shown(setOf(lit(1), lit(2), lit(2), lit(1)))).toBe("Set[1, 2]")
    expect(shown(setOf(lit(NaN), lit(NaN)))).toBe("Set[NaN]")
    expect(shown(setOf(lit(0.5)))).toBe("Set[frac]")
    expect(run(setOf(lit(0.5), lit(0.7))).verdict.k).toBe("fails")
    expect(shown(libCall("Set.has", setOf(lit(1), lit(2)), lit(2)))).toBe("true")
    expect(shown(libCall("Set.has", setOf(lit(1), lit(2)), lit(0.5)))).toBe("false")
    expect(run(libCall("Set.has", setOf(lit(0.5)), lit(0.7))).verdict.k).toBe("fails")
  })

  it("strings: concatenation converts a number the way String() does and fails where it cannot", () => {
    const concat = (...parts: TsirExpr[]): TsirExpr => at({ k: "strConcat", parts }, STR)
    expect(shown(concat(lit("n="), lit(5)))).toBe('"n=5"')
    expect(shown(concat(lit("x"), lit(NaN), lit(true)))).toBe('"xNaNtrue"')
    expect(shown(concat(lit(-Infinity), lit("!")))).toBe('"-Infinity!"')
    expect(failureOf(concat(lit("x"), lit(0.5)))).toMatch(/converting <a non-integral number> to a string at 3:7/)
    expect(failureOf(concat(lit("x"), lit(2 ** 60)))).toMatch(/beyond the safe range/)
    const at_ = (name: string, receiver: TsirExpr, ...args: TsirExpr[]): TsirExpr => libCall(name, receiver, ...args)
    expect(shown(at_("String.at", lit("abc"), lit(-1)))).toBe('"c"')
    expect(shown(at_("String.at", lit("abc"), lit(5)))).toBe("undefined")
    expect(failureOf(at_("String.at", lit("abc"), lit(0.5)))).toMatch(/at\(/)
    expect(shown(at_("String.split", lit("a,b,c"), lit(","), lit(2)))).toBe('["a", "b"]')
    expect(shown(at_("String.split", lit("ab"), lit("")))).toBe('["a", "b"]')
    expect(failureOf(at_("String.split", lit("a,b"), lit(","), lit(0.5)))).toMatch(/ToUint32/)
  })

  it("sort is a well-founded recursion that Lean does not unfold: every sort fails, except a comparator sort of at most one element", () => {
    expect(failureOf(libCall("Array.sort:default", arr(2, 1)))).toMatch(/sort\(\)/)
    expect(failureOf(libCall("Array.sort:default", arr()))).toMatch(/sort\(\)/)
    expect(failureOf(libCall("Array.sort:cmp", arr(2, 1), lambda(["a", "b"], num("sub", local("a"), local("b")))))).toMatch(/2 elements/)
    expect(shown(libCall("Array.sort:cmp", arr(2), lambda(["a", "b"], num("sub", local("a"), local("b")))))).toBe("[2]")
    expect(shown(libCall("Array.sort:cmp", arr(), lambda(["a", "b"], num("sub", local("a"), local("b")))))).toBe("[]")
  })
})

describe("statements and functions", () => {
  const sum = functionOf(PATH, "sum", {
    params: { xs: { k: "array", elem: NUM, readonly: false } },
    result: NUM,
    body: [
      letOf("t", lit(0)),
      stmt({ k: "forOf", binding: "l:x", iterable: local("xs", { k: "array", elem: NUM, readonly: false }), label: null, body: [assignTo("t", num("add", local("t"), local("x")))] }),
      ret(local("t")),
    ],
  })

  it("a call runs the function body: parameters, locals, loops, the returned value", () => {
    expect(shown(call("sum", arrayOf(lit(1), lit(2), lit(3))), { functions: [sum] })).toBe("6")
    expect(failureOf(call("sum", arrayOf(lit(1), lit(0.5))), { functions: [sum] })).toMatch(/non-integral/)
    expect(shown(call("sum", arrayOf()), { functions: [sum] })).toBe("0")
  })

  it("break, continue and an early return leave the loop the way JavaScript does", () => {
    const xs = local("xs", { k: "array", elem: NUM, readonly: false })
    const body = (inner: readonly TsirStmt[]): TsirStmt[] => [letOf("t", lit(0)), stmt({ k: "forOf", binding: "l:x", iterable: xs, label: null, body: inner }), ret(local("t"))]
    const when = (op: string, k: number, then: TsirStmt): TsirStmt => stmt({ k: "if", cond: num(op, local("x"), lit(k)), then: [then], else: [] })
    const add = assignTo("t", num("add", local("t"), local("x")))
    const withBody = (name: string, inner: readonly TsirStmt[]) => functionOf(PATH, name, { params: { xs: xs.type }, result: NUM, body: body(inner) })
    const fns = [
      withBody("brk", [when("eq", 3, stmt({ k: "break", label: null })), add]),
      withBody("cont", [when("eq", 2, stmt({ k: "continue", label: null })), add]),
      withBody("early", [when("gt", 1, ret(local("x"))), add]),
    ]
    const four = arrayOf(lit(1), lit(2), lit(3), lit(4))
    expect(shown(call("brk", four), { functions: fns })).toBe("3")
    expect(shown(call("cont", four), { functions: fns })).toBe("8")
    expect(shown(call("early", four), { functions: fns })).toBe("2")
  })

  it("switch matches a label and has no fall-through; a frac scrutinee matches none", () => {
    const pick = functionOf(PATH, "pick", {
      params: { n: NUM },
      result: STR,
      body: [stmt({ k: "switch", scrutinee: local("n"), cases: [{ match: { k: "literal", values: [1, 2] }, body: [ret(lit("low"))], fallsThrough: false }, { match: { k: "literal", values: [3] }, body: [ret(lit("three"))], fallsThrough: false }], default: [ret(lit("many"))] })],
    })
    expect(shown(call("pick", lit(2)), { functions: [pick] })).toBe('"low"')
    expect(shown(call("pick", lit(3)), { functions: [pick] })).toBe('"three"')
    expect(shown(call("pick", lit(9)), { functions: [pick] })).toBe('"many"')
    expect(shown(call("pick", lit(0.5)), { functions: [pick] })).toBe('"many"')
  })

  it("a function that ends without a value where its type has none is a model failure", () => {
    const noReturn = functionOf(PATH, "noReturn", { params: { n: NUM }, result: NUM, body: [stmt({ k: "if", cond: num("gt", local("n"), lit(0)), then: [ret(lit(1))], else: [] })] })
    expect(shown(call("noReturn", lit(1)), { functions: [noReturn] })).toBe("1")
    expect(failureOf(call("noReturn", lit(0)), { functions: [noReturn] })).toMatch(/ends without returning a value/)
  })

  it("a loop that Lean does not reduce (while) and a labelled jump out of a nested loop fail; a plain nested loop does not", () => {
    const xs = local("xs", { k: "array", elem: NUM, readonly: false })
    const loop = functionOf(PATH, "loop", { params: { xs: xs.type }, result: NUM, body: [stmt({ k: "loop", kind: "while", init: [], cond: lit(false), update: [], body: [], label: null }), ret(lit(1))] })
    expect(failureOf(call("loop", arrayOf()), { functions: [loop] })).toMatch(/Loop\.run/)
    const nested = (name: string, label: string | null, jump: TsirStmt) =>
      functionOf(PATH, name, {
        params: { xs: xs.type },
        result: NUM,
        body: [
          letOf("t", lit(0)),
          stmt({ k: "forOf", binding: "l:x", iterable: xs, label, body: [stmt({ k: "forOf", binding: "l:y", iterable: xs, label: null, body: [jump, assignTo("t", num("add", local("t"), lit(1)))] })] }),
          ret(local("t")),
        ],
      })
    const fns = [nested("plain", "outer", stmt({ k: "continue", label: null })), nested("labelled", "outer", stmt({ k: "continue", label: "outer" }))]
    const two = arrayOf(lit(1), lit(2))
    expect(shown(call("plain", two), { functions: fns })).toBe("0")
    expect(failureOf(call("labelled", two), { functions: fns })).toMatch(/Loop\.run/)
  })

  it("a throw outside a try fails the load; a caught one runs the handler", () => {
    const thrower = functionOf(PATH, "thrower", { result: NUM, body: [stmt({ k: "throw", value: lit(7) })] })
    expect(failureOf(call("thrower"), { functions: [thrower] })).toMatch(/throws/)
    const caught = functionOf(PATH, "caught", {
      result: NUM,
      body: [stmt({ k: "try", body: [stmt({ k: "throw", value: lit(7) })], catchBinding: "l:e", handler: [ret(local("e"))], finalizer: null })],
    })
    expect(shown(call("caught"), { functions: [caught] })).toBe("7")
  })

  it("a lambda is a value; a closure sees the locals it was made in", () => {
    const makeAdder = functionOf(PATH, "applyTwice", { params: { f: { k: "fn", params: [NUM], result: NUM, throws: null }, n: NUM }, result: NUM, body: [ret(call("l:f", call("l:f", local("n"))))] })
    const k = lambda(["n"], num("add", local("n"), lit(10)))
    expect(shown(call("applyTwice", k, lit(1)), { functions: [makeAdder] })).toBe("21")
  })

  it("reading an absent value where the type has none is a model failure (index out of range, ! on undefined)", () => {
    const index = (i: number, type: TsirType): TsirExpr => at({ k: "index", arr: arrayOf(lit(1), lit(2)), index: lit(i) }, type)
    expect(shown(index(1, NUM))).toBe("2")
    expect(failureOf(index(5, NUM))).toMatch(/out of range/)
    expect(shown(index(5, { k: "option", some: NUM, none: "undef" }))).toBe("undefined")
    const cast = (arg: TsirExpr): TsirExpr => at({ k: "assumeCast", arg, to: NUM, assumption: "a:nonNull.1" })
    expect(shown(cast(lit(3)))).toBe("3")
    expect(failureOf(cast(at({ k: "libConst", model: "lib:es/undefined#value" }, { k: "undef" })))).toMatch(/assumed cast/)
  })
})

describe("constants", () => {
  it("a constant read is its value; a read of one that fails blocks this one, whose own run did not fail (T-P6-209)", () => {
    const ok = constOf("OK", num("add", lit(1), lit(2)))
    const bad = constOf("BAD", num("add", lit(0.5), lit(1)))
    expect(shown(num("mul", at({ k: "var", ref: `v:${PATH}#OK` }), lit(2)), { constants: [ok] })).toBe("6")
    const reader = run(num("mul", at({ k: "var", ref: `v:${PATH}#BAD` }), lit(2)), { constants: [bad] })
    expect(reader.verdict).toMatchObject({ k: "blocked", reads: [`v:${PATH}#BAD`] })
    expect(run(bad.value).verdict.k).toBe("fails")
  })

  it("the check can be switched off for the control that elaborates the unchecked emission", () => {
    const before = reference.enabled
    try {
      reference.enabled = false
      expect(run(num("add", lit(0.5), lit(1))).verdict.k).toBe("completes")
    } finally {
      reference.enabled = before
    }
    expect(run(num("add", lit(0.5), lit(1))).verdict.k).toBe("fails")
  })
})

describe("the depth the translator leaves to Lean's evaluator", () => {
  /** `0 + 1 + 2 + … + n`: n sequential binds in one block. */
  const chain = (n: number): TsirExpr => Array.from({ length: n }, (_, i) => lit(i + 1)).reduce((acc, x) => num("add", acc, x), lit(0))
  const loopFn = (n: number) =>
    functionOf(PATH, "loop", {
      result: NUM,
      body: [
        letOf("t", lit(0)),
        stmt({ k: "forOf", binding: "l:x", iterable: arrayOf(...Array.from({ length: n }, (_, i) => lit(i))), label: null, body: [assignTo("t", num("add", local("t"), local("x")))] }),
        ret(local("t")),
      ],
    })

  it("the weights and the budget are the calibrated ones", () => {
    expect([BIND_COST, FRAME_COST, ELEMENT_COST, DEPTH_BUDGET]).toEqual([9, 9, 8, 250])
  })

  it("n sequential binds complete up to the budget and fail past it", () => {
    const fits = Math.floor(DEPTH_BUDGET / BIND_COST)
    const edge = run(chain(fits))
    expect(edge.verdict.k).toBe("completes")
    expect(edge.verdict).toEqual({ k: "completes", depth: fits * BIND_COST, text: 0 })
    const over = run(chain(fits + 1))
    expect(over.verdict.k).toBe("fails")
    expect("why" in over.verdict && over.verdict.why).toMatch(/nests more than 250 steps deep/)
    expect("why" in over.verdict && over.verdict.why).toMatch(/the most the translator leaves to Lean's evaluator/)
  })

  it("a loop costs a level per element, and the body's binds are not carried past the loop", () => {
    // a call frame, then n elements at ELEMENT_COST, then the body's one bind
    const n = Math.floor((DEPTH_BUDGET - FRAME_COST - 3 * BIND_COST) / ELEMENT_COST) - 1
    expect(run(call("loop"), { functions: [loopFn(n)] }).verdict.k).toBe("completes")
    expect(run(call("loop"), { functions: [loopFn(n + 8)] }).verdict.k).toBe("fails")
    // sequential statements that finish do not add up: the same loop twice has the depth of one
    const twice = functionOf(PATH, "twice", {
      result: NUM,
      body: [
        letOf("t", lit(0)),
        ...[0, 1].map(() => stmt({ k: "forOf", binding: "l:x", iterable: arrayOf(...Array.from({ length: n }, (_, i) => lit(i))), label: null, body: [assignTo("t", num("add", local("t"), local("x")))] })),
        ret(local("t")),
      ],
    })
    const once = run(call("loop"), { functions: [loopFn(n)] })
    const both = run(call("twice"), { functions: [twice] })
    expect(both.verdict.k).toBe("completes")
    expect(both.verdict.k === "completes" && once.verdict.k === "completes" && both.verdict.depth - once.verdict.depth).toBeLessThanOrEqual(2 * BIND_COST)
  })

  it("a short-circuit form binds its result wherever the run goes: a chain the first operand decides still costs a bind per operand", () => {
    const logic = (op: string, l: TsirExpr, r: TsirExpr): TsirExpr => at({ k: "logic", op, l, r }, BOOL)
    const compare = (i: number): TsirExpr => num("eq", lit(1), lit(i + 2))
    // `true || (1 === 2) || (1 === 3) || …`: the first operand decides, the others are never evaluated
    const orChain = (operands: number): TsirExpr => Array.from({ length: operands - 1 }, (_, i) => compare(i)).reduce((acc, x) => logic("or", acc, x), lit(true))
    const andChain = (operands: number): TsirExpr => Array.from({ length: operands - 1 }, (_, i) => compare(i)).reduce((acc, x) => logic("and", acc, x), lit(false))
    const fits = Math.floor(DEPTH_BUDGET / BIND_COST)
    expect(run(orChain(fits + 1)).verdict).toEqual({ k: "completes", depth: fits * BIND_COST, text: 0 })
    expect(run(orChain(fits + 2)).verdict.k).toBe("fails")
    expect(run(andChain(fits + 1)).verdict).toEqual({ k: "completes", depth: fits * BIND_COST, text: 0 })
    expect(run(andChain(fits + 2)).verdict.k).toBe("fails")
    // an operand that cannot bind (a literal, a read) is not a bind
    const pure = Array.from({ length: 80 }, () => lit(true)).reduce((acc, x) => logic("or", acc, x), lit(true))
    expect(run(pure).verdict).toEqual({ k: "completes", depth: 0, text: 0 })
    // the same for the branch a conditional does not take: `true ? 1 : 2 + 3` binds its result in the emission, `true ? 1 : 2` does not
    const cond = (taken: TsirExpr, other: TsirExpr): TsirExpr => at({ k: "cond", test: lit(true), then: taken, else: other })
    const sum = (n: number, other: TsirExpr): TsirExpr => Array.from({ length: n }, () => cond(lit(1), other)).reduce((acc, x) => num("add", acc, x), lit(0))
    expect(run(sum(10, num("add", lit(2), lit(3)))).verdict).toEqual({ k: "completes", depth: 10 * 2 * BIND_COST, text: 0 })
    expect(run(sum(10, lit(2))).verdict).toEqual({ k: "completes", depth: 10 * BIND_COST, text: 0 })
  })

  it("nested calls add a frame each", () => {
    const frames = 12
    const fns = Array.from({ length: frames }, (_, i) =>
      functionOf(PATH, `f${i}`, { params: { n: NUM }, result: NUM, body: [ret(i === 0 ? local("n") : call(`f${i - 1}`, local("n")))] }),
    )
    const deep = run(call(`f${frames - 1}`, lit(1)), { functions: fns })
    expect(deep.verdict.k).toBe("completes")
    expect(deep.verdict.k === "completes" && deep.verdict.depth).toBeGreaterThanOrEqual(frames * FRAME_COST)
    const many = Array.from({ length: 60 }, (_, i) =>
      functionOf(PATH, `g${i}`, { params: { n: NUM }, result: NUM, body: [ret(i === 0 ? local("n") : call(`g${i - 1}`, local("n")))] }),
    )
    expect(run(call("g59", lit(1)), { functions: many }).verdict.k).toBe("fails")
  })
})
