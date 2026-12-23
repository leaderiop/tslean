import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { functionOf, moduleOf, translateOne } from "./support/translate-one.ts"
import * as backward from "./support/backward-module.ts"

/** In-process coverage of `emitExprInner`'s arms from `spreadUpdate` to its end (`src/expr.ts`, slice s05 of the Stryker
 * raise, T-P2-87): `spreadUpdate`, `array`, `lambda`, `typeTest` and the internal error for an unknown kind. Each case
 * states an emission rule, not a mutant's text:
 * - `{ ...base, f: v }` is the Lean structure update `{ base with f := v }`, the bindings of the base and of every value
 *   hoisted before it; a tuple base has no record to update (`TSL-E500`);
 * - an array literal's element lands at the array's element type (its flow site converts it, e.g. into an option), a set
 *   element too; only a spread set is taken as itself, its values in insertion order;
 * - a lambda is a `fun … => do` block in `JsResult ε`: a parameter is spelled by its Lean local name (a shadowing binding
 *   by its unique id, `scoped-names.ts`), a `return` lands at the lambda's own result type (a bare `return` of an option
 *   result is `none`), a reassigned parameter is
 *   rebound `let mut`, a body that can fall off a non-void end ends in a model failure, an empty body is `pure ()`, and a
 *   backward call that writes back outside the lambda is `TSL-E500` naming every such local;
 * - `x._tag === "…"` is the union's tag function, a constant on a narrowed variant, and a plain field comparison on a
 *   record that is no variant; `typeof x` of a union of primitive members is its constructor's tag (T-P6-08), a type
 *   that fixes the tag decides the test statically, and an operand whose type fixes no tag (an opaque value, an option
 *   absent as both `null` and `undefined`) is `TSL-E500`. */

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const STR: TsirType = { k: "str" }
const VOID: TsirType = { k: "void" }
const OPAQUE = { k: "opaque", origin: { k: "lib", name: "X" } } as unknown as TsirType
const opt = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" }) as unknown as TsirType
const arr = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false }) as unknown as TsirType
const optBoth = (some: TsirType): TsirType => ({ k: "option", some, none: "both" }) as unknown as TsirType
const set = (elem: TsirType): TsirType => ({ k: "set", elem }) as unknown as TsirType
const tuple = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false }) as unknown as TsirType
const fnT = (params: TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null }) as unknown as TsirType
const strLit = (value: string): TsirType => ({ k: "lit", value }) as unknown as TsirType
const tid = (name: string): string => `t:input.ts#${name}`
const ref = (name: string): TsirType => ({ k: "ref", decl: tid(name), args: [] }) as unknown as TsirType

const e = (x: Record<string, unknown>, type: TsirType): TsirExpr => ({ span: SPAN, type, ...x }) as unknown as TsirExpr
const v = (name: string, type: TsirType): TsirExpr => e({ k: "var", ref: `l:${name}` }, type)
const lit = (value: unknown, type: TsirType): TsirExpr => e({ k: "lit", value }, type)
const call = (f: string, type: TsirType): TsirExpr => e({ k: "call", callee: `v:input.ts#${f}`, args: [] }, type)
const ret = (value: TsirExpr | null): TsirStmt => ({ k: "return", value }) as unknown as TsirStmt
const lambda = (params: readonly (readonly [string, string, TsirType])[], body: readonly TsirStmt[] | TsirExpr, type: TsirType): TsirExpr =>
  e({ k: "lambda", params: params.map(([id, name, t]) => ({ id: `l:${id}`, name, type: t })), body, captures: [] }, type)
const typeTest = (op: string, arg: TsirExpr, value: string | null, type: TsirType = BOOL): TsirExpr => e({ k: "typeTest", op, arg, value }, type)

const rec = (name: string, fields: readonly (readonly [string, TsirType])[]): TsirTypeDecl =>
  ({ k: "record", id: tid(name), name, exact: true, fields: fields.map(([f, type]) => ({ name: f, type, optional: false })) }) as unknown as TsirTypeDecl

/** `U = A | B` (tag `_tag`), `SN = string | number`, a record `T` with a plain `_tag` string field (no union's variant),
 * and a record `P`. */
const TYPES: readonly TsirTypeDecl[] = [
  rec("A", [["_tag", strLit("A")], ["x", NUM]]),
  rec("B", [["_tag", strLit("B")], ["y", STR]]),
  { k: "union", id: tid("U"), name: "U", tagField: "_tag", variants: [{ tag: "A", record: tid("A") }, { tag: "B", record: tid("B") }] } as unknown as TsirTypeDecl,
  { k: "typeofUnion", id: tid("SN"), name: "SN", members: [STR, NUM] } as unknown as TsirTypeDecl,
  rec("T", [["_tag", STR], ["w", NUM]]),
  rec("P", [["x", NUM], ["y", opt(NUM)]]),
]

/** A fallible callee: a call is a monadic binding (`let fn_N ← …`). */
const CALLEES = [functionOf("input.ts", "fn", { result: NUM, body: [ret(lit(0, NUM))] })]

const PARAMS: Readonly<Record<string, TsirType>> = {
  a: BOOL,
  n: NUM,
  u: ref("U"),
  va: ref("A"),
  t: ref("T"),
  sn: ref("SN"),
  osn: opt(ref("SN")),
  pt: ref("P"),
  tp: tuple(NUM, STR),
  ns: set(NUM),
  q: OPAQUE,
}

/** The probe function's body for `x` (its bindings, then `return <term>`), or `refused <code>: <detail>`. */
function body(x: TsirExpr): string {
  const one = translateOne({ expr: x }, { params: PARAMS, functions: CALLEES, types: TYPES })
  const out = one.outcome as { readonly status: string; readonly code?: string; readonly detail?: string }
  if (out.status !== "emitted") return `refused ${out.code}: ${out.detail}`
  return one.bodyLines.join("\n")
}

const str = (s: string): string => `(TsLean.JsString.ofUtf16 "${s}")`

describe("object spread update", () => {
  it("is the Lean structure update, the bindings of its values hoisted before it", () => {
    expect(body(e({ k: "spreadUpdate", base: v("pt", ref("P")), fields: [{ name: "x", value: call("fn", NUM) }] }, ref("P")))).toBe(
      ["let fn_1 ← TsLeanCorpus.Input.fn", "return ({ pt with x := fn_1 } : TsLeanCorpus.Input.Record_P)"].join("\n"),
    )
  })

  it("of a tuple base is TSL-E500: a tuple is a product, not a record", () => {
    expect(body(e({ k: "spreadUpdate", base: v("tp", tuple(NUM, STR)), fields: [] }, tuple(NUM, STR)))).toBe(
      "refused TSL-E500: the spread of a tuple into an object literal has no emission (a tuple is a product, not a record)",
    )
  })
})

describe("array literals", () => {
  it("convert each element to the array's element type at its flow site", () => {
    expect(body(e({ k: "array", items: [{ k: "item", value: v("n", NUM) }] }, arr(opt(NUM))))).toBe("return (TsLean.List.ofArray [(some n)])")
  })

  it("convert a set element too: only a spread set is taken at its own type", () => {
    expect(body(e({ k: "array", items: [{ k: "item", value: v("ns", set(NUM)) }] }, arr(opt(set(NUM)))))).toBe("return (TsLean.List.ofArray [(some ns)])")
  })

  it("take a spread set's values in insertion order", () => {
    expect(body(e({ k: "array", items: [{ k: "spread", value: v("ns", set(NUM)) }] }, arr(NUM)))).toBe(
      "return (_root_.List.filterMap (fun k => match k with | TsLean.JsKey.num x => some x | _ => none) (TsLean.JsSet.values ns))",
    )
  })
})

describe("lambdas", () => {
  it("spell a parameter by its Lean local name: a binding shadowing an outer one keeps its unique id", () => {
    expect(body(lambda([["n#2", "n", NUM]], v("n#2", NUM), fnT([NUM], NUM)))).toBe(["return (fun («n#2» : TsLean.JsNum) => do", "    pure («n#2»))"].join("\n"))
  })

  it("land a `return` at the lambda's own result type, not the enclosing function's", () => {
    expect(body(lambda([["x", "x", NUM]], [ret(v("x", NUM))], fnT([NUM], opt(NUM))))).toBe(["return (fun (x : TsLean.JsNum) => do", "    return (some x))"].join("\n"))
  })

  it("make a bare `return` of an option result `none`, by the lambda's result type, not the enclosing function's", () => {
    expect(body(lambda([], [ret(null)], fnT([], opt(NUM))))).toBe(["return (fun () => do", "    return none)"].join("\n"))
  })

  it("rebind a reassigned parameter `let mut` (a Lean parameter is immutable)", () => {
    const assign = { k: "assign", target: { k: "local", local: "l:x" }, value: lit(1, NUM) } as unknown as TsirStmt
    expect(body(lambda([["x", "x", NUM]], [assign, ret(v("x", NUM))], fnT([NUM], NUM)))).toBe(
      ["return (fun (x : TsLean.JsNum) => do", "    let mut x := x", "    x := (TsLean.JsNum.int 1)", "    return x)"].join("\n"),
    )
  })

  it("end a body that can fall off a non-void end in a model failure", () => {
    const when = { k: "if", cond: v("a", BOOL), then: [ret(v("x", NUM))], else: [] } as unknown as TsirStmt
    expect(body(lambda([["x", "x", NUM]], [when], fnT([NUM], NUM)))).toBe(
      ["return (fun (x : TsLean.JsNum) => do", "    if a then", "      return x", "    TsLean.failModel TsLean.ModelError.unsupported)"].join("\n"),
    )
  })

  it("with an empty body are `pure ()`", () => {
    expect(body(lambda([], [], fnT([], VOID)))).toBe(["return (fun () => do", "    pure ())"].join("\n"))
  })

  it("calling a backward function that writes back to enclosing locals is TSL-E500, naming each of them", () => {
    const b = backward
    const one = (k: number): TsirExpr => ({ k: "lit", value: k, type: b.NUM, span: b.SPAN }) as unknown as TsirExpr
    const setBoth = b.FUNCTIONS.find((f) => f.name === "setBoth")!
    const host = b.fn("lambdaWriteBoth", [], b.NUM, [
      b.let_("a", b.COUNTER, b.object("Counter", [["n", one(1)]])),
      b.let_("c", b.COUNTER, b.object("Counter", [["n", one(2)]])),
      b.let_("f", b.FN, b.lambda([], [b.ret(b.call("setBoth", [b.local("a", b.COUNTER), b.local("c", b.COUNTER)], b.NUM))], ["a", "c"])),
      b.ret(one(0)),
    ])
    const o = translate([moduleOf(b.REL, { types: b.TYPES, functions: [setBoth, host] })]).declarations.get(`v:${b.REL}#lambdaWriteBoth`)!
    expect(o.status === "refused" && [o.code, o.detail]).toEqual([
      "TSL-E500",
      "a call of a backward function inside a lambda writes back to `a`, `c`, a local of the enclosing scope or a parameter of the lambda (a closure cannot assign the first; the update to the second would not reach the lambda's caller)",
    ])
  })
})

describe("type tests", () => {
  it("`_tag` against no value compares the union's tag with the empty string", () => {
    expect(body(typeTest("tagEq", v("u", ref("U")), null))).toBe(`return ((TsLeanCorpus.Input.Union_U.tsTag u) == ${str("")})`)
  })

  it("`_tag` of a narrowed variant is decided statically", () => {
    expect(body(typeTest("tagEq", v("va", ref("A")), "A"))).toBe("return true")
    expect(body(typeTest("tagEq", v("va", ref("A")), "B"))).toBe("return false")
  })

  it("`_tag` of a record that is no union's variant is a plain field comparison", () => {
    expect(body(typeTest("tagEq", v("t", ref("T")), "X"))).toBe(`return (t._tag == ${str("X")})`)
  })

  it("`typeof` of a union of primitive members is its constructor's tag, and a comparison of it", () => {
    expect(body(typeTest("typeof", v("sn", ref("SN")), null, STR))).toBe("return (TsLeanCorpus.Input.Sum_SN.tsTypeof sn)")
    expect(body(typeTest("typeof", v("sn", ref("SN")), "string"))).toBe(`return ((TsLeanCorpus.Input.Sum_SN.tsTypeof sn) == ${str("string")})`)
    expect(body(typeTest("typeof", v("osn", opt(ref("SN"))), "string"))).toBe(
      `return ((match osn with | some present_1 => (TsLeanCorpus.Input.Sum_SN.tsTypeof present_1) | none => ${str("undefined")}) == ${str("string")})`,
    )
  })

  it("`typeof` of a type that fixes the tag is that tag, and a comparison with it is decided statically", () => {
    expect(body(typeTest("typeof", v("n", NUM), null, STR))).toBe(`return ${str("number")}`)
    expect(body(typeTest("typeof", v("n", NUM), "number"))).toBe("return true")
  })

  it("`typeof` of a type that fixes no tag is TSL-E500", () => {
    expect(body(typeTest("typeof", v("q", OPAQUE), null, STR))).toBe("refused TSL-E500: the type test `typeof` on a `opaque` value is not decided by its static type")
    // An option absent as both `null` and `undefined` has no fixed tag when absent, even of a union of primitive members
    // (hand-built: such an option has no Lean carrier, so it is not a parameter here; the front end refuses it, TSL-E123).
    expect(body(typeTest("typeof", v("ob", optBoth(ref("SN"))), "string"))).toBe(
      "refused TSL-E500: the type test `typeof \"string\"` on a `option` value is not decided by its static type",
    )
  })
})
