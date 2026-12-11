import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { emitExprDo } from "../src/expr.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import * as BW from "./support/backward-module.ts"
import { probeScope } from "./support/probe-scope.ts"
import { functionOf, moduleOf, translateOne } from "./support/translate-one.ts"

/** In-process coverage of `src/expr.ts` slice s10 (T-P2-92: from `emitOptionalChainCall`'s doc comment to the end of the
 * file) for its Stryker run. Each case states an emitter rule, read from the exact Lean it writes:
 * - a call on the value of an optional chain (T-BLT-12, ECMA-262 §13.3.9) runs inside the `some` branch; a pure row with
 *   pure arguments that wraps is `Option.map`, every other shape a `match` whose arms are `none`/`()` and the row's
 *   value: wrapped (`some`), flattened (an external whose own result is the chain's option, never joined again) or
 *   discarded (`()`; a type-predicate `filter` then reads no payload of a value it discarded, T-BLT-34);
 * - a program call that omits a trailing optional parameter passes `none`; one that omits a non-optional parameter is
 *   refused, naming the parameter's position (T-FLOW-27);
 * - a backward callee is settled and its result bound under the callee's name made a Lean identifier (T-OUT-03);
 * - `emitExprDo` is the expression's bindings followed by its value, one per line, with no leading blank line. */

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const STR: TsirType = { k: "str" }
const UNDEF = { k: "undef" } as unknown as TsirType
const opt = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" }) as unknown as TsirType
const arr = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false }) as unknown as TsirType
const setOf = (elem: TsirType): TsirType => ({ k: "set", elem }) as TsirType
const fnT = (params: TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null }) as unknown as TsirType

const e = (x: Record<string, unknown>, type: TsirType): TsirExpr => ({ span: SPAN, type, ...x }) as unknown as TsirExpr
const v = (name: string, type: TsirType): TsirExpr => e({ k: "var", ref: `l:${name}` }, type)
const lib = (model: string, form: string, receiver: TsirExpr, args: TsirExpr[], type: TsirType): TsirExpr => e({ k: "libCall", model, form, receiver, args }, type)
const ext = (id: string, args: TsirExpr[], type: TsirType, receiver?: TsirExpr): TsirExpr => e({ k: "extCall", ext: id, args, ...(receiver === undefined ? {} : { receiver }) }, type)
const lines = (...ls: string[]): string => ls.join("\n")

const PARAMS: Readonly<Record<string, TsirType>> = { k: STR, os: opt(setOf(STR)), oxs: opt(arr(NUM)), oys: opt(arr(opt(NUM))) }

/** The probe function's body for `x` (its bindings, then `return <term>`), or `refused <code>: <detail>`. */
function body(x: TsirExpr): string {
  const one = translateOne({ expr: x }, { params: PARAMS })
  const out = one.outcome as { readonly status: string; readonly code?: string; readonly detail?: string }
  if (out.status !== "emitted") return `refused ${out.code}: ${out.detail}`
  return one.bodyLines.join("\n")
}

describe("a call on the value of an optional chain (emitOptionalChainCall)", () => {
  const hasK = (type: TsirType): TsirExpr => lib("lib:es/Set#prototype.has", "Set.has", v("os", opt(setOf(STR))), [v("k", STR)], type)

  it("a pure row with pure arguments whose value the chain wraps is `Option.map` over the receiver", () => {
    expect(body(hasK(opt(BOOL)))).toBe("return (_root_.Option.map (fun v_1 => (TsLean.JsSet.has v_1 (TsLean.JsKey.str k))) os)")
  })

  it("a pure row whose value the chain discards is no `Option.map`: both arms are the unit", () => {
    expect(body(hasK(UNDEF))).toBe(lines("let chain_2 ← match os with", "  | none => pure ()", "  | some v_1 => do", "    pure ()", "return chain_2"))
  })

  it("an external whose result is the chain's option is that option in the some arm, never joined again", () => {
    expect(body(ext("x:es/Map#prototype.get", [v("k", STR)], opt(NUM), v("oxs", opt(arr(NUM)))))).toBe(
      lines(
        "let chain_2 ← match oxs with",
        "  | none => pure none",
        "  | some v_1 => do",
        "    let res_3 ← TsLeanCorpus.External.ext_es_Map_prototype_get_e178e149 v_1 k",
        "    pure res_3",
        "return chain_2",
      ),
    )
  })

  describe("a filter by a type predicate on a chain (T-BLT-34)", () => {
    const keep = e(
      {
        k: "lambda",
        params: [{ id: "l:x", name: "x", type: opt(NUM) }],
        body: e({ k: "eq", strict: true, negate: true, l: v("x", opt(NUM)), r: e({ k: "libConst", model: "lib:es/undefined#value" }, UNDEF) }, BOOL),
        captures: [],
      },
      fnT([opt(NUM)], BOOL),
    )
    const filter = (type: TsirType): TsirExpr => lib("lib:es/Array#prototype.filter", "Array.filter", v("oys", opt(arr(opt(NUM)))), [keep], type)
    const predicateLine = "        pure (!(x).isNone)) v_1"

    it("whose value the chain wraps yields the present payloads of what it kept", () => {
      expect(body(filter(opt(arr(NUM))))).toBe(
        lines(
          "let chain_2 ← match oys with",
          "  | none => pure none",
          "  | some v_1 => do",
          "    let res_3 ← TsLean.Array.filterM (fun (x : (Option TsLean.JsNum)) => do",
          predicateLine,
          "    let present_4 ← TsLean.Array.mapM (fun kept_5 => kept_5.getDM (TsLean.failModel TsLean.ModelError.unsupported)) res_3",
          "    pure (some present_4)",
          "return chain_2",
        ),
      )
    })

    it("whose value the chain discards runs the row for its effects and reads no payload of it", () => {
      expect(body(filter(UNDEF))).toBe(
        lines(
          "let chain_2 ← match oys with",
          "  | none => pure ()",
          "  | some v_1 => do",
          "    let _ ← TsLean.Array.filterM (fun (x : (Option TsLean.JsNum)) => do",
          predicateLine,
          "    pure ()",
          "return chain_2",
        ),
      )
    })
  })
})

describe("a program call that omits trailing parameters (omittedArguments, T-FLOW-27)", () => {
  const callG = (params: Readonly<Record<string, TsirType>>, args: TsirExpr[]) => {
    const g = functionOf("input.ts", "g", { params, result: NUM, body: [] })
    return translateOne({ expr: e({ k: "call", callee: "v:input.ts#g", args }, NUM) }, { functions: [g], params: { n: NUM } })
  }

  it("passes `none` for each omitted optional parameter, and nothing when every parameter is given", () => {
    expect(callG({ a: NUM, b: opt(NUM), c: opt(STR) }, [v("n", NUM)]).bodyLines).toEqual(["let g_1 ← TsLeanCorpus.Input.g n none none", "return g_1"])
    expect(callG({ a: NUM, b: opt(NUM) }, [v("n", NUM), v("n", NUM)]).bodyLines).toEqual(["let g_1 ← TsLeanCorpus.Input.g n (some n)", "return g_1"])
  })

  it("refuses an omitted non-optional parameter, naming its position among the declared ones", () => {
    expect(callG({ a: opt(NUM), b: NUM }, []).outcome).toMatchObject({
      status: "refused",
      code: "TSL-E500",
      detail: "the call of `g` omits its parameter 2 of 2, which is not optional (a non-optional parameter has no absent value to pass)",
    })
    expect(callG({ a: NUM, b: opt(NUM), c: NUM }, [v("n", NUM)]).outcome).toMatchObject({
      status: "refused",
      detail: expect.stringContaining("omits its parameter 3 of 3"),
    })
  })
})

describe("a call of a backward callee (emitSettledCall, T-OUT-03)", () => {
  it("binds the settled result under the callee's name with every character Lean does not take in a name made `_`", () => {
    const m = moduleOf(BW.REL, {
      types: BW.TYPES,
      functions: [
        BW.fn("probe", [], NUM, [BW.let_("c", BW.COUNTER, BW.counterOf(0)), BW.ret(BW.call("b$ü", [BW.local("c", BW.COUNTER)], NUM))]),
        BW.fn("b$ü", BW.C, NUM, [BW.bumpCounter("c"), BW.ret(BW.cn("c"))], { mutates: ["c"] }),
      ],
    })
    expect(translateOne({ module: m }).bodyLines.slice(1)).toEqual([
      `let out_2 ← TsLean.Backward.settle (${BW.namespacePrefix(BW.REL)}.«b$ü» c)`,
      "let b___3 ← match out_2 with",
      "  | .ok (res_4, post_6) => do",
      "      c := post_6",
      "      pure res_4",
      "  | .error (err_5, post_7) => do",
      "      c := post_7",
      "      throwJs err_5",
      "return b___3",
    ])
  })
})

describe("emitExprDo: an expression as a complete `do` block body", () => {
  const scope = () => {
    const mod = moduleOf("input.ts", { functions: [functionOf("input.ts", "probe", { params: { n: NUM }, result: NUM, body: [] })] })
    const program = indexProgram([mod])
    return probeScope(program, leanNames(program, DEFAULT_LEAN_ROOT), "v:input.ts#probe")
  }

  it("is the value alone when the expression binds nothing", () => {
    expect(emitExprDo(v("n", NUM), scope())).toBe("n")
  })

  it("is each binding on its own line, then the value", () => {
    expect(emitExprDo(e({ k: "num", op: "add", args: [v("n", NUM), v("n", NUM)] }, NUM), scope())).toBe(lines("let add_1 ← TsLean.JsNum.add n n", "add_1"))
    expect(emitExprDo(e({ k: "num", op: "mul", args: [e({ k: "num", op: "add", args: [v("n", NUM), v("n", NUM)] }, NUM), v("n", NUM)] }, NUM), scope())).toBe(
      lines("let add_1 ← TsLean.JsNum.add n n", "let mul_2 ← TsLean.JsNum.mul add_1 n", "mul_2"),
    )
  })
})
