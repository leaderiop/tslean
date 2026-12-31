import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { functionOf, translateOne } from "./support/translate-one.ts"

/** In-process coverage of `emitExprInner`'s arms `logic`, `cond` and `field` (`src/expr.ts`, slice s03 of the Stryker raise,
 * T-P2-85). Each case states an emission rule, not a mutant's text:
 * - `a || b` / `a && b` over booleans are Lean's `||` / `&&`, the right operand run only on the path that reaches it; a long
 *   chain of one operator is flat (T-OUT-23); over values they are the value of an operand, the left one tested by its
 *   ToBoolean where it landed (ECMA-262 §13.13, T-FLOW-32), and a pair with no single carrier is `TSL-E500`;
 * - `a ?? b` is `a` when present, else `b` (ECMA-262 §13.13.2): `TsLean.Logic.nullish` with a thunk, a `match` when `b` is
 *   fallible or an option at an option result, and `a` alone when `a` is never nullish (T-BLT-34, T-FLOW-25);
 * - `c ? x : y` is a Lean `if` over the ToBoolean of `c`, bound when an arm is fallible; two absent arms are ascribed their
 *   option type (T-FLOW-17);
 * - `o.f` is the record projection, with the rules for a union's tag, a narrowed variant's tag, an optional chain, a tuple, a
 *   built-in `length`, an optional field read at its value type, and a union or `typeof` field read at a narrowed type
 *   (T-P2-80, T-P2-81, T-P6-08, T-P6-14, T-CHK-06, T-BLT-10). */

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const STR: TsirType = { k: "str" }
const UNDEF = { k: "undef" } as unknown as TsirType
const opt = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" }) as unknown as TsirType
const arr = (elem: TsirType): TsirType => ({ k: "array", elem }) as unknown as TsirType
const tuple = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false }) as unknown as TsirType
const strLit = (value: string): TsirType => ({ k: "lit", value }) as unknown as TsirType
const tid = (name: string): string => `t:input.ts#${name}`
const ref = (name: string): TsirType => ({ k: "ref", decl: tid(name), args: [] }) as unknown as TsirType

const e = (x: Record<string, unknown>, type: TsirType): TsirExpr => ({ span: SPAN, type, ...x }) as unknown as TsirExpr
const v = (name: string, type: TsirType): TsirExpr => e({ k: "var", ref: `l:${name}` }, type)
const lit = (value: unknown, type: TsirType): TsirExpr => e({ k: "lit", value }, type)
const undef = (): TsirExpr => lit(null, UNDEF)
const call = (f: string, type: TsirType): TsirExpr => e({ k: "call", callee: `v:input.ts#${f}`, args: [] }, type)
const logic = (op: "and" | "or" | "nullish", l: TsirExpr, r: TsirExpr, type: TsirType): TsirExpr => e({ k: "logic", op, l, r }, type)
const cond = (test: TsirExpr, then: TsirExpr, otherwise: TsirExpr, type: TsirType): TsirExpr => e({ k: "cond", test, then, else: otherwise }, type)
const field = (obj: TsirExpr, name: string, type: TsirType, optionalChain = false): TsirExpr => e({ k: "field", obj, name, optionalChain }, type)

const rec = (name: string, fields: readonly (readonly [string, TsirType, boolean?])[]): TsirTypeDecl =>
  ({ k: "record", id: tid(name), name, exact: true, fields: fields.map(([f, type, optional]) => ({ name: f, type, optional: optional ?? false })) }) as unknown as TsirTypeDecl

/** `U = A | B` (tag `_tag`), `V = C` (tag `kind`), `SN = string | number`, `ON = number | undefined`, and the record `R`
 * holding one field of each shape. */
const TYPES: readonly TsirTypeDecl[] = [
  rec("A", [["_tag", strLit("A")], ["x", NUM]]),
  rec("B", [["_tag", strLit("B")], ["y", STR]]),
  { k: "union", id: tid("U"), name: "U", tagField: "_tag", variants: [{ tag: "A", record: tid("A") }, { tag: "B", record: tid("B") }] } as unknown as TsirTypeDecl,
  rec("C", [["kind", strLit("C")], ["z", NUM]]),
  { k: "union", id: tid("V"), name: "V", tagField: "kind", variants: [{ tag: "C", record: tid("C") }] } as unknown as TsirTypeDecl,
  { k: "typeofUnion", id: tid("SN"), name: "SN", members: [STR, NUM] } as unknown as TsirTypeDecl,
  { k: "alias", id: tid("ON"), name: "ON", typeParams: [], target: opt(NUM) } as unknown as TsirTypeDecl,
  { k: "alias", id: tid("MR"), name: "MR", typeParams: [], target: opt(ref("R")) } as unknown as TsirTypeDecl,
  { k: "alias", id: tid("MT"), name: "MT", typeParams: [], target: opt(tuple(NUM, STR)) } as unknown as TsirTypeDecl,
  rec("R", [
    ["n", NUM],
    ["o", NUM, true],
    ["p", opt(NUM)],
    ["u", ref("U")],
    ["ou", ref("U"), true],
    ["sn", ref("SN")],
    ["osn", ref("SN"), true],
    ["r", ref("R2"), true],
    ["length", NUM],
  ]),
  rec("R2", [["m", NUM]]),
]

/** Fallible callees: a call is a monadic binding (`let f_N ← …`). */
const CALLEES = ([["fb", BOOL, true], ["fn", NUM, 0]] as const).map(([name, type, value]) => functionOf("input.ts", name, { result: type, body: [{ k: "return", value: lit(value, type) } as never] }))

const PARAMS: Readonly<Record<string, TsirType>> = {
  a: BOOL,
  b: BOOL,
  n: NUM,
  m: NUM,
  s: STR,
  o: opt(NUM),
  p: opt(NUM),
  q: opt(BOOL),
  u: ref("U"),
  ou: opt(ref("U")),
  va: ref("A"),
  r: ref("R"),
  or: opt(ref("R")),
  mr: ref("MR"),
  mt: ref("MT"),
  t: tuple(NUM, STR),
  ot: opt(tuple(NUM, STR)),
  xs: arr(NUM),
  oxs: opt(arr(NUM)),
  os: opt(STR),
  l: strLit("ab"),
}

/** The probe function's body for `x` (its bindings, then `return <term>`), or `refused <code>: <detail>`. */
function body(x: TsirExpr): string {
  const one = translateOne({ expr: x }, { params: PARAMS, functions: CALLEES, types: TYPES })
  const out = one.outcome as { readonly status: string; readonly code?: string; readonly detail?: string }
  if (out.status !== "emitted") return `refused ${out.code}: ${out.detail}`
  return one.bodyLines.join("\n")
}

const TRUTHY_NUM = (term: string): string => `(match ${term} with | TsLean.JsNum.int 0 => false | TsLean.JsNum.negZero => false | TsLean.JsNum.nan => false | _ => true)`
const FAIL = "(TsLean.failModel TsLean.ModelError.unsupported)"

describe("logical operators over booleans", () => {
  it("are Lean's && and || when the right operand is pure", () => {
    expect(body(logic("and", v("a", BOOL), v("b", BOOL), BOOL))).toBe("return (a && b)")
    expect(body(logic("or", v("a", BOOL), v("b", BOOL), BOOL))).toBe("return (a || b)")
  })

  it("run a fallible right operand only on the path that reaches it", () => {
    expect(body(logic("or", v("a", BOOL), call("fb", BOOL), BOOL))).toBe(
      ["let or_2 ← if a then do", "    pure true", "  else do", "    let fb_1 ← TsLeanCorpus.Input.fb", "    pure fb_1", "return or_2"].join("\n"),
    )
    expect(body(logic("and", v("a", BOOL), call("fb", BOOL), BOOL))).toBe(
      ["let and_2 ← if a then do", "    let fb_1 ← TsLeanCorpus.Input.fb", "    pure fb_1", "  else do", "    pure false", "return and_2"].join("\n"),
    )
  })

  it("emit a chain of at least eight operands flat, and a shorter one nested", () => {
    let long = v("a", BOOL)
    for (let i = 0; i < 7; i++) long = logic("or", long, v("b", BOOL), BOOL)
    expect(body(long)).toBe("return (_root_.List.or [a, b, b, b, b, b, b, b])")
    expect(body(logic("or", logic("or", v("a", BOOL), v("b", BOOL), BOOL), v("a", BOOL), BOOL))).toBe("return ((a || b) || a)")
  })
})

describe("a ?? b", () => {
  it("is Logic.nullish with a thunk over an optional left operand and a pure right one", () => {
    expect(body(logic("nullish", v("o", opt(NUM)), v("n", NUM), NUM))).toBe("return (TsLean.Logic.nullish o (fun () => n))")
  })

  it("runs a fallible right operand only in the none arm", () => {
    expect(body(logic("nullish", v("o", opt(NUM)), call("fn", NUM), NUM))).toBe(
      ["let nullish_2 ← match o with", "  | some present_3 => pure present_3", "  | none => do", "    let fn_1 ← TsLeanCorpus.Input.fn", "    pure fn_1", "return nullish_2"].join("\n"),
    )
  })

  it("is the left operand alone when it is never nullish, the right one never emitted", () => {
    expect(body(logic("nullish", v("n", NUM), call("fn", NUM), NUM))).toBe("return n")
    expect(body(logic("nullish", v("n", NUM), v("o", opt(NUM)), NUM))).toBe("return n")
  })

  it("keeps one option level over an option right operand at an option result", () => {
    expect(body(logic("nullish", v("o", opt(NUM)), v("p", opt(NUM)), opt(NUM)))).toBe("return (match o with | some present_1 => some present_1 | none => p)")
    expect(body(logic("nullish", v("o", opt(NUM)), undef(), opt(NUM)))).toBe("return (match o with | some present_1 => some present_1 | none => none)")
  })

  it("at a result typed through an alias of an option is Logic.nullish, the left operand lifted to the alias's carrier", () => {
    // The `match` form is for a result whose type is an option as written; at the alias `ON` (`number | undefined`) the left
    // operand lands at the alias's carrier, `Option (Option JsNum)`, so `Logic.nullish` returns the right operand's `Option`.
    expect(body(logic("nullish", v("o", opt(NUM)), v("p", opt(NUM)), ref("ON")))).toBe("return (TsLean.Logic.nullish (_root_.Option.map (fun x => (some x)) o) (fun () => p))")
    expect(body(logic("nullish", v("o", opt(NUM)), undef(), ref("ON")))).toBe("return (TsLean.Logic.nullish (_root_.Option.map (fun x => (some x)) o) (fun () => none))")
  })

  it("over a left operand that is the absent value itself is the option match, at an option result (T-P6-133)", () => {
    expect(body(logic("nullish", undef(), v("p", opt(NUM)), opt(NUM)))).toBe("return (match none with | some present_1 => some present_1 | none => p)")
  })

  it("keeps the conversion refusal of an operand with no conversion to the result", () => {
    expect(body(logic("nullish", v("o", opt(NUM)), v("s", STR), NUM))).toMatch(/^refused TSL-E512: /)
    expect(body(logic("nullish", v("o", opt(NUM)), v("p", opt(NUM)), NUM))).toMatch(/^refused TSL-E512: /)
  })
})

describe("logical operators over values", () => {
  it("are the value of an operand, the left one tested by its ToBoolean", () => {
    expect(body(logic("or", v("n", NUM), v("m", NUM), NUM))).toBe(`let or_l_1 := n\nreturn (if ${TRUTHY_NUM("or_l_1")} then or_l_1 else m)`)
    expect(body(logic("and", v("n", NUM), v("m", NUM), NUM))).toBe(`let and_l_1 := n\nreturn (if ${TRUTHY_NUM("and_l_1")} then m else and_l_1)`)
  })

  it("over a boolean and a non-boolean operand are value operators, not Lean's && / ||", () => {
    expect(body(logic("and", v("o", opt(NUM)), v("p", opt(NUM)), opt(NUM)))).toBe(
      `let and_l_1 := o\nreturn (if (_root_.Option.any (fun (present_2 : TsLean.JsNum) => ${TRUTHY_NUM("present_2")}) and_l_1) then p else and_l_1)`,
    )
  })

  it("bind a boolean left operand at the option of an optional result (its flow site)", () => {
    expect(body(logic("or", v("a", BOOL), v("q", opt(BOOL)), opt(BOOL)))).toBe(
      "let or_l_1 := (some a)\nreturn (if (_root_.Option.any (fun (present_2 : Bool) => present_2) or_l_1) then or_l_1 else q)",
    )
    expect(body(logic("and", v("a", BOOL), v("q", opt(BOOL)), opt(BOOL)))).toBe(
      "let and_l_1 := (some a)\nreturn (if (_root_.Option.any (fun (present_2 : Bool) => present_2) and_l_1) then q else and_l_1)",
    )
  })

  it("unwrap an optional left operand of || at a non-optional result", () => {
    expect(body(logic("or", v("o", opt(NUM)), v("n", NUM), NUM))).toBe(
      [
        "let or_l_1 := o",
        `let or_3 : TsLean.JsNum ← if (_root_.Option.any (fun (present_2 : TsLean.JsNum) => ${TRUTHY_NUM("present_2")}) or_l_1) then do`,
        `    or_l_1.getDM ${FAIL}`,
        "  else do",
        "    pure n",
        "return or_3",
      ].join("\n"),
    )
  })

  it("refuse a pair of operands with no single Lean carrier as TSL-E500, naming the operator", () => {
    expect(body(logic("or", v("n", NUM), v("s", STR), NUM))).toBe("refused TSL-E500: `||` over a `num` and a `str` value with a `num` result has no single Lean carrier")
    expect(body(logic("and", v("n", NUM), v("s", STR), STR))).toBe("refused TSL-E500: `&&` over a `num` and a `str` value with a `str` result has no single Lean carrier")
    expect(body(logic("or", v("a", BOOL), v("s", STR), NUM))).toBe("refused TSL-E500: `||` over a `bool` and a `str` value with a `num` result has no single Lean carrier")
    expect(body(logic("or", v("s", STR), v("a", BOOL), NUM))).toBe("refused TSL-E500: `||` over a `str` and a `bool` value with a `num` result has no single Lean carrier")
  })

  it("pass an operand's own refusal through unchanged", () => {
    const detail = body(field(v("u", ref("U")), "x", NUM))
    expect(detail).toMatch(/^refused TSL-E500: `\.x` of a value of the union `U`/)
    expect(body(logic("or", field(v("u", ref("U")), "x", NUM), v("m", NUM), NUM))).toBe(detail)
    expect(body(logic("or", v("m", NUM), field(v("u", ref("U")), "x", NUM), NUM))).toBe(detail)
  })
})

describe("c ? x : y", () => {
  it("is a Lean if over the test's ToBoolean", () => {
    expect(body(cond(v("a", BOOL), v("n", NUM), v("m", NUM), NUM))).toBe("return (if a then n else m)")
    expect(body(cond(v("n", NUM), v("n", NUM), v("m", NUM), NUM))).toBe(`return (if ${TRUTHY_NUM("n")} then n else m)`)
  })

  it("runs the test's bindings first", () => {
    expect(body(cond(call("fb", BOOL), v("n", NUM), v("m", NUM), NUM))).toBe("let fb_1 ← TsLeanCorpus.Input.fb\nreturn (if fb_1 then n else m)")
  })

  it("binds the conditional when an arm is fallible, each arm's bindings inside its branch", () => {
    expect(body(cond(v("a", BOOL), call("fn", NUM), v("m", NUM), NUM))).toBe(
      ["let cond_2 ← if a then do", "    let fn_1 ← TsLeanCorpus.Input.fn", "    pure fn_1", "  else do", "    pure m", "return cond_2"].join("\n"),
    )
    expect(body(cond(v("a", BOOL), v("n", NUM), call("fn", NUM), NUM))).toBe(
      ["let cond_2 ← if a then do", "    pure n", "  else do", "    let fn_1 ← TsLeanCorpus.Input.fn", "    pure fn_1", "return cond_2"].join("\n"),
    )
    expect(body(cond(call("fb", BOOL), call("fn", NUM), v("m", NUM), NUM))).toBe(
      ["let fb_1 ← TsLeanCorpus.Input.fb", "let cond_3 ← if fb_1 then do", "    let fn_2 ← TsLeanCorpus.Input.fn", "    pure fn_2", "  else do", "    pure m", "return cond_3"].join("\n"),
    )
  })

  it("ascribes two absent arms their option type, and leaves a present arm alone", () => {
    expect(body(cond(v("a", BOOL), undef(), undef(), opt(NUM)))).toBe("return (if a then (none : (Option TsLean.JsNum)) else (none : (Option TsLean.JsNum)))")
    expect(body(cond(v("a", BOOL), undef(), undef(), ref("ON")))).toBe("return (if a then (none : TsLeanCorpus.Input.Alias_ON) else (none : TsLeanCorpus.Input.Alias_ON))")
    expect(body(cond(v("a", BOOL), undef(), v("n", NUM), opt(NUM)))).toBe("return (if a then none else (some n))")
    expect(body(cond(v("a", BOOL), v("n", NUM), undef(), opt(NUM)))).toBe("return (if a then (some n) else none)")
    expect(body(cond(v("a", BOOL), undef(), undef(), UNDEF))).toBe("return (if a then () else ())")
  })
})

describe("o.f on a union", () => {
  it("reads the tag of a union value through its tag function", () => {
    expect(body(field(v("u", ref("U")), "_tag", STR))).toBe("return (TsLeanCorpus.Input.Union_U.tsTag u)")
  })

  it("reads the tag of a value narrowed to a variant as that variant's literal, and its other fields as projections", () => {
    expect(body(field(v("va", ref("A")), "_tag", STR))).toBe('return (TsLean.JsString.ofUtf16 "A")')
    expect(body(field(v("va", ref("A")), "x", NUM))).toBe("return va.x")
  })

  it("maps the tag function over an option of a union", () => {
    expect(body(field(v("ou", opt(ref("U"))), "_tag", opt(STR), true))).toBe("return (_root_.Option.map TsLeanCorpus.Input.Union_U.tsTag ou)")
    expect(body(field(v("ou", opt(ref("U"))), "_tag", opt(STR)))).toBe("return (_root_.Option.map TsLeanCorpus.Input.Union_U.tsTag ou)")
  })

  it("refuses a field other than the tag, on the union or an option of it", () => {
    const refusal =
      "refused TSL-E500: `.x` of a value of the union `U` has no emission: the union is discriminated by `_tag`, and `x` is read only on a value narrowed to one variant (test `_tag` first)"
    expect(body(field(v("u", ref("U")), "x", NUM))).toBe(refusal)
    expect(body(field(v("ou", opt(ref("U"))), "x", opt(NUM), true))).toBe(refusal)
  })

  it("reads the tag through a ?. on a present receiver as through a plain link (T-P6-145)", () => {
    expect(body(field(v("u", ref("U")), "_tag", STR, true))).toBe("return (TsLeanCorpus.Input.Union_U.tsTag u)")
    expect(body(field(v("va", ref("A")), "_tag", STR, true))).toBe('return (TsLean.JsString.ofUtf16 "A")')
  })
})

describe("o.f on a tuple", () => {
  it("is the constant arity for length", () => {
    expect(body(field(v("t", tuple(NUM, STR)), "length", NUM))).toBe("return (TsLean.JsNum.int 2)")
  })

  it("refuses any other member, and maps the arity over an optional tuple (T-P6-216)", () => {
    expect(body(field(v("t", tuple(NUM, STR)), "foo", NUM))).toBe(
      "refused TSL-E500: the member `.foo` of a tuple has no emission (a tuple is a product; only `length` and literal-index reads are modelled)",
    )
    expect(body(field(v("ot", opt(tuple(NUM, STR))), "foo", opt(NUM), true))).toContain("refused TSL-E500: the member `.foo` of a tuple has no emission")
    expect(body(field(v("mt", ref("MT")), "length", opt(NUM), true))).toBe("return (_root_.Option.map (fun _ => (TsLean.JsNum.int 2)) mt)")
    // A `?.` on a tuple that is present is the plain read (T-P6-145).
    expect(body(field(v("t", tuple(NUM, STR)), "length", NUM, true))).toBe("return (TsLean.JsNum.int 2)")
    expect(body(field(v("ot", opt(tuple(NUM, STR))), "length", opt(NUM)))).toBe("return (_root_.Option.map (fun _ => (TsLean.JsNum.int 2)) ot)")
  })
})

describe("o?.f", () => {
  it("maps the built-in length row over an optional array or string", () => {
    expect(body(field(v("oxs", opt(arr(NUM))), "length", opt(NUM), true))).toBe("return (_root_.Option.map TsLean.Array.length oxs)")
    expect(body(field(v("os", opt(STR)), "length", opt(NUM), true))).toBe("return (_root_.Option.map TsLean.JsString.length os)")
    expect(body(field(v("os", opt(STR)), "length", opt(NUM)))).toBe("return (_root_.Option.map TsLean.JsString.length os)")
  })

  it("maps a projection of a plain field, and binds one of an optional field", () => {
    expect(body(field(v("or", opt(ref("R"))), "n", opt(NUM), true))).toBe("return (_root_.Option.map (fun o => o.n) or)")
    expect(body(field(v("or", opt(ref("R"))), "n", opt(NUM)))).toBe("return (_root_.Option.map (fun o => o.n) or)")
    expect(body(field(v("or", opt(ref("R"))), "o", opt(NUM), true))).toBe("return (_root_.Option.bind or (fun o => o.o))")
    expect(body(field(v("or", opt(ref("R"))), "p", opt(NUM), true))).toBe("return (_root_.Option.bind or (fun o => o.p))")
    // An alias of an option is the option; a present receiver has no option to walk, whatever the link (T-P6-145).
    expect(body(field(v("mr", ref("MR")), "n", opt(NUM), true))).toBe("return (_root_.Option.map (fun o => o.n) mr)")
    expect(body(field(v("mr", ref("MR")), "p", opt(NUM), true))).toBe("return (_root_.Option.bind mr (fun o => o.p))")
    expect(body(field(v("r", ref("R")), "n", NUM, true))).toBe("return r.n")
  })

  it("maps a projection named length on a record, which has no length row", () => {
    expect(body(field(v("or", opt(ref("R"))), "length", opt(NUM), true))).toBe("return (_root_.Option.map (fun o => o.length) or)")
  })
})

describe("o.f on a value", () => {
  it("is the built-in length row of an array, a string or a string literal", () => {
    expect(body(field(v("xs", arr(NUM)), "length", NUM))).toBe("return (TsLean.Array.length xs)")
    expect(body(field(v("s", STR), "length", NUM))).toBe("return (TsLean.JsString.length s)")
    expect(body(field(v("l", strLit("ab")), "length", NUM))).toBe("return (TsLean.JsString.length l)")
  })

  it("is the record projection otherwise, a field named length included", () => {
    expect(body(field(v("r", ref("R")), "n", NUM))).toBe("return r.n")
    expect(body(field(v("r", ref("R")), "length", NUM))).toBe("return r.length")
  })

  it("extracts a union field read at a variant through the union's tsAs, through its option first", () => {
    expect(body(field(v("r", ref("R")), "u", ref("A")))).toBe(`let u_A_1 ← (TsLeanCorpus.Input.Union_U.tsAs_A r.u).getDM ${FAIL}\nreturn u_A_1`)
    expect(body(field(v("r", ref("R")), "ou", ref("A")))).toBe(
      `let ou_some_1 ← r.ou.getDM ${FAIL}\nlet ou_A_2 ← (TsLeanCorpus.Input.Union_U.tsAs_A ou_some_1).getDM ${FAIL}\nreturn ou_A_2`,
    )
  })

  it("does not narrow a union field at the union itself, or at a variant of another union", () => {
    expect(body(field(v("r", ref("R")), "u", ref("U")))).toBe("return r.u")
    expect(body(field(v("r", ref("R")), "u", ref("C")))).toBe("return r.u")
    expect(body(field(v("r", ref("R")), "ou", ref("C")))).toMatch(/^let ou_some_1 ← r\.ou\.getDM .*\nreturn ou_some_1$/)
  })

  it("narrows a typeof-union field read at one of its kinds, through its option first", () => {
    expect(body(field(v("r", ref("R")), "sn", STR))).toBe(`let sn_kind_1 ← (TsLeanCorpus.Input.Sum_SN.tsAs_string r.sn).getDM ${FAIL}\nreturn sn_kind_1`)
    expect(body(field(v("r", ref("R")), "osn", NUM))).toBe(
      `let osn_some_1 ← r.osn.getDM ${FAIL}\nlet osn_kind_2 ← (TsLeanCorpus.Input.Sum_SN.tsAs_number osn_some_1).getDM ${FAIL}\nreturn osn_kind_2`,
    )
    expect(body(field(v("r", ref("R")), "sn", ref("SN")))).toBe("return r.sn")
  })

  it("unwraps an optional field read at its value type, leaves it an option at an option type, and matches the nil at a nil type (T-P6-133)", () => {
    expect(body(field(v("r", ref("R")), "o", NUM))).toBe(`let o_some_1 ← r.o.getDM ${FAIL}\nreturn o_some_1`)
    expect(body(field(v("r", ref("R")), "p", NUM))).toBe(`let p_some_1 ← r.p.getDM ${FAIL}\nreturn p_some_1`)
    expect(body(field(v("r", ref("R")), "r", ref("R2")))).toBe(`let r_some_1 ← r.r.getDM ${FAIL}\nreturn r_some_1`)
    expect(body(field(v("r", ref("R")), "o", opt(NUM)))).toBe("return r.o")
    expect(body(field(v("r", ref("R")), "o", UNDEF))).toBe(`let o_nil_1 ← match r.o with\n  | none => pure ()\n  | _ => TsLean.failModel TsLean.ModelError.unsupported\nreturn o_nil_1`)
    expect(body(field(v("r", ref("R")), "osn", UNDEF))).toBe(`let osn_nil_1 ← match r.osn with\n  | none => pure ()\n  | _ => TsLean.failModel TsLean.ModelError.unsupported\nreturn osn_nil_1`)
    // The payload of the option is narrowed where the checker narrowed the union inside it (T-P6-97).
    expect(body(field(v("r", ref("R")), "osn", opt(STR)))).toBe(
      `let osn_kind_1 ← match r.osn with\n  | some present_2 => do\n    let kind_3 ← (TsLeanCorpus.Input.Sum_SN.tsAs_string present_2).getDM ${FAIL}\n    pure (some kind_3)\n  | none => pure none\nreturn osn_kind_1`,
    )
  })
})

describe("refusals and rows chosen by name", () => {
  it("name && in the TSL-E500 of a value && whose right operand has no conversion to the result", () => {
    expect(body(logic("and", v("s", STR), v("n", NUM), STR))).toBe("refused TSL-E500: `&&` over a `str` and a `num` value with a `str` result has no single Lean carrier")
  })

  it("pass a boolean operand's own conversion refusal through, as no value-operator refusal", () => {
    expect(body(logic("or", v("a", BOOL), logic("nullish", v("q", opt(BOOL)), v("s", STR), BOOL), BOOL))).toBe(
      "refused TSL-E512: self at body[0].value.r.r: str → bool has no conversion",
    )
  })

  it("read only length through the built-in length row of a string; any other member is refused (T-P6-223)", () => {
    const refused = "refused TSL-E500: the field `.foo` has no emission here: the value is a `str`, which has no such field in the model (a type predicate or an intersection claims it)"
    expect(body(field(v("os", opt(STR)), "foo", opt(NUM), true))).toBe(refused)
    expect(body(field(v("s", STR), "foo", NUM))).toBe(refused)
  })

  it("unwrap an index read at its element type, a missing element a model failure", () => {
    expect(body(e({ k: "index", arr: v("xs", arr(NUM)), index: v("n", NUM) }, NUM))).toBe(`let idx_some_1 ← (TsLean.Array.getIndex xs n).getDM ${FAIL}\nreturn idx_some_1`)
  })
})
