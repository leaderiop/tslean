import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirFunction, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import * as BW from "./support/backward-module.ts"
import { functionOf, moduleOf, translateOne } from "./support/translate-one.ts"

/** In-process coverage of `src/expr.ts` slice s07 (T-P2-89: `thunkList`'s doc comment … the line before
 * `assertNoNestedOption`'s doc comment) for its Stryker run. Each case states an emitter rule, read from the exact Lean
 * the emitter writes:
 * - a chain of at least `FLAT_CHAIN_MIN` (8) operands of one operator is flat (T-OUT-23): a pure term over a list, or
 *   one binding over thunks run left to right that stop at the first decisive one; an operand that writes a local keeps
 *   the nested emission (`writesLocal`); only nodes of the chain's own operator and type join it;
 * - `a || b` / `a && b` over values that are not booleans (ECMA-262 §13.13): the left value is bound once and tested by
 *   its own ToBoolean (§7.1.2) in the shape it landed in, `b` runs only on the path that reaches it, and a shape with no
 *   test is refused `TSL-E500` (T-FLOW-32);
 * - a part of a string concatenation is its ToString (ECMA-262 §7.1.17), or refused `TSL-E500` without an exact one;
 * - `a[i]` / `s[i]` (T-BLT-13) is a pure `Option` lookup; an optional-chain receiver short-circuits the index; an element
 *   `undefined` and a missing index are one value (T-BLT-15), an element `null` is another one (T-P6-792), and an option of an option is refused. */

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const e = (fields: Record<string, unknown>, type: TsirType): TsirExpr => ({ type, span: SPAN, ...fields }) as unknown as TsirExpr

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const opt = (some: TsirType, none: "undef" | "null" | "both" = "undef"): TsirType => ({ k: "option", some, none }) as TsirType
const OPT_NUM = opt(NUM)
const OPT_STR = opt(STR)
const OPT_BOOL = opt(BOOL)
const OPAQUE = { k: "opaque", origin: { k: "lib", module: "x", name: "Q" } } as unknown as TsirType
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:input.ts#${name}` })
const arr = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false }) as unknown as TsirType
const lit = (value: string | number | boolean): TsirExpr => e({ k: "lit", value }, { k: "lit", value } as TsirType)

const TYPES: readonly TsirTypeDecl[] = [
  { k: "typeofUnion", id: "t:input.ts#Prim", name: "Prim", members: [STR, NUM, BOOL] } as unknown as TsirTypeDecl,
  { k: "typeofUnion", id: "t:input.ts#LitPrim", name: "LitPrim", members: [{ k: "lit", value: "a" }, NUM] } as unknown as TsirTypeDecl,
  { k: "typeofUnion", id: "t:input.ts#ListPrim", name: "ListPrim", members: [NUM, { k: "array", elem: STR, readonly: true }] } as unknown as TsirTypeDecl,
  { k: "typeofUnion", id: "t:input.ts#NS", name: "NS", members: [STR, NUM] } as unknown as TsirTypeDecl,
  { k: "alias", id: "t:input.ts#Name", name: "Name", target: STR } as unknown as TsirTypeDecl,
  { k: "alias", id: "t:input.ts#Flag", name: "Flag", target: BOOL } as unknown as TsirTypeDecl,
  { k: "alias", id: "t:input.ts#Nums", name: "Nums", target: arr(OPT_NUM) } as unknown as TsirTypeDecl,
  { k: "enum", id: "t:input.ts#Color", name: "Color", members: ["red", "blue"] } as unknown as TsirTypeDecl,
  { k: "record", id: "t:input.ts#Rec", name: "Rec", fields: [{ name: "a", type: NUM, optional: false }], exact: true } as unknown as TsirTypeDecl,
]

const thrower = (name: string, result: TsirType): TsirFunction =>
  functionOf("input.ts", name, { result, throws: STR, body: [{ k: "throw", value: e({ k: "lit", value: "x" }, STR) } as never] })
/** Fallible callees: a call of one is a monadic binding `let <name>_N ← …`. */
const CALLEES = [thrower("mkNum", NUM), thrower("mkOpt", OPT_NUM), thrower("mkBool", BOOL), thrower("mkStr", STR)]
const call = (name: string, type: TsirType): TsirExpr => e({ k: "call", callee: `v:input.ts#${name}`, args: [] }, type)
const v = (name: string, type: TsirType): TsirExpr => e({ k: "var", ref: `l:${name}` }, type)
const logic = (op: string, l: TsirExpr, r: TsirExpr, type: TsirType): TsirExpr => e({ k: "logic", op, l, r }, type)
/** `ops[0] op ops[1] op …`, left-nested as the parser builds it, every node of type `type`. */
const chain = (op: string, ops: readonly TsirExpr[], type: TsirType): TsirExpr => ops.slice(1).reduce((acc, r) => logic(op, acc, r, type), ops[0]!)
const many = (prefix: string, n: number, type: TsirType): TsirExpr[] => Array.from({ length: n }, (_, i) => v(`${prefix}${i}`, type))
const index = (a: TsirExpr, i: TsirExpr, type: TsirType): TsirExpr => e({ k: "index", arr: a, index: i }, type)
const concat = (...parts: TsirExpr[]): TsirExpr => e({ k: "strConcat", parts }, STR)

const PARAMS: Readonly<Record<string, TsirType>> = {
  s: STR,
  n: NUM,
  c: BOOL,
  o: OPT_NUM,
  os: OPT_STR,
  ob: OPT_BOOL,
  on: opt(NUM, "null"),
  q: OPAQUE,
  oq: opt(OPAQUE),
  nm: ref("Name"),
  col: ref("Color"),
  bi: { k: "bigint" },
  xs: arr(NUM),
  ys: arr(OPT_NUM),
  oxs: opt(arr(NUM)),
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`b${i}`, BOOL])),
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`o${i}`, OPT_NUM])),
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`n${i}`, NUM])),
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`s${i}`, OPT_STR])),
  u: { k: "undef" },
  f: ref("Flag"),
}

function translated(expr: TsirExpr, params: Readonly<Record<string, TsirType>> = PARAMS) {
  return translateOne({ expr }, { types: TYPES, params, functions: CALLEES, throws: STR })
}
const lines = (expr: TsirExpr, params?: Readonly<Record<string, TsirType>>): readonly string[] => translated(expr, params).bodyLines
/** The returned term of an expression that binds nothing. */
function term(expr: TsirExpr, params?: Readonly<Record<string, TsirType>>): string {
  const all = lines(expr, params)
  expect(all).toHaveLength(1)
  return all[0]!.replace(/^return /, "")
}
const refusal = (expr: TsirExpr, params?: Readonly<Record<string, TsirType>>) => {
  const { outcome } = translated(expr, params)
  return { status: outcome.status, code: (outcome as { code?: string }).code, detail: (outcome as { detail?: string }).detail }
}
const refused = (detail: string) => ({ status: "refused", code: "TSL-E500", detail })

const TRUTHY_NUM = (x: string): string => `(match ${x} with | TsLean.JsNum.int 0 => false | TsLean.JsNum.negZero => false | TsLean.JsNum.nan => false | _ => true)`
const JS = (s: string): string => `(TsLean.JsString.ofUtf16 "${s}")`
const FAIL = "(TsLean.failModel TsLean.ModelError.unsupported)"

describe("long chains are flat (T-OUT-23)", () => {
  it("a node of another operator is one operand of the chain, emitted whole", () => {
    expect(term(chain("or", [...many("b", 7, BOOL), logic("and", v("c", BOOL), v("b8", BOOL), BOOL)], BOOL))).toBe("(_root_.List.or [b0, b1, b2, b3, b4, b5, b6, (c && b8)])")
  })

  it("`||` over numbers is not a boolean chain: it stays the nested value emission, each operand tested by ToBoolean", () => {
    const all = lines(chain("or", many("n", 8, NUM), NUM))
    expect(all[0]).toBe("let or_l_1 := n0")
    expect(all).toHaveLength(8)
    expect(all.at(-1)).toBe(`return (if ${TRUTHY_NUM("or_l_7")} then or_l_7 else n7)`)
    expect(all.join("\n")).not.toContain("_root_.List")
  })

  it("a pure `??` chain over options at an option result is the first present value of the list", () => {
    expect(term(chain("nullish", many("o", 8, OPT_NUM), OPT_NUM))).toBe("(_root_.List.findSome? (fun o => o) [o0, o1, o2, o3, o4, o5, o6, o7])")
  })

  it("`ob || b1`, an optional boolean left operand, is not a boolean node: it is one operand of the chain, unwrapped first", () => {
    const value = chain("or", [logic("or", v("ob", OPT_BOOL), v("b1", BOOL), BOOL), ...many("b", 9, BOOL).slice(2)], BOOL)
    expect(lines(value)).toEqual([
      "let or_l_1 := ob",
      "let or_3 : Bool ← if (_root_.Option.any (fun (present_2 : Bool) => present_2) or_l_1) then do",
      `    or_l_1.getDM ${FAIL}`,
      "  else do",
      "    pure b1",
      "return (_root_.List.or [or_3, b2, b3, b4, b5, b6, b7, b8])",
    ])
  })

  it("a `??` node whose left operand is never absent, or is the absent value itself, is one operand of the chain", () => {
    const rest = many("o", 9, OPT_NUM).slice(2)
    expect(term(chain("nullish", [logic("nullish", v("n", NUM), v("o1", OPT_NUM), OPT_NUM), ...rest], OPT_NUM))).toBe("(_root_.List.findSome? (fun o => o) [(some n), o2, o3, o4, o5, o6, o7, o8])")
    expect(term(chain("nullish", [logic("nullish", v("u", { k: "undef" }), v("o1", OPT_NUM), OPT_NUM), ...rest], OPT_NUM))).toBe(
      "(_root_.List.findSome? (fun o => o) [(match none with | some present_1 => some present_1 | none => o1), o2, o3, o4, o5, o6, o7, o8])",
    )
  })

  it("a node of the chain's operator at another type is one operand, converted to the chain's type", () => {
    const NS = opt(ref("NS"))
    const value = chain("nullish", [logic("nullish", v("o0", OPT_NUM), v("o1", OPT_NUM), OPT_NUM), ...many("s", 9, OPT_STR).slice(2)], NS)
    const str = (x: string) => `(_root_.Option.map (fun x => (TsLeanCorpus.Input.Sum_NS.string x)) ${x})`
    expect(term(value)).toBe(
      `(_root_.List.findSome? (fun o => o) [(_root_.Option.map (fun x => (TsLeanCorpus.Input.Sum_NS.number x)) (match o0 with | some present_1 => some present_1 | none => o1)), ${["s2", "s3", "s4", "s5", "s6", "s7", "s8"].map(str).join(", ")}])`,
    )
  })

  it("a fallible operand makes the chain one binding over thunks, one per operand, in source order", () => {
    const thunk = (x: string) => ["    fun (_ : Unit) => do", `      pure ${x},`]
    const fallible = ["    fun (_ : Unit) => do", "      let mkBool_1 ← TsLeanCorpus.Input.mkBool", "      pure mkBool_1,"]
    const tail = [...thunk("b0"), ...thunk("b1"), ...thunk("b2"), "    fun (_ : Unit) => do", "      pure b3]"]
    const operands = [...many("b", 3, BOOL), call("mkBool", BOOL), ...many("b", 4, BOOL)]
    expect(lines(chain("or", operands, BOOL))).toEqual([
      "let or_2 ← _root_.List.anyM (fun x => x ()) [",
      ...thunk("b0"), ...thunk("b1"), ...thunk("b2"), ...fallible, ...tail,
      "return or_2",
    ])
    expect(lines(chain("and", operands, BOOL))).toEqual([
      "let and_2 ← _root_.List.allM (fun x => x ()) [",
      ...thunk("b0"), ...thunk("b1"), ...thunk("b2"), ...fallible, ...tail,
      "return and_2",
    ])
  })

  it("a fallible last operand of a `??` chain runs in the last thunk of `findSomeM?`", () => {
    const all = lines(chain("nullish", [...many("o", 7, OPT_NUM), call("mkOpt", OPT_NUM)], OPT_NUM))
    expect(all[0]).toBe("let nullish_2 ← _root_.List.findSomeM? (fun x => x ()) [")
    expect(all.slice(-4)).toEqual(["    fun (_ : Unit) => do", "      let mkOpt_1 ← TsLeanCorpus.Input.mkOpt", "      pure mkOpt_1]", "return nullish_2"])
  })

  describe("an operand that writes a local back keeps the nested emission (`writesLocal`)", () => {
    const OB = BW.OPT
    const bump = BW.call("bump", [BW.local("c", BW.COUNTER)], NUM)
    const bumpOpt = BW.call("bumpOpt", [BW.local("c", BW.COUNTER)], OB)
    const module = (value: TsirExpr, result: TsirType, params: readonly (readonly [string, TsirType])[]): TsirModule =>
      moduleOf(BW.REL, {
        types: BW.TYPES,
        functions: [
          BW.fn("probe", params, result, [BW.let_("c", BW.COUNTER, BW.counterOf(0)), BW.ret(value)]),
          BW.fn("bump", BW.C, NUM, [BW.bumpCounter("c"), BW.ret(BW.cn("c"))], { mutates: ["c"] }),
          BW.fn("bumpOpt", BW.C, OB, [BW.bumpCounter("c"), BW.ret(BW.cn("c"))], { mutates: ["c"] }),
        ],
      })
    const bodyOf = (m: TsirModule): readonly string[] => translateOne({ module: m }).bodyLines
    const settle = (fn: string, indent: string): string[] =>
      [
        `let out_2 ← TsLean.Backward.settle (TsLeanCorpus.Packages.Translate.Test.Fixtures.Backward.Probes.${fn} c)`,
        `let ${fn}_3 ← match out_2 with`,
        "  | .ok (res_4, post_6) => do",
        "      c := post_6",
        "      pure res_4",
        "  | .error (err_5, post_7) => do",
        "      c := post_7",
        "      throwJs err_5",
      ].map((l) => indent + l)
    const bs = Array.from({ length: 8 }, (_, i) => BW.local(`b${i}`, BOOL))
    const boolParams = bs.map((_, i) => [`b${i}`, BOOL] as const)
    const COUNTER0 = "let mut c := ({ n := (TsLean.JsNum.int 0) } : TsLeanCorpus.Packages.Translate.Test.Fixtures.Backward.Probes.Record_Counter)"

    it("`||`: the write-back runs only when the earlier operands are false, then the rest is the nested `||`", () => {
      const value = chain("or", [bs[0]!, BW.num("gt", bump, BW.lit(0)), ...bs.slice(2)], BOOL)
      expect(bodyOf(module(value, BOOL, boolParams))).toEqual([
        COUNTER0,
        "let or_9 ← if b0 then do",
        "    pure true",
        "  else do",
        ...settle("bump", "    "),
        "    let gt_8 ← TsLean.JsNum.gt bump_3 (TsLean.JsNum.int 0)",
        "    pure gt_8",
        "return ((((((or_9 || b2) || b3) || b4) || b5) || b6) || b7)",
      ])
    })

    it("`&&`: the write-back runs only when the earlier operands are true", () => {
      const value = chain("and", [bs[0]!, BW.num("gt", bump, BW.lit(0)), ...bs.slice(2)], BOOL)
      expect(bodyOf(module(value, BOOL, boolParams))).toEqual([
        COUNTER0,
        "let and_9 ← if b0 then do",
        ...settle("bump", "    "),
        "    let gt_8 ← TsLean.JsNum.gt bump_3 (TsLean.JsNum.int 0)",
        "    pure gt_8",
        "  else do",
        "    pure false",
        "return ((((((and_9 && b2) && b3) && b4) && b5) && b6) && b7)",
      ])
    })

    it("`??`: the write-back runs only when the earlier operands are absent", () => {
      const os = Array.from({ length: 8 }, (_, i) => BW.local(`o${i}`, OB))
      const value = chain("nullish", [os[0]!, bumpOpt, ...os.slice(2)], OB)
      const all = bodyOf(module(value, OB, os.map((_, i) => [`o${i}`, OB] as const)))
      expect(all.slice(0, 13)).toEqual([
        COUNTER0,
        "let nullish_9 ← match o0 with",
        "  | some present_8 => pure (some present_8)",
        "  | none => do",
        ...settle("bumpOpt", "    "),
        "    pure bumpOpt_3",
      ])
      expect(all[13]).toMatch(/^return \(match \(match .* \| none => o7 : \(Option TsLean\.JsNum\)\)$/)
      expect(all.join("\n")).not.toContain("_root_.List")
    })
  })
})

describe("`a || b` / `a && b` over values that are not booleans", () => {
  it("`n || m` keeps `n` when it is truthy; `n && m` takes `m` when `n` is truthy", () => {
    expect(lines(logic("or", v("n", NUM), v("n1", NUM), NUM))).toEqual(["let or_l_1 := n", `return (if ${TRUTHY_NUM("or_l_1")} then or_l_1 else n1)`])
    expect(lines(logic("and", v("n", NUM), v("n1", NUM), NUM))).toEqual(["let and_l_1 := n", `return (if ${TRUTHY_NUM("and_l_1")} then n1 else and_l_1)`])
  })

  it("a fallible `b` runs only on the path that reaches it", () => {
    const mk = ["    let mkNum_1 ← TsLeanCorpus.Input.mkNum", "    pure mkNum_1"]
    expect(lines(logic("or", v("n", NUM), call("mkNum", NUM), NUM))).toEqual([
      "let or_l_2 := n",
      `let or_3 : TsLean.JsNum ← if ${TRUTHY_NUM("or_l_2")} then do`,
      "    pure or_l_2",
      "  else do",
      ...mk,
      "return or_3",
    ])
    expect(lines(logic("and", v("n", NUM), call("mkNum", NUM), NUM))).toEqual([
      "let and_l_2 := n",
      `let and_3 : TsLean.JsNum ← if ${TRUTHY_NUM("and_l_2")} then do`,
      ...mk,
      "  else do",
      "    pure and_l_2",
      "return and_3",
    ])
  })

  it("an optional `a` of `a || b` at a non-optional result is unwrapped when truthy (present), else `b`", () => {
    const test = `(_root_.Option.any (fun (present_2 : TsLean.JsNum) => ${TRUTHY_NUM("present_2")}) or_l_1)`
    expect(lines(logic("or", v("o", OPT_NUM), v("n", NUM), NUM))).toEqual([
      "let or_l_1 := o",
      `let or_3 : TsLean.JsNum ← if ${test} then do`,
      `    or_l_1.getDM ${FAIL}`,
      "  else do",
      "    pure n",
      "return or_3",
    ])
  })

  it("a `boolean || number` is a union value tested by the left operand's own tag; the other arms test their own member", () => {
    const arms = `| .string v => (!v.units.isEmpty) | .number v => ${TRUTHY_NUM("v")} | .boolean v => v`
    expect(lines(logic("or", v("c", BOOL), v("n", NUM), ref("Prim")))).toEqual([
      "let or_l_1 := (TsLeanCorpus.Input.Sum_Prim.boolean c)",
      `return (if (_root_.Option.any (fun (present_2 : TsLeanCorpus.Input.Sum_Prim) => (match present_2 with ${arms})) (some or_l_1)) then or_l_1 else (TsLeanCorpus.Input.Sum_Prim.number n))`,
    ])
  })

  it("the left operand's own arm tests its own type, not the result's member: `s || n` at `\"a\" | number` tests `s` for emptiness", () => {
    const all = lines(logic("or", v("s", STR), v("n", NUM), ref("LitPrim")))
    expect(all[1]).toContain(`(match present_2 with | .string v => (!v.units.isEmpty) | .number v => ${TRUTHY_NUM("v")})`)
  })

  it("an arm whose test does not read the payload binds `_`", () => {
    const list = { k: "array", elem: STR, readonly: true } as TsirType
    const all = lines(logic("or", v("n", NUM), v("xs", list), ref("ListPrim")), { ...PARAMS, xs: list })
    expect(all[1]).toContain(`(match present_2 with | .number v => ${TRUTHY_NUM("v")} | .object _ => true)`)
  })

  it("an optional `a` held as a union variant is tested by its own tag inside the option", () => {
    const arms = `| .string v => (!v.units.isEmpty) | .number v => ${TRUTHY_NUM("v")} | .boolean v => v`
    expect(lines(logic("or", v("o", OPT_NUM), call("mkStr", STR), ref("Prim")))).toEqual([
      "let or_l_2 := (_root_.Option.map (fun x => (TsLeanCorpus.Input.Sum_Prim.number x)) o)",
      `let or_4 : TsLeanCorpus.Input.Sum_Prim ← if (_root_.Option.any (fun (present_3 : TsLeanCorpus.Input.Sum_Prim) => (match present_3 with ${arms})) or_l_2) then do`,
      `    or_l_2.getDM ${FAIL}`,
      "  else do",
      "    let mkStr_1 ← TsLeanCorpus.Input.mkStr",
      "    pure (TsLeanCorpus.Input.Sum_Prim.string mkStr_1)",
      "return or_4",
    ])
  })

  it("a left operand with no ToBoolean is refused TSL-E500, also inside an option", () => {
    expect(refusal(logic("or", v("q", OPAQUE), v("q", OPAQUE), OPAQUE))).toEqual(refused("the truthiness of a `opaque` value is not decided by its static type"))
    expect(refusal(logic("or", v("oq", opt(OPAQUE)), v("q", OPAQUE), OPAQUE))).toEqual(refused("the truthiness of a `option` value is not decided by its static type"))
  })

  it("`c && f` whose result is an alias of `boolean` has no test over the landed value: refused TSL-E500", () => {
    expect(refusal(logic("and", v("c", BOOL), v("f", ref("Flag")), ref("Flag")))).toEqual(
      refused("the left operand of `&&` (`Bool`) lands at the result's `TsLeanCorpus.Input.Alias_Flag`, neither its own Lean type, an `Option` of it, nor a variant of a union: no single Lean carrier"),
    )
  })

  it("a left operand landing at a carrier that is neither its own type, an option of it, nor a union variant is refused TSL-E500", () => {
    expect(refusal(logic("or", v("s", STR), v("nm", ref("Name")), ref("Name")))).toEqual(
      refused("the left operand of `||` (`TsLean.JsString`) lands at the result's `TsLeanCorpus.Input.Alias_Name`, neither its own Lean type, an `Option` of it, nor a variant of a union: no single Lean carrier"),
    )
    expect(refusal(logic("or", v("os", OPT_STR), v("nm", ref("Name")), ref("Name")))).toEqual(
      refused("the left operand of `||` (`(Option TsLean.JsString)`) lands at the result's `(Option TsLeanCorpus.Input.Alias_Name)`, neither its own Lean type, an `Option` of it, nor a variant of a union: no single Lean carrier"),
    )
  })
})

describe("a string concatenation part is its ToString", () => {
  it("a string, a number (bound: it can fail the model), a boolean", () => {
    expect(lines(concat(v("s", STR), v("n", NUM), v("c", BOOL)))).toEqual([
      "let str_1 ← TsLean.JsNum.toJsString n",
      `return (TsLean.JsString.append (TsLean.JsString.append s (TsLean.JsString.ofUtf16 str_1)) (if c then ${JS("true")} else ${JS("false")}))`,
    ])
  })

  it("a literal part by its value's kind", () => {
    expect(lines(concat(v("s", STR), lit("a"), lit(2), lit(true)))).toEqual([
      "let str_1 ← TsLean.JsNum.toJsString (TsLean.JsNum.int 2)",
      `return (TsLean.JsString.append (TsLean.JsString.append (TsLean.JsString.append s ${JS("a")}) (TsLean.JsString.ofUtf16 str_1)) (if true then ${JS("true")} else ${JS("false")}))`,
    ])
  })

  it("`undefined` and `null` are their names, and a `void` may be any value (T-P6-262)", () => {
    const params = { ...PARAMS, u: { k: "undef" }, vd: { k: "void" }, nl: { k: "null" } } as Record<string, TsirType>
    expect(term(concat(v("s", STR), v("u", { k: "undef" }), v("nl", { k: "null" })), params)).toBe(
      `(TsLean.JsString.append (TsLean.JsString.append s ${JS("undefined")}) ${JS("null")})`,
    )
    expect(translated(concat(v("s", STR), v("vd", { k: "void" })), params).outcome).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringMatching(/^at 1:1: a value of type `void` is read, and it may be any value/) })
  })

  it("an option is its payload's string when present, else its own absent value's name", () => {
    expect(lines(concat(v("s", STR), v("on", opt(NUM, "null")), v("ob", OPT_BOOL)))).toEqual([
      `let str_2 ← (match on with | some present_1 => TsLean.JsNum.toJsString present_1 | none => pure "null")`,
      `return (TsLean.JsString.append (TsLean.JsString.append s (TsLean.JsString.ofUtf16 str_2)) (match ob with | some present_3 => (if present_3 then ${JS("true")} else ${JS("false")}) | none => ${JS("undefined")}))`,
    ])
    expect(lines(concat(v("s", STR), v("o", OPT_NUM)))[0]).toBe(`let str_2 ← (match o with | some present_1 => TsLean.JsNum.toJsString present_1 | none => pure "undefined")`)
  })

  it("an alias of a string and an enum are the string itself; a bigint is its decimal digits", () => {
    expect(term(concat(v("s", STR), v("nm", ref("Name")), v("col", ref("Color")), v("bi", { k: "bigint" })))).toBe(
      "(TsLean.JsString.append (TsLean.JsString.append (TsLean.JsString.append s nm) col) (TsLean.JsString.ofUtf16 (_root_.Int.repr bi)))",
    )
  })

  it.each([
    ["an option of both `null` and `undefined`", opt(NUM, "both"), "option"],
    ["an array", arr(NUM), "array"],
    ["a record", ref("Rec"), "ref"],
  ] as const)("%s has no exact ToString: refused TSL-E500", (_name, type, k) => {
    expect(refusal(concat(v("s", STR), v("o", type)))).toEqual(refused(`a \`${k}\` value in a string concatenation has no exact ToString in the model`))
  })
})

describe("`a[i]` / `s[i]` is a pure lookup (T-BLT-13)", () => {
  it("an array read at its element type is narrowed, failing the model when absent", () => {
    expect(lines(index(v("xs", arr(NUM)), v("n", NUM), NUM))).toEqual([`let idx_some_1 ← (TsLean.Array.getIndex xs n).getDM ${FAIL}`, "return idx_some_1"])
  })

  it("a string read is `JsString.get`", () => {
    expect(lines(index(v("s", STR), v("n", NUM), STR))).toEqual([`let idx_some_1 ← (TsLean.JsString.get s n).getDM ${FAIL}`, "return idx_some_1"])
  })

  it("a fallible index binds before the read", () => {
    expect(lines(index(v("xs", arr(NUM)), call("mkNum", NUM), NUM))).toEqual([
      "let mkNum_1 ← TsLeanCorpus.Input.mkNum",
      `let idx_some_2 ← (TsLean.Array.getIndex xs mkNum_1).getDM ${FAIL}`,
      "return idx_some_2",
    ])
  })

  it("an optional-chain receiver short-circuits: an absent receiver is an absent element", () => {
    expect(term(index(v("oxs", opt(arr(NUM))), v("n", NUM), OPT_NUM))).toBe("_root_.Option.bind oxs (fun present_1 => TsLean.Array.getIndex present_1 n)")
    expect(term(index(v("os", OPT_STR), v("n", NUM), OPT_STR))).toBe("_root_.Option.bind os (fun present_1 => TsLean.JsString.get present_1 n)")
  })

  it("an optional-chain receiver with a fallible index runs the index only when the receiver is present", () => {
    expect(lines(index(v("oxs", opt(arr(NUM))), call("mkNum", NUM), OPT_NUM))).toEqual([
      "let idx_3 ← match oxs with",
      "  | some present_2 => do",
      "    let mkNum_1 ← TsLeanCorpus.Input.mkNum",
      "    pure (TsLean.Array.getIndex present_2 mkNum_1)",
      "  | none => pure none",
      "return idx_3",
    ])
  })

  it("an element `undefined` and a missing index are one value: the read is joined, through an alias too", () => {
    expect(term(index(v("ys", arr(OPT_NUM)), v("n", NUM), OPT_NUM))).toBe("_root_.Option.join (TsLean.Array.getIndex ys n)")
    expect(term(index(v("ys", ref("Nums")), v("n", NUM), OPT_NUM), { ...PARAMS, ys: ref("Nums") })).toBe("_root_.Option.join (TsLean.Array.getIndex ys n)")
    expect(lines(index(v("ys", arr(OPT_NUM)), v("n", NUM), NUM))).toEqual([`let idx_some_1 ← (_root_.Option.join (TsLean.Array.getIndex ys n)).getDM ${FAIL}`, "return idx_some_1"])
  })

  it("an element `null` and a missing index are two values, of a `TsLean.Nilable`, and a type that has one of the nils or none takes that part of it", () => {
    const BOTH = opt(NUM, "both")
    const read = (elem: TsirType, type: TsirType): readonly string[] => lines(index(v("ys", arr(elem)), v("n", NUM), type), { ...PARAMS, ys: arr(elem) })
    const ofNull = "(_root_.Option.elim (TsLean.Array.getIndex ys n) TsLean.Nilable.undef TsLean.Nilable.ofNullOption)"
    const ofBoth = "(_root_.Option.getD (TsLean.Array.getIndex ys n) TsLean.Nilable.undef)"
    for (const [elem, joined] of [[opt(NUM, "null"), ofNull], [BOTH, ofBoth]] as const) {
      expect(read(elem, BOTH)).toEqual([`return ${joined}`])
      expect(read(elem, NUM)).toEqual([`let idx_some_1 ← (TsLean.Nilable.val? ${joined}).getDM ${FAIL}`, "return idx_some_1"])
      expect(read(elem, opt(NUM, "null"))).toEqual([`let elem_1 ← (TsLean.Nilable.notUndef? ${joined}).getDM ${FAIL}`, "return elem_1"])
      expect(read(elem, OPT_NUM)).toEqual([`let elem_1 ← (TsLean.Nilable.notNull? ${joined}).getDM ${FAIL}`, "return elem_1"])
    }
  })

  it.each([
    ["an option of an option", opt(OPT_NUM), "an array index read over an array whose elements are options of options has a nested option type (`Option (Option _)`): `undefined` is one value in JavaScript, so the model has one absent value per type"],
  ] as const)("an element type %s is refused TSL-E500", (_name, elem, detail) => {
    expect(refusal(index(v("ys", arr(elem)), v("n", NUM), NUM), { ...PARAMS, ys: arr(elem) })).toEqual(refused(detail))
  })
})
