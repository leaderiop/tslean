import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { functionOf, translateOne } from "./support/translate-one.ts"
import type { OneOptions, Translated } from "./support/translate-one.ts"

/** In-process coverage of the expression emitter `emitExprInner` (`src/expr.ts`), from its head to the line before its
 * `case "logic"` arm: slice s02 of the Stryker raise of `expr.ts` (T-P2-84). Each case states an emitter rule, not a
 * mutant's text:
 * - `var`: a module function of no parameter read as a function VALUE is the thunk `fun () => f` (T-P2-38); nothing
 *   else is (a local of a no-parameter function type, a function of one parameter, a non-function value);
 * - `num`: `ne` is the negation of the `strictEq` relation it binds;
 * - `strConcat`: no part is the empty string, a part whose ToString is fallible is bound and lifted with
 *   `JsString.ofUtf16`, and a part with no exact ToString refuses with TSL-E500;
 * - `eq` (ECMA-262 §7.2.14): `null` and `undefined` are different values, an `option`'s `none` is exactly one of them,
 *   so a comparison with a nil constant is `isNone` only against the option's own absent value, decides statically
 *   against a nil-typed or never-nullish value, and reads a narrowed local as the Lean option itself; two options whose
 *   absent values differ are equal only when both are present and equal (`JsNum.strictEq` for numbers); a union of
 *   primitive members compares by constructor; a tuple has no identity in Lean and refuses. An option whose none is
 *   both nils has no Lean carrier: an internal error, never a silent emission. */

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const e = (x: object): TsirExpr => ({ span: SPAN, ...x }) as unknown as TsirExpr
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const UNDEF: TsirType = { k: "undef" }
const NULL: TsirType = { k: "null" }
const VOID: TsirType = { k: "void" }
const opt = (some: TsirType, none: "undef" | "null" | "both"): TsirType => ({ k: "option", some, none }) as TsirType
const fnType = (params: TsirType[]): TsirType => ({ k: "fn", params, result: NUM, throws: null }) as TsirType
const TUPLE: TsirType = { k: "tuple", elems: [NUM, NUM], readonly: false } as TsirType
const v = (name: string, type: TsirType): TsirExpr => e({ k: "var", ref: `l:${name}`, type })
const one = e({ k: "lit", value: 1, type: NUM })
const nul = e({ k: "lit", value: null, type: NULL })
const und = e({ k: "libConst", model: "lib:es/undefined#value", type: UNDEF })
const eq = (l: TsirExpr, r: TsirExpr, negate = false): TsirExpr => e({ k: "eq", strict: true, negate, l, r, type: BOOL })

const run = (expr: TsirExpr, options: OneOptions = {}): Translated => translateOne({ expr }, options)
const body = (expr: TsirExpr, options: OneOptions = {}): string => {
  const t = run(expr, options)
  expect(t.outcome.status).toBe("emitted")
  return t.bodyLines.join("\n")
}
/** The emitted function's value: the term after its final `return`. */
const value = (expr: TsirExpr, options: OneOptions = {}): string => {
  const lines = body(expr, options).split("\n")
  return lines[lines.length - 1]!.replace(/^return /, "")
}
const refusal = (expr: TsirExpr, options: OneOptions = {}): string => {
  const { outcome } = run(expr, options)
  return outcome.status === "refused" ? `${outcome.code}: ${outcome.detail}` : `emitted`
}
/** A `T | null | undefined` value (`TsLean.Nilable`, T-P6-56) compared with anything but a nil constant. */
const BOTH_OTHER = "TSL-E500: `===` / `!==` of a `T | null | undefined` value with anything but `null` or `undefined` has no emission (test the nils first)"

describe("a variable read as a function value", () => {
  const FN0 = fnType([])
  const zero = functionOf("input.ts", "zero", { result: NUM, body: [{ k: "return", value: one } as unknown as TsirStmt] })
  const unary = functionOf("input.ts", "unary", { params: { a: NUM }, result: NUM, body: [{ k: "return", value: one } as unknown as TsirStmt] })
  const mod = (name: string, type: TsirType): TsirExpr => e({ k: "var", ref: `v:input.ts#${name}`, type })

  it("is the thunk `fun () => f` for a module function of no parameter", () => {
    expect(value(mod("zero", FN0), { functions: [zero] })).toBe("(fun () => TsLeanCorpus.Input.zero)")
  })

  it("is the function itself for a module function of one parameter", () => {
    expect(value(mod("unary", fnType([NUM])), { functions: [unary] })).not.toContain("fun () =>")
  })

  it("drops the argument where the read's own function type takes a parameter and the function of the module takes none (T-P6-262)", () => {
    expect(value(mod("zero", fnType([NUM])), { functions: [zero] })).toMatch(/^\(fun \((\w+) : TsLean\.JsNum\) => \(fun \(\) => TsLeanCorpus\.Input\.zero\) \(\)\)$/)
  })

  it("is the local itself for a parameter of a no-parameter function type (no module signature)", () => {
    expect(value(v("g", FN0), { params: { g: FN0 } })).toBe("g")
  })
})

describe("number relations", () => {
  it("emits `ne` as the negation of the strictEq it binds, and `eq` without one", () => {
    const ne = body(e({ k: "num", op: "ne", args: [v("n", NUM), v("m", NUM)], type: BOOL }), { params: { n: NUM, m: NUM } }).split("\n")
    const bound = /^let (\S+) ← TsLean\.JsNum\.strictEq n m$/.exec(ne[0]!)
    expect(bound).not.toBeNull()
    expect(ne[1]).toBe(`return (!${bound![1]})`)
    const eqLines = body(e({ k: "num", op: "eq", args: [v("n", NUM), v("m", NUM)], type: BOOL }), { params: { n: NUM, m: NUM } }).split("\n")
    expect(eqLines[eqLines.length - 1]).not.toContain("!")
  })
})

describe("string concatenation", () => {
  const concat = (parts: TsirExpr[]): TsirExpr => e({ k: "strConcat", parts, type: STR })

  it("of no part is the empty string, as the literal \"\" is", () => {
    expect(value(concat([]))).toBe(value(e({ k: "lit", value: "", type: STR })))
  })

  it("binds a fallible ToString part and lifts it with JsString.ofUtf16", () => {
    const lines = body(concat([e({ k: "lit", value: "a", type: STR }), v("n", NUM)]), { params: { n: NUM } }).split("\n")
    const bound = /^let ([A-Za-z_][\w']*) ← TsLean\.JsNum\.toJsString n$/.exec(lines[0]!)
    expect(bound).not.toBeNull()
    expect(lines[1]).toBe(`return (TsLean.JsString.append (TsLean.JsString.ofUtf16 "a") (TsLean.JsString.ofUtf16 ${bound![1]}))`)
  })

  it("refuses a part with no exact ToString, naming its kind", () => {
    const ARR: TsirType = { k: "array", elem: NUM, readonly: false } as TsirType
    expect(refusal(concat([v("xs", ARR)]), { params: { xs: ARR } })).toBe("TSL-E500: a `array` value in a string concatenation has no exact ToString in the model")
  })
})

describe("strict equality with a nil constant", () => {
  it("decides two nil constants statically: equal only when they are the same nil", () => {
    expect(value(eq(nul, und))).toBe("false")
    expect(value(eq(und, nul))).toBe("false")
    expect(value(eq(nul, nul))).toBe("true")
    expect(value(eq(und, und))).toBe("true")
    expect(value(eq(nul, und, true))).toBe("true")
    expect(value(eq(nul, nul, true))).toBe("false")
  })

  it("decides two nil constants statically whatever type the literal is recorded at", () => {
    expect(value(eq(e({ k: "lit", value: null, type: opt(NUM, "null") }), nul))).toBe("true")
    expect(value(eq(nul, e({ k: "lit", value: null, type: opt(NUM, "null") })))).toBe("true")
  })

  it("tests the option's own absent value with isNone, whichever side the nil is on", () => {
    const params = { x: opt(NUM, "null") }
    expect(value(eq(v("x", opt(NUM, "null")), nul), { params })).toBe("(x).isNone")
    expect(value(eq(nul, v("x", opt(NUM, "null"))), { params })).toBe("(x).isNone")
    expect(value(eq(v("x", opt(NUM, "null")), nul, true), { params })).toBe("(!(x).isNone)")
    expect(value(eq(nul, v("x", opt(NUM, "null")), true), { params })).toBe("(!(x).isNone)")
  })

  it("is statically false against the other nil than the option's", () => {
    const params = { x: opt(NUM, "null") }
    expect(value(eq(v("x", opt(NUM, "null")), und), { params })).toBe("false")
    expect(value(eq(und, v("x", opt(NUM, "null")), true), { params })).toBe("true")
  })

  it("reads a local narrowed to its payload as the Lean option itself, whichever side the nil is on", () => {
    const params = { x: opt(NUM, "null") }
    expect(body(eq(v("x", NUM), nul), { params })).toBe("return (x).isNone")
    expect(body(eq(nul, v("x", NUM)), { params })).toBe("return (x).isNone")
  })

  it("unwraps a narrowed local compared with a value that is not nil", () => {
    const lines = body(eq(v("x", NUM), one), { params: { x: opt(NUM, "null") } }).split("\n")
    const bound = /^let (\S+) ← x\.getDM /.exec(lines[0]!)
    expect(bound).not.toBeNull()
    expect(lines[1]).toBe(`return (${bound![1]} == (TsLean.JsNum.int 1))`)
  })

  it("decides a nil-typed value statically by its own nil", () => {
    for (const [type, nil] of [[UNDEF, "undef"], [NULL, "null"]] as const) {
      const params = { u: type }
      expect(value(eq(v("u", type), und), { params })).toBe(String(nil === "undef"))
      expect(value(eq(v("u", type), nul), { params })).toBe(String(nil === "null"))
      expect(value(eq(nul, v("u", type)), { params })).toBe(String(nil === "null"))
      expect(value(eq(v("u", type), und, true), { params })).toBe(String(nil !== "undef"))
    }
  })

  it("decides nothing of a `void`, which may be any value (T-P6-262)", () => {
    for (const test of [eq(v("u", VOID), und), eq(nul, v("u", VOID)), eq(v("u", VOID), und, true)]) {
      expect(run(test, { params: { u: VOID } }).outcome).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringContaining("a value of type `void` is read") })
    }
  })

  it("decides a never-nullish value statically, keeping the value's own evaluation", () => {
    const sum = e({ k: "num", op: "add", args: [v("n", NUM), one], type: NUM })
    const lines = body(eq(sum, nul), { params: { n: NUM } }).split("\n")
    expect(lines[0]).toMatch(/^let \S+ ← TsLean\.JsNum\.add n \(TsLean\.JsNum\.int 1\)$/)
    expect(lines[1]).toBe("return false")
    expect(value(eq(v("s", STR), und, true), { params: { s: STR } })).toBe("true")
  })

  it("refuses a value whose type is not known never-nullish, and does not decide it statically (Lean has no term for it, T-P6-740)", () => {
    const OPAQUE = { k: "opaque", origin: { k: "lib", name: "Thing" } } as unknown as TsirType
    for (const nil of [nul, und]) expect(refusal(eq(v("g", OPAQUE), nil), { params: { g: OPAQUE } })).toMatch(/^TSL-E500: `===` \/ `!==` of a /)
  })

  // The option is the read's own type (a local declared at its payload), so the declaration's signature, which would
  // refuse it first, does not stand between the comparison and the guard.
  it("tests the one nil it names on an option whose none is both nils (T-P6-56), on either side", () => {
    const BOTH = opt(NUM, "both")
    expect(value(eq(v("x", BOTH), nul), { params: { x: BOTH } })).toBe("(TsLean.Nilable.isNull x)")
    expect(value(eq(und, v("x", BOTH)), { params: { x: BOTH } })).toBe("(TsLean.Nilable.isUndef x)")
    expect(value(eq(v("x", BOTH), nul, true), { params: { x: BOTH } })).toBe("(!(TsLean.Nilable.isNull x))")
  })
})

describe("strict equality of two options whose absent values differ", () => {
  const params = (some: TsirType) => ({ a: opt(some, "null"), b: opt(some, "undef") })
  const a = (some: TsirType) => v("a", opt(some, "null"))
  const b = (some: TsirType) => v("b", opt(some, "undef"))
  const ident = "([A-Za-z_][\\w']*)"

  it("matches two present payloads, never two absent ones", () => {
    const t = value(eq(a(STR), b(STR)), { params: params(STR) })
    const m = new RegExp(`^\\(match a, b with \\| some ${ident}, some ${ident} => \\1 == \\2 \\| _, _ => false\\)$`).exec(t)
    expect(m).not.toBeNull()
    expect(m![1]).not.toBe(m![2])
    expect(value(eq(a(STR), b(STR), true), { params: params(STR) })).toBe(`(!${t})`)
  })

  it("compares two present numbers with JsNum.strictEq", () => {
    const lines = body(eq(a(NUM), b(NUM)), { params: params(NUM) }).split("\n")
    const head = new RegExp(`^let ${ident} ← match a, b with$`).exec(lines[0]!)
    expect(head).not.toBeNull()
    const arm = new RegExp(`^  \\| some ${ident}, some ${ident} => TsLean\\.JsNum\\.strictEq \\1 \\2$`).exec(lines[1]!)
    expect(arm).not.toBeNull()
    expect(arm![1]).not.toBe(arm![2])
    expect(lines.slice(2)).toEqual(["  | _, _ => pure false", `return ${head![1]}`])
    const negated = body(eq(a(NUM), b(NUM), true), { params: params(NUM) }).split("\n")
    expect(negated[negated.length - 1]).toBe(`return (!${head![1]})`)
  })

  it("compares two options of the same absent value directly", () => {
    const p = { a: opt(STR, "null"), b: opt(STR, "null") }
    expect(value(eq(v("a", opt(STR, "null")), v("b", opt(STR, "null"))), { params: p })).toBe("(a == b)")
  })

  it("is refused (TSL-E500) when either option's none is both nils (T-P6-56)", () => {
    const BOTH = opt(STR, "both")
    expect(refusal(eq(v("a", BOTH), b(STR)), { params: { a: BOTH, b: opt(STR, "undef") } })).toBe(BOTH_OTHER)
    expect(refusal(eq(a(STR), v("b", BOTH)), { params: { a: opt(STR, "null"), b: BOTH } })).toBe(BOTH_OTHER)
  })
})

describe("strict equality on a union of primitive members", () => {
  const SUM_ID = "t:input.ts#Sum"
  const sum: TsirTypeDecl = { k: "typeofUnion", id: SUM_ID, name: "Sum", members: [NUM, STR] } as unknown as TsirTypeDecl
  const SUM = { k: "ref", decl: SUM_ID } as TsirType

  it("compares by constructor, not with BEq on the union", () => {
    const t = body(eq(v("u", SUM), one), { params: { u: SUM }, types: [sum] })
    expect(t).toContain("match u with")
    expect(t).not.toContain("u == ")
  })
})

describe("strict equality on a tuple", () => {
  const DETAIL = "TSL-E500: `===` / `!==` on a tuple compares identity in JavaScript, and a Lean product has none: no emission"

  it("refuses two tuples, also when one may be absent, on either side", () => {
    const params = { t: TUPLE, o: opt(TUPLE, "undef") }
    for (const [l, r] of [["t", "t"], ["t", "o"], ["o", "t"]] as const) expect(refusal(eq(v(l, params[l]), v(r, params[r])), { params }), `${l} ${r}`).toBe(DETAIL)
  })

  it("refuses a tuple against a value of another type for the types (T-P6-740), whichever side the tuple is on", () => {
    const params = { t: TUPLE, n: NUM }
    const of = (l: string, r: string) => `TSL-E500: \`===\` / \`!==\` of a \`${l}\` and a \`${r}\` has no emission: Lean compares two values of one type only`
    expect(refusal(eq(v("t", TUPLE), v("n", NUM)), { params })).toBe(of("tuple", "num"))
    expect(refusal(eq(v("n", NUM), v("t", TUPLE)), { params })).toBe(of("num", "tuple"))
  })
})
