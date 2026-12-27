import { describe, expect, it } from "vitest"
import { onceGivenLocals, initialisersIn, writtenValues, type TsirExpr, type TsirFunction, type WrittenValue } from "../src/index.ts"

/** T-P6-407: a value is taken from what the program writes, never from a type. */
const span = { file: "a.ts", start: 0, end: 0, line: 1, col: 1 }
const expr = (e: Record<string, unknown>): TsirExpr => ({ type: { k: "lit", value: 9 }, span, ...e }) as unknown as TsirExpr
const lit = (value: unknown): TsirExpr => expr({ k: "lit", value })
const use = (ref: string): TsirExpr => expr({ k: "var", ref })
const neg = (e: TsirExpr): TsirExpr => expr({ k: "num", op: "neg", args: [e] })
const cond = (then: TsirExpr, other: TsirExpr): TsirExpr => expr({ k: "cond", cond: use("l:c"), then, else: other })
const names = (table: Record<string, TsirExpr>) => (e: { readonly ref: unknown }) => table[String(e.ref)]
const values = (e: TsirExpr, table: Record<string, TsirExpr> = {}): readonly WrittenValue[] | undefined => writtenValues(e, names(table))

describe("writtenValues (T-P6-407)", () => {
  it("a literal, its negation and `undefined` have the value that is written", () => {
    expect([lit(1), lit("a"), lit(false), neg(lit(2)), neg(neg(lit(2))), expr({ k: "libConst", model: "lib:es/undefined#value" })].map((e) => values(e))).toEqual([[1], ["a"], [false], [-2], [2], [undefined]])
  })

  it("the type of an expression is never its value", () => {
    // Each of them has the type `9`.
    for (const e of [use("l:parameter"), expr({ k: "call", callee: "v:a.ts#f", args: [] }), expr({ k: "num", op: "add", args: [lit(4), lit(5)] }), expr({ k: "libConst", model: "lib:es/Math#PI" }), expr({ k: "assumeCast", arg: use("l:parameter") })]) expect(values(e)).toBeUndefined()
  })

  it("a cast changes nothing", () => {
    expect(values(expr({ k: "assumeCast", arg: lit(1) }))).toEqual([1])
  })

  it("a choice has the values of its sides, once each, and none when one side has none", () => {
    expect(values(cond(lit(1), cond(lit(2), lit(1))))).toEqual([1, 2])
    expect([values(cond(lit(1), use("l:p"))), values(cond(use("l:p"), lit(1)))]).toEqual([undefined, undefined])
    expect(values(cond(lit(0), neg(lit(0))))).toEqual([0, -0])
  })

  it("`&&`, `||` and `??` are evaluated, and the right side is asked only where the left one asks for it", () => {
    const logic = (op: string, l: TsirExpr, r: TsirExpr) => values(expr({ k: "logic", op, l, r }))
    const [none, param] = [expr({ k: "libConst", model: "lib:es/undefined#value" }), use("l:p")]
    expect([logic("and", lit("a"), lit("b")), logic("and", lit(""), lit("b")), logic("or", lit("a"), lit("b")), logic("or", lit(0), lit("b"))]).toEqual([["b"], [""], ["a"], ["b"]])
    expect([logic("nullish", lit(0), lit(1)), logic("nullish", lit(null), lit(1)), logic("nullish", none, lit(1))]).toEqual([[0], [1], [1]])
    expect([logic("or", lit({ bigint: "0" }), lit(1)), logic("and", lit({ bigint: "2" }), lit(1))]).toEqual([[1], [1]])
    expect([logic("or", lit(1), param), logic("or", lit(0), param), logic("or", param, lit(1))]).toEqual([[1], undefined, undefined])
    expect(logic("or", cond(lit(0), lit(2)), lit(2))).toEqual([2])
  })

  it("a negation of what may be no number has no value", () => {
    expect([values(neg(lit("1"))), values(neg(cond(lit(1), lit("1")))), values(neg(use("l:p")))]).toEqual([undefined, undefined, undefined])
  })

  it("a name has the value its `const` was given, and one that comes back to itself has none", () => {
    expect(values(use("l:b"), { "l:a": lit(1), "l:b": neg(use("l:a")) })).toEqual([-1])
    expect(values(use("v:a"), { "v:a": use("v:b"), "v:b": use("v:a") })).toBeUndefined()
  })

  it("names of names are read once each", () => {
    let reads = 0
    const table = Object.fromEntries(Array.from({ length: 64 }, (_, i) => [`l:${i}`, i === 0 ? lit(1) : cond(use(`l:${i - 1}`), use(`l:${i - 1}`))]))
    expect(writtenValues(use("l:63"), (e) => { reads += 1; return table[String(e.ref)] })).toEqual([1])
    expect(reads).toBeLessThan(200)
  })
})

describe("the initialisers of a declaration (T-P6-407)", () => {
  const let_ = (id: string, mutable: boolean, init: TsirExpr | null) => ({ k: "let", id, name: id, mutable, init, type: { k: "num" }, span })
  const fn = { k: "function", id: "v:a.ts#f", params: [{ id: "l:p", name: "p" }], body: [
    let_("l:x", false, lit(1)), let_("l:y", true, lit(2)), let_("l:z", false, null), let_("l:u", true, lit(3)), let_("l:o", true, lit(4)),
    { k: "assign", target: { k: "local", local: "l:y" }, value: lit(5) },
    { k: "assign", target: { k: "field", base: { k: "local", local: "l:o" }, name: "f" }, value: lit(6) },
  ] } as unknown as TsirFunction

  it("a `const` and a `let` that is never written have one; a `let` that is written, itself or a part of it, a parameter and one without a value have none", () => {
    expect([...onceGivenLocals(fn).keys()]).toEqual(["l:x", "l:u"])
    expect(onceGivenLocals(fn)).toBe(onceGivenLocals(fn))
  })

  it("a name of the module is asked of the module", () => {
    const at = initialisersIn(fn, (id) => (id === "v:a.ts#k" ? lit(7) : lit("not a local")))
    const of = (ref: string) => writtenValues(use(ref), at as never)
    expect([of("l:x"), of("l:y"), of("l:p"), of("v:a.ts#k")]).toEqual([[1], undefined, undefined, [7]])
  })
})
