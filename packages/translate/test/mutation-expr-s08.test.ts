import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { translateOne } from "./support/translate-one.ts"

/** In-process coverage of the helpers of `src/expr.ts` from `assertNoNestedOption` to `typeofDecision` (slice s08 of the
 * Stryker raise, T-P2-90). The tests that reach them through the front end start `tsc --api` and are left out of the
 * mutation run (`stryker.config.vitest.mjs`); this file states each rule on hand-built TSIR:
 * - a tuple read `t[k]` is the projection of the right-nested product at a literal in-range `k`, a computed index is
 *   refused, and an optional member read at its value type (the checker narrowed it) is unwrapped by a monadic binding;
 * - a tuple literal is the product of its members (a one-member tuple is the member); a literal whose arity is not the
 *   tuple's, or the empty tuple, has no emission;
 * - `x === c` with `c` the constant `undefined` or a `null` literal is a nil comparison; any other library constant
 *   (`NaN`) or expression is an ordinary operand, and a comparison with an option side goes through `JsNum.strictEq`
 *   only when both sides are numbers (a string literal type is not one);
 * - `typeof x` of a type that fixes the tag (ECMA-262 §13.5.3) is that tag, for every type kind; an option is its
 *   absent value's tag (`undefined`, or `object` for `null`) when absent and its payload's when present, so
 *   `typeof x === "…"` decides to a constant, to `isNone`, or to `!isNone`; an option absent as both, or of a payload
 *   whose tag is not fixed, is refused, and no test is ever answered with the wrong constant. */

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const STR: TsirType = { k: "str" }
const BIGINT: TsirType = { k: "bigint" }
const UNDEF: TsirType = { k: "undef" }
const NULL: TsirType = { k: "null" }
const VOID: TsirType = { k: "void" }
const OPAQUE = { k: "opaque", origin: { k: "lib", name: "X" } } as unknown as TsirType
const opt = (some: TsirType, none: "undef" | "null" | "both" = "undef"): TsirType => ({ k: "option", some, none }) as unknown as TsirType
const arr = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false }) as unknown as TsirType
const set = (elem: TsirType): TsirType => ({ k: "set", elem }) as unknown as TsirType
const map = (key: TsirType, value: TsirType): TsirType => ({ k: "map", key, value }) as unknown as TsirType
const tuple = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false }) as unknown as TsirType
const fnT = (params: TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null }) as unknown as TsirType
const litT = (value: string | number | boolean): TsirType => ({ k: "lit", value }) as unknown as TsirType
const tid = (name: string): string => `t:input.ts#${name}`
const ref = (name: string): TsirType => ({ k: "ref", decl: tid(name), args: [] }) as unknown as TsirType

const e = (x: Record<string, unknown>, type: TsirType): TsirExpr => ({ span: SPAN, type, ...x }) as unknown as TsirExpr
const v = (name: string, type: TsirType): TsirExpr => e({ k: "var", ref: `l:${name}` }, type)
const lit = (value: unknown, type: TsirType): TsirExpr => e({ k: "lit", value }, type)
const typeTest = (op: string, arg: TsirExpr, value: string | null, type: TsirType = BOOL): TsirExpr => e({ k: "typeTest", op, arg, value }, type)
/** `typeof x` itself (a string). */
const typeofOf = (arg: TsirExpr): TsirExpr => typeTest("typeof", arg, null, STR)
const eq = (l: TsirExpr, r: TsirExpr): TsirExpr => e({ k: "eq", strict: true, negate: false, l, r }, BOOL)
const libConst = (model: string, type: TsirType): TsirExpr => e({ k: "libConst", model }, type)
const UNDEFINED = libConst("lib:es/undefined#value", UNDEF)
const index = (a: TsirExpr, i: TsirExpr, type: TsirType): TsirExpr => e({ k: "index", arr: a, index: i }, type)
const array = (items: readonly TsirExpr[], type: TsirType): TsirExpr => e({ k: "array", items: items.map((value) => ({ k: "item", value })) }, type)

const rec = (name: string, fields: readonly (readonly [string, TsirType])[]): TsirTypeDecl =>
  ({ k: "record", id: tid(name), name, exact: true, fields: fields.map(([f, type]) => ({ name: f, type, optional: false })) }) as unknown as TsirTypeDecl

/** `U = A | B` (tag `_tag`), a string enum `E`, a record `P`, and `AN`, an alias of `number`. */
const TYPES: readonly TsirTypeDecl[] = [
  rec("A", [["_tag", litT("A")], ["x", NUM]]),
  rec("B", [["_tag", litT("B")], ["y", STR]]),
  { k: "union", id: tid("U"), name: "U", tagField: "_tag", variants: [{ tag: "A", record: tid("A") }, { tag: "B", record: tid("B") }] } as unknown as TsirTypeDecl,
  { k: "enum", id: tid("E"), name: "E", members: ["a", "b"] } as unknown as TsirTypeDecl,
  rec("P", [["x", NUM]]),
  { k: "alias", id: tid("AN"), name: "AN", target: NUM } as unknown as TsirTypeDecl,
]

const PARAMS: Readonly<Record<string, TsirType>> = {
  n: NUM,
  s: STR,
  b: BOOL,
  big: BIGINT,
  ns: set(NUM),
  m: map(STR, NUM),
  xs: arr(NUM),
  f: fnT([], NUM),
  on: opt(NUM),
  onn: opt(NUM, "null"),
  oq: opt(OPAQUE),
  op: opt(ref("P"), "null"),
  u: ref("U"),
  en: ref("E"),
  p: ref("P"),
  an: ref("AN"),
  t1: tuple(NUM),
  t2: tuple(NUM, STR),
  to: tuple(opt(NUM), STR),
  oa: opt(litT("a")),
  ona: opt(litT("a"), "null"),
  ostr: opt(STR, "null"),
}

/** The probe function's body for `x` (its bindings, then `return <term>`), or `refused <code>: <detail>`. */
function body(x: TsirExpr): string {
  const one = translateOne({ expr: x }, { params: PARAMS, types: TYPES })
  const out = one.outcome as { readonly status: string; readonly code?: string; readonly detail?: string }
  if (out.status !== "emitted") return `refused ${out.code}: ${out.detail}`
  return one.bodyLines.join("\n")
}

const str = (s: string): string => `(TsLean.JsString.ofUtf16 "${s}")`
const lines = (...ls: string[]): string => ls.join("\n")

describe("tuple reads", () => {
  it("at a computed index are TSL-E500: the members have different types", () => {
    expect(body(index(v("t2", tuple(NUM, STR)), v("n", NUM), NUM))).toBe(
      "refused TSL-E500: a tuple read at a computed index (`t[i]`) has no emission: the members have different types, so the read has no single element type (a literal index reads a member)",
    )
  })

  it("of an optional member at its value type unwrap it by a binding: a wrong narrowing is a model failure", () => {
    expect(body(index(v("to", tuple(opt(NUM), STR)), lit(0, NUM), NUM))).toBe(
      lines("let tup_some_1 ← to.1.getDM (TsLean.failModel TsLean.ModelError.unsupported)", "return tup_some_1"),
    )
  })

  it("of a one-member tuple are the member, and of a pair the product's projections", () => {
    expect(body(index(v("t1", tuple(NUM)), lit(0, NUM), NUM))).toBe("return t1")
    expect(body(index(v("t2", tuple(NUM, STR)), lit(0, NUM), NUM))).toBe("return t2.1")
    expect(body(index(v("t2", tuple(NUM, STR)), lit(1, NUM), STR))).toBe("return t2.2")
  })
})

describe("tuple literals", () => {
  it("are the product of their members; a one-member tuple is the member", () => {
    expect(body(array([v("n", NUM), v("s", STR)], tuple(NUM, STR)))).toBe("return (n, s)")
    expect(body(array([v("n", NUM)], tuple(NUM)))).toBe("return n")
  })

  it("of another arity than the tuple's, or of no member, are TSL-E500", () => {
    expect(body(array([v("n", NUM)], tuple(NUM, STR)))).toBe("refused TSL-E500: a tuple literal of 1 members at a tuple of 2 has no emission")
    expect(body(array([], tuple()))).toBe("refused TSL-E500: a tuple literal of 0 members at a tuple of 0 has no emission")
  })
})

describe("strict equality operands", () => {
  it("`NaN` is a number, not a nil constant: an optional number against it goes through `JsNum.strictEq`", () => {
    expect(body(eq(v("on", opt(NUM)), libConst("lib:es/NaN#value", NUM)))).toBe(
      lines(
        "let eq_1 ← match on, (some TsLean.JsNum.nan) with",
        "  | some eqx_2, some eqy_3 => TsLean.JsNum.strictEq eqx_2 eqy_3",
        "  | none, none => pure true",
        "  | _, _ => pure false",
        "return eq_1",
      ),
    )
  })

  it("a library constant with no catalogue entry is refused by its own emission, not taken for a nil constant", () => {
    expect(body(eq(v("on", opt(NUM)), libConst("lib:zz/Nope#value", NUM)))).toBe("refused TSL-E500: the library constant `lib:zz/Nope#value` has no facade row")
  })

  it("a `typeof` value is a string operand, not the `null` literal (it carries no literal value)", () => {
    expect(body(eq(typeofOf(v("n", NUM)), lit("number", STR)))).toBe(`return (${str("number")} == ${str("number")})`)
  })

  it("`undefined` against a binding of no declared type is decided by the operand's own type", () => {
    expect(body(eq(v("zz", NUM), UNDEFINED))).toBe("return false")
  })

  it("two options of different absent values compare by `JsNum.strictEq` only when both payloads are numbers", () => {
    expect(body(eq(v("oa", opt(litT("a"))), v("ona", opt(litT("a"), "null"))))).toBe(
      "return (match oa, ona with | some eqx_1, some eqy_2 => eqx_1 == eqy_2 | _, _ => false)",
    )
    // T-P6-740: Lean has no `==` of a `JsNum` and a `JsString`, and TypeScript reports the comparison.
    expect(body(eq(v("on", opt(NUM)), v("ostr", opt(STR, "null"))))).toBe("refused TSL-E500: `===` / `!==` of a `option` and a `option` has no emission: Lean compares two values of one type only")
  })
})

describe("`typeof` of a type that fixes the tag", () => {
  it("is the tag of each type kind (ECMA-262 §13.5.3)", () => {
    const cases: readonly (readonly [string, TsirType, string])[] = [
      ["n", NUM, "number"],
      ["s", STR, "string"],
      ["b", BOOL, "boolean"],
      ["big", BIGINT, "bigint"],
      ["zu", UNDEF, "undefined"],
      ["zn", NULL, "object"],
      ["zl", litT(1), "number"],
      ["zl", litT("a"), "string"],
      ["zl", litT(true), "boolean"],
      ["xs", arr(NUM), "object"],
      ["t2", tuple(NUM, STR), "object"],
      ["m", map(STR, NUM), "object"],
      ["ns", set(NUM), "object"],
      ["f", fnT([], NUM), "function"],
      ["en", ref("E"), "string"],
      ["p", ref("P"), "object"],
      ["u", ref("U"), "object"],
      ["an", ref("AN"), "number"],
    ]
    for (const [name, type, tag] of cases) expect([name, type.k, body(typeofOf(v(name, type)))]).toEqual([name, type.k, `return ${str(tag)}`])
    // A void may be any value (T-P6-262).
    expect(body(typeofOf(v("zv", VOID)))).toMatch(/^refused TSL-E500: at 1:1: a value of type `void` is read/)
  })

  it("of a reference to no declaration is TSL-E500", () => {
    expect(body(typeofOf(v("zm", ref("Missing"))))).toBe("refused TSL-E500: the type test `typeof` on a `ref` value is not decided by its static type")
  })

  it("compared with a literal is decided statically", () => {
    expect(body(typeTest("typeof", v("en", ref("E")), "string"))).toBe("return true")
    expect(body(typeTest("typeof", v("p", ref("P")), "string"))).toBe("return false")
  })

  it("is never decided to the wrong constant (an alias of `number` is not answered \"not a number\")", () => {
    expect(body(typeTest("typeof", v("an", ref("AN")), "number"))).not.toBe("return false")
  })
})

describe("`typeof` of an option", () => {
  it("is its absent value's tag when absent (`object` for `null`), its payload's when present", () => {
    expect(body(typeofOf(v("onn", opt(NUM, "null"))))).toBe(`return (match onn with | some present_1 => ${str("number")} | none => ${str("object")})`)
  })

  it("of a payload whose tag is not fixed is TSL-E500", () => {
    expect(body(typeofOf(v("oq", opt(OPAQUE))))).toBe("refused TSL-E500: the type test `typeof` on a `option` value is not decided by its static type")
    expect(body(typeTest("typeof", v("oq", opt(OPAQUE)), "undefined"))).toBe(
      "refused TSL-E500: the type test `typeof \"undefined\"` on a `option` value is not decided by its static type",
    )
  })

  it("absent as both `null` and `undefined` is TSL-E500 (hand-built: the front end refuses such a type, TSL-E123)", () => {
    expect(body(typeTest("typeof", v("zb", opt(NUM, "both")), "number"))).toBe(
      "refused TSL-E500: the type test `typeof \"number\"` on a `option` value is not decided by its static type",
    )
  })

  it("compared with the payload's tag is `!isNone`, with the absent value's tag `isNone`", () => {
    expect(body(typeTest("typeof", v("on", opt(NUM)), "number"))).toBe("return (!(on).isNone)")
    expect(body(typeTest("typeof", v("on", opt(NUM)), "undefined"))).toBe("return (on).isNone")
    expect(body(typeTest("typeof", v("on", opt(NUM)), "string"))).toBe("return false")
  })

  it("compared with a tag both its absent value and its payload have is `true` (`R | null` is always an `object`)", () => {
    expect(body(typeTest("typeof", v("op", opt(ref("P"), "null")), "object"))).toBe("return true")
  })
})
