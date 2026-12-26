import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { C, COUNTER, NUM as B_NUM, REL, STR as B_STR, TYPES as BACKWARD_TYPES, assign, at, call as backwardCall, cn, counterOf, fn, let_, lit as backwardLit, local, num, ret, sub, thr } from "./support/backward-module.ts"
import { moduleOf, translateOne } from "./support/translate-one.ts"

/** In-process coverage of `emitExprInner`'s arms `call`, `libCall`, `extCall` and `object` (`src/expr.ts`, slice s04 of the
 * Stryker raise, T-P2-86). The tests that reach these arms through the front end start `tsc --api` and are left out of the
 * mutation run (`stryker.config.vitest.mjs`); this file states each rule on hand-built TSIR:
 * - a call of a backward callee evaluates its arguments first (JavaScript order), then settles the call (T-OUT-03);
 * - a library call is its facade row applied to the receiver and the arguments (T-BLT-07); tuple elements under `flat` and
 *   a tuple argument of `concat` are refused (T-CHK-06); an element reader over `(W | undefined)[]` is joined (T-BLT-15);
 *   a `filter` by a type predicate removing the absent value yields the present payloads (T-BLT-34);
 * - on an optional-chain receiver the row runs on the payload inside the `some` branch, and the member's own result
 *   (`memberResultOf`, T-BLT-31) decides whether the chain wraps it, flattens it, or is `undefined` (T-BLT-12);
 * - an external call is bound under the external's name without its `ext_` prefix and its signature hash;
 * - an object literal lists the declared record's slots in declaration order, an omitted optional slot as `none`; a type
 *   that is not a record declaration takes the literal's own fields in order. */

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const STR: TsirType = { k: "str" }
const UNDEF = { k: "undef" } as unknown as TsirType
const opt = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" }) as unknown as TsirType
const arr = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false }) as unknown as TsirType
const tuple = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false }) as unknown as TsirType
const fnT = (params: TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null }) as unknown as TsirType
const tid = (name: string): string => `t:input.ts#${name}`
const ref = (name: string): TsirType => ({ k: "ref", decl: tid(name), args: [] }) as unknown as TsirType

const e = (x: Record<string, unknown>, type: TsirType): TsirExpr => ({ span: SPAN, type, ...x }) as unknown as TsirExpr
const v = (name: string, type: TsirType): TsirExpr => e({ k: "var", ref: `l:${name}` }, type)
const lit = (value: unknown, type: TsirType): TsirExpr => e({ k: "lit", value }, type)
const lib = (model: string, form: string | null, receiver: TsirExpr | null, args: TsirExpr[], type: TsirType): TsirExpr => e({ k: "libCall", model, form, receiver, args }, type)
const es = (member: string): string => `lib:es/${member}`
const ext = (id: string, args: TsirExpr[], type: TsirType, receiver?: TsirExpr): TsirExpr => e({ k: "extCall", ext: id, args, ...(receiver === undefined ? {} : { receiver }) }, type)
const lam = (params: readonly (readonly [string, TsirType])[], body: TsirExpr): TsirExpr =>
  e({ k: "lambda", params: params.map(([p, type]) => ({ id: `l:${p}`, name: p, type })), body, captures: [] }, fnT(params.map(([, type]) => type), body.type))
const object = (decl: string, fields: readonly (readonly [string, TsirExpr])[]): TsirExpr => e({ k: "object", decl: tid(decl), fields: fields.map(([name, value]) => ({ name, value })) }, ref(decl))

/** `R = { a: string; b: number; c?: number }` and `AR`, an alias of it. */
const TYPES: readonly TsirTypeDecl[] = [
  {
    k: "record",
    id: tid("R"),
    name: "R",
    exact: true,
    fields: [
      { name: "a", type: STR, optional: false },
      { name: "b", type: NUM, optional: false },
      { name: "c", type: NUM, optional: true },
    ],
  } as unknown as TsirTypeDecl,
  { k: "alias", id: tid("AR"), name: "AR", typeParams: [], target: ref("R") } as unknown as TsirTypeDecl,
]

const PARAMS: Readonly<Record<string, TsirType>> = {
  n: NUM,
  s: STR,
  xs: arr(NUM),
  oxs: opt(arr(NUM)),
  ys: arr(opt(NUM)),
  oys: opt(arr(opt(NUM))),
  t: tuple(NUM, STR),
  ts: arr(tuple(NUM, STR)),
}

/** The probe function's body for `x` (its bindings, then `return <term>`), or `refused <code>: <detail>`. */
function body(x: TsirExpr): string {
  const one = translateOne({ expr: x }, { params: PARAMS, types: TYPES })
  const out = one.outcome as { readonly status: string; readonly code?: string; readonly detail?: string }
  if (out.status !== "emitted") return `refused ${out.code}: ${out.detail}`
  return one.bodyLines.join("\n")
}

const lines = (...ls: string[]): string => ls.join("\n")
/** `x => true` over `number | undefined` elements. */
const KEEP = lam([["x", opt(NUM)]], lit(true, BOOL))
const IDENTITY = lam([["x", NUM]], v("x", NUM))
const FAIL = "(TsLean.failModel TsLean.ModelError.unsupported)"

describe("a call of a backward callee", () => {
  it("evaluates a fallible argument before it settles the call", () => {
    // `addTo(c, k)` writes `c.n`; `use()` returns `addTo(c, boom())` on a fresh local `c`: `boom()` runs (and may throw)
    // before `addTo` starts.
    const addTo = fn("addTo", [...C, ["k", B_NUM]], B_NUM, [assign(sub(at("c"), "n"), num("add", cn("c"), local("k", B_NUM))), ret(cn("c"))], { mutates: ["c"] })
    const boom = fn("boom", [], B_NUM, [thr(backwardLit("x"))], { throws: B_STR })
    const use = fn("use", [], B_NUM, [let_("c", COUNTER, counterOf(1)), ret(backwardCall("addTo", [local("c", COUNTER), backwardCall("boom", [], B_NUM)], B_NUM))])
    const one = translateOne({ module: moduleOf(REL, { types: BACKWARD_TYPES, functions: [use, addTo, boom] }) })
    expect(one.outcome).toMatchObject({ status: "emitted" })
    const P = "TsLeanCorpus.Packages.Translate.Test.Fixtures.Backward.Probes"
    expect(one.bodyLines.join("\n")).toBe(
      lines(
        `let mut c := ({ n := (TsLean.JsNum.int 1) } : ${P}.Record_Counter)`,
        `let boom_2 ← ${P}.boom`,
        `let out_3 ← TsLean.Backward.settle (${P}.addTo c boom_2)`,
        "let addTo_4 ← match out_3 with",
        "  | .ok (res_5, post_7) => do",
        "      c := post_7",
        "      pure res_5",
        "  | .error (err_6, post_8) => do",
        "      c := post_8",
        "      throwJs err_6",
        "return addTo_4",
      ),
    )
  })
})

describe("a library call's refusals over tuples", () => {
  it("concat refuses a tuple argument in any position, not only when every argument is one", () => {
    expect(body(lib(es("Array#prototype.concat"), "Array.concat", v("xs", arr(NUM)), [v("xs", arr(NUM)), v("t", tuple(NUM, STR))], arr(NUM)))).toMatch(/^refused TSL-E500: .*with a tuple argument has no emission/)
    expect(body(lib(es("Array#prototype.concat"), "Array.concat", v("xs", arr(NUM)), [v("xs", arr(NUM))], arr(NUM)))).toBe("return (TsLean.Array.concat xs xs)")
  })

  it("flat refuses tuple elements of an array receiver, and reads the elements of nothing else", () => {
    expect(body(lib(es("Array#prototype.flat"), "Array.flat", v("ts", arr(tuple(NUM, STR))), [], arr(NUM)))).toMatch(/^refused TSL-E500: .*over tuple elements has no emission/)
    // A receiver that is not an array has no elements to inspect; a call without a receiver has no receiver type at all.
    expect(body(lib(es("Array#prototype.flat"), "Array.flat", v("s", STR), [], arr(NUM)))).toBe("return (TsLean.Array.flat s)")
    expect(body(lib(es("Array#prototype.flat"), "Array.flat", null, [], arr(NUM)))).toBe("return TsLean.Array.flat")
  })
})

describe("a library call's receiver and arguments", () => {
  it("keeps the receiver's bindings before a pure row's application", () => {
    expect(body(lib(es("Array#prototype.concat"), "Array.concat", ext("x:mk", [], arr(NUM)), [v("xs", arr(NUM))], arr(NUM)))).toBe(
      lines("let mk_1 ← TsLeanCorpus.External.ext_mk_46733494", "return (TsLean.Array.concat mk_1 xs)"),
    )
  })

  it("joins an element reader over (W | undefined)[], and reads the element type only of a receiver it has", () => {
    expect(body(lib(es("Array#prototype.at"), "Array.at", v("ys", arr(opt(NUM))), [v("n", NUM)], opt(NUM)))).toBe(lines("let atIndex_1 ← TsLean.Array.atIndex ys n", "return _root_.Option.join atIndex_1"))
    expect(body(lib(es("Array#prototype.at"), "Array.at", v("xs", arr(NUM)), [v("n", NUM)], opt(NUM)))).toBe(lines("let atIndex_1 ← TsLean.Array.atIndex xs n", "return atIndex_1"))
    expect(body(lib(es("Array#prototype.find"), "Array.find", null, [KEEP], opt(NUM)))).toBe(lines("let findM_1 ← TsLean.Array.findM (fun (x : (Option TsLean.JsNum)) => do", "    pure true)", "return findM_1"))
  })

  it("a filter by a type predicate `x is W` over (W | undefined)[] yields the present payloads of what it kept", () => {
    expect(body(lib(es("Array#prototype.filter"), "Array.filter", v("ys", arr(opt(NUM))), [KEEP], arr(NUM)))).toBe(
      lines(
        "let filterM_1 ← TsLean.Array.filterM (fun (x : (Option TsLean.JsNum)) => do",
        "    pure true) ys",
        `let present_3 ← TsLean.Array.mapM (fun kept_2 => kept_2.getDM ${FAIL}) filterM_1`,
        "return present_3",
      ),
    )
    // A filter that keeps the element type is the row's own list.
    expect(body(lib(es("Array#prototype.filter"), "Array.filter", v("ys", arr(opt(NUM))), [KEEP], arr(opt(NUM))))).toBe(
      lines("let filterM_1 ← TsLean.Array.filterM (fun (x : (Option TsLean.JsNum)) => do", "    pure true) ys", "return filterM_1"),
    )
  })
})

describe("a library call on an optional-chain receiver", () => {
  const chained = (receiver: string, ...inner: string[]): string =>
    lines(`let chain_2 ← match ${receiver} with`, "  | none => pure none", "  | some v_1 => do", ...inner.map((l) => `    ${l}`), "return chain_2")

  it("wraps a member result that is no option in some", () => {
    expect(body(lib(es("Array#prototype.map"), "Array.map", v("oxs", opt(arr(NUM))), [IDENTITY], opt(arr(NUM))))).toBe(
      chained("oxs", "let res_3 ← TsLean.Array.mapM (fun (x : TsLean.JsNum) => do", "    pure x) v_1", "pure (some res_3)"),
    )
  })

  it("flattens a member result that is an option already (find, at): undefined from the member and from the chain are one none", () => {
    expect(body(lib(es("Array#prototype.find"), "Array.find", v("oxs", opt(arr(NUM))), [lam([["x", NUM]], lit(true, BOOL))], opt(NUM)))).toBe(
      chained("oxs", "let res_3 ← TsLean.Array.findM (fun (x : TsLean.JsNum) => do", "    pure true) v_1", "pure res_3"),
    )
    expect(body(lib(es("Array#prototype.at"), "Array.at", v("oxs", opt(arr(NUM))), [v("n", NUM)], opt(NUM)))).toBe(chained("oxs", "let res_3 ← TsLean.Array.atIndex v_1 n", "pure res_3"))
  })

  it("joins an element reader over (W | undefined)[] inside the some branch", () => {
    expect(body(lib(es("Array#prototype.at"), "Array.at", v("oys", opt(arr(opt(NUM)))), [v("n", NUM)], opt(NUM)))).toBe(
      chained("oys", "let res_3 ← TsLean.Array.atIndex v_1 n", "pure (_root_.Option.join res_3)"),
    )
  })

  it("is undefined, the member's value discarded, when the chain's type is undefined", () => {
    expect(body(lib(es("Array#prototype.map"), "Array.map", v("oxs", opt(arr(NUM))), [IDENTITY], UNDEF))).toBe(
      lines("let chain_2 ← match oxs with", "  | none => pure ()", "  | some v_1 => do", "    let _ ← TsLean.Array.mapM (fun (x : TsLean.JsNum) => do", "        pure x) v_1", "    pure ()", "return chain_2"),
    )
  })

  it("a filter by a type predicate yields the present payloads inside the some branch", () => {
    expect(body(lib(es("Array#prototype.filter"), "Array.filter", v("oys", opt(arr(opt(NUM)))), [KEEP], opt(arr(NUM))))).toBe(
      chained(
        "oys",
        "let res_3 ← TsLean.Array.filterM (fun (x : (Option TsLean.JsNum)) => do",
        "    pure true) v_1",
        `let present_4 ← TsLean.Array.mapM (fun kept_5 => kept_5.getDM ${FAIL}) res_3`,
        "pure (some present_4)",
      ),
    )
  })

  it("reduce answers its accumulator's type: an option accumulator is the chain's value, flattened", () => {
    const step = lam([["acc", opt(NUM)], ["x", NUM]], v("x", NUM))
    expect(body(lib(es("Array#prototype.reduce"), "Array.reduce", v("oxs", opt(arr(NUM))), [step, lit(null, UNDEF)], opt(NUM)))).toBe(
      lines(
        "let chain_5 ← match oxs with",
        "  | none => pure none",
        "  | some v_4 => do",
        "    let res_6 ← TsLean.Array.reduceM (fun p_1 p_2 => (fun (acc : (Option TsLean.JsNum)) (x : TsLean.JsNum) => do",
        "        pure x) p_1 p_2 >>= fun r_3 => pure (some r_3)) none v_4",
        "    pure res_6",
        "return chain_5",
      ),
    )
  })

  it("a model outside the ES catalogue is read at the call's own type", () => {
    expect(body(lib("pkg:lib/list#map", "Array.map", v("oxs", opt(arr(NUM))), [IDENTITY], opt(arr(NUM))))).toBe(
      chained("oxs", "let res_3 ← TsLean.Array.mapM (fun (x : TsLean.JsNum) => do", "    pure x) v_1", "pure res_3"),
    )
  })
})

describe("an external call", () => {
  it("is bound under the external's name without the ext_ prefix and the trailing signature hash", () => {
    expect(body(ext("x:es/String#prototype.toUpperCase", [], STR, v("s", STR)))).toBe(
      lines("let es_String_prototype_toUpperCase_1 ← TsLeanCorpus.External.ext_es_String_prototype_toUpperCase_a69d2857 s", "return es_String_prototype_toUpperCase_1"),
    )
    // Only the trailing `_<8 hex digits>` is the hash: a hex-looking segment inside the name stays.
    expect(body(ext("x:lib/abcdef12_x", [v("n", NUM)], NUM))).toBe(
      lines("let operand_1 ← TsLean.External.kept n TsLean.External.signed", "let lib_abcdef12_x_2 ← TsLeanCorpus.External.ext_lib_abcdef12_x_b3ed96fd operand_1", "return lib_abcdef12_x_2"),
    )
  })
})

describe("an object literal", () => {
  it("lists the declared record's slots in declaration order, an omitted optional slot as none", () => {
    expect(body(object("R", [["b", v("n", NUM)], ["a", v("s", STR)]]))).toBe("return ({ a := s, b := n, c := none } : TsLeanCorpus.Input.Record_R)")
  })

  it("at a type that is not a record declaration takes its own fields, in order", () => {
    expect(body(object("AR", [["b", v("n", NUM)], ["a", v("s", STR)]]))).toBe("return ({ b := n, a := s } : TsLeanCorpus.Input.Alias_AR)")
  })
})
