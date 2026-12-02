import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import type { OneOptions } from "./support/translate-one.ts"
import { functionOf, translateOne } from "./support/translate-one.ts"

/** In-process coverage of statement emission (`src/stmt.ts`) for the Stryker run (T-P2-74): whole probe bodies, so a
 * change anywhere in a construct's emission shows. The constructs are the ones `loops.test.ts`, the try-state and switch
 * tests run against Node in the real Lean compiler (SPAWNING_TESTS, left out of the mutation run); here each body is
 * pinned as the statement emitter writes it (ADR-EL-010, T-P2-32/33/61, T-OUT-24): loops as `TsLean.Loop.run` over the
 * carried state, jumps out of a frame as outcomes dispatched after it, a `try` that assigns outer locals carrying them,
 * a `switch` as an `if` chain over the scrutinee evaluated once. */

const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const OPTN: TsirType = { k: "option", some: NUM, none: "undef" } as TsirType
const ARR: TsirType = { k: "array", elem: NUM, readonly: true } as TsirType
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const ex = (e: Record<string, unknown>, type: TsirType = NUM): TsirExpr => ({ type, span: SPAN, ...e }) as unknown as TsirExpr
const lit = (value: number): TsirExpr => ex({ k: "lit", value })
const v = (n: string, type: TsirType = NUM): TsirExpr => ex({ k: "var", ref: `l:${n}` }, type)
const lt = (a: TsirExpr, b: TsirExpr): TsirExpr => ex({ k: "num", op: "lt", args: [a, b] }, BOOL)
const addE = (a: TsirExpr, b: TsirExpr): TsirExpr => ex({ k: "num", op: "add", args: [a, b] })
const s = (x: Record<string, unknown>): TsirStmt => x as unknown as TsirStmt
const let_ = (n: string, init: TsirExpr | null, type: TsirType = NUM, mutable = true): TsirStmt => s({ k: "let", id: `l:${n}`, name: n, type, mutable, init })
const set = (n: string, value: TsirExpr): TsirStmt => s({ k: "assign", target: { k: "local", local: `l:${n}` }, value })
const ret = (value: TsirExpr | null): TsirStmt => s({ k: "return", value })
const brk = (label: string | null = null): TsirStmt => s({ k: "break", label })
const cont = (label: string | null = null): TsirStmt => s({ k: "continue", label })
const when = (cond: TsirExpr, then: TsirStmt[], other: TsirStmt[] = []): TsirStmt => s({ k: "if", cond, then, else: other })
const loop = (kind: string, init: TsirStmt[], cond: TsirExpr | null, update: TsirStmt[], body: TsirStmt[], label: string | null = null): TsirStmt => s({ k: "loop", kind, init, cond, update, body, label })
const forOf = (b: string, iterable: TsirExpr, body: TsirStmt[], label: string | null = null): TsirStmt => s({ k: "forOf", binding: `l:${b}`, iterable, body, label })
const call = (n: string, ...args: TsirExpr[]): TsirExpr => ex({ k: "call", callee: `v:input.ts#${n}`, args })
const run = (e: TsirExpr): TsirStmt => s({ k: "expr", expr: e })
const thr = (e: TsirExpr): TsirStmt => s({ k: "throw", value: e })
const tryS = (body: TsirStmt[], binding: string | null, handler: TsirStmt[] | null, finalizer: TsirStmt[] | null = null): TsirStmt => s({ k: "try", body, catchBinding: binding === null ? null : `l:${binding}`, handler, finalizer })
const F = functionOf("input.ts", "f", { result: NUM, body: [ret(lit(0))] })
const XS = functionOf("input.ts", "xs", { result: ARR, body: [ret(ex({ k: "array", items: [] }, ARR))] })
const R: OneOptions = { result: NUM, params: { n: NUM, c: BOOL, a: ARR }, functions: [F, XS] }

const CASES: Record<string, { stmts: TsirStmt[]; opts: OneOptions }> = {
  forLet: { stmts: [let_("s", lit(0)), loop("for", [let_("i", lit(0))], lt(v("i"), v("n")), [set("i", addE(v("i"), lit(1)))], [set("s", addE(v("s"), v("i")))]), ret(v("s"))], opts: R },
  forExprInitNoCond: { stmts: [let_("s", lit(0)), loop("for", [set("s", lit(1))], null, [], [brk()]), ret(v("s"))], opts: R },
  doWhile: { stmts: [let_("s", lit(0)), loop("doWhile", [], lt(v("s"), lit(3)), [], [when(v("c", BOOL), [cont()]), set("s", addE(v("s"), lit(1)))]), ret(v("s"))], opts: R },
  doWhileNull: { stmts: [loop("doWhile", [], null, [], [brk()]), ret(lit(0))], opts: R },
  forContinue: { stmts: [let_("s", lit(0)), loop("for", [let_("i", lit(0))], lt(v("i"), lit(3)), [set("i", addE(v("i"), lit(1)))], [when(v("c", BOOL), [cont()]), set("s", lit(2))]), ret(v("s"))], opts: R },
  labelled: { stmts: [loop("while", [], null, [], [loop("while", [], null, [], [when(v("c", BOOL), [brk("outer")], [cont("outer")])])], "outer"), ret(lit(1))], opts: R },
  discard: { stmts: [loop("while", [], v("c", BOOL), [], [run(call("f"))]), ret(lit(1))], opts: R },
  returnInLoop: { stmts: [loop("while", [], null, [], [ret(lit(5))])], opts: R },
  forOfCopy: { stmts: [let_("s", lit(0)), forOf("x", v("a", ARR), [set("x", addE(v("x"), lit(1))), set("s", v("x"))]), ret(v("s"))], opts: R },
  forOfCall: { stmts: [let_("s", lit(0)), forOf("x", ex({ k: "call", callee: "v:input.ts#xs", args: [] }, ARR), [set("s", v("x"))]), ret(v("s"))], opts: R },
  forOfLabelled: { stmts: [let_("s", lit(0)), forOf("x", v("a", ARR), [loop("while", [], null, [], [when(v("c", BOOL), [cont("L")], [brk("L")])]), set("s", v("x"))], "L"), ret(v("s"))], opts: R },
  forOfLabelledNoJump: { stmts: [let_("s", lit(0)), forOf("x", v("a", ARR), [set("s", v("x")), brk("L")], "L"), ret(v("s"))], opts: R },
  tryCarry: { stmts: [let_("s", lit(0)), tryS([set("s", lit(1)), run(call("f"))], "e", [set("s", lit(2))], [set("s", addE(v("s"), lit(3)))]), ret(v("s"))], opts: R },
  tryCarryNoFinal: { stmts: [let_("s", lit(0)), tryS([set("s", lit(1)), thr(lit(9))], null, [ret(v("s"))]), ret(v("s"))], opts: R },
  tryNested: { stmts: [let_("s", lit(0)), tryS([let_("t", lit(0)), tryS([set("t", lit(1)), set("s", lit(1))], null, [set("t", lit(2))]), set("s", v("t"))], null, [set("s", lit(3))]), ret(v("s"))], opts: R },
  loopInCarry: { stmts: [let_("s", lit(0)), tryS([loop("while", [], lt(v("s"), lit(3)), [], [set("s", addE(v("s"), lit(1)))])], null, [set("s", lit(9))]), ret(v("s"))], opts: R },
  forOfInCarry: { stmts: [let_("s", lit(0)), tryS([forOf("x", v("a", ARR), [set("s", addE(v("s"), v("x")))])], null, [set("s", lit(9))]), ret(v("s"))], opts: R },
  tryFinallyPlain: { stmts: [tryS([run(call("f"))], null, null, [run(call("f"))]), ret(lit(0))], opts: R },
  tryJumps: { stmts: [loop("while", [], null, [], [tryS([when(v("c", BOOL), [brk()], [cont()])], null, [ret(lit(4))])])], opts: R },
  returnInFinally: { stmts: [tryS([run(call("f"))], null, null, [ret(lit(1))]), ret(lit(0))], opts: R },
  breakInFinally: { stmts: [loop("while", [], null, [], [tryS([run(call("f"))], null, null, [brk()])]), ret(lit(0))], opts: R },
  breakNoLoop: { stmts: [brk("Z"), ret(lit(0))], opts: R },
  continueNoLoop: { stmts: [cont(), ret(lit(0))], opts: R },
  letNoInit: { stmts: [let_("x", null), when(v("c", BOOL), [set("x", lit(1))], [set("x", lit(2))]), ret(v("x"))], opts: R },
  letNoInitOpt: { stmts: [let_("x", null, OPTN), ret(lit(1))], opts: R },
  letNoInitRead: { stmts: [let_("x", null), ret(v("x"))], opts: R },
  letNoInitRecord: { stmts: [let_("x", null, { k: "map", key: NUM, value: NUM } as TsirType), ret(lit(1))], opts: R },
  genBlock: { stmts: [s({ k: "genBlock", lib: "effect:Effect.gen", body: [] }), ret(lit(0))], opts: R },
  returnVoid: { stmts: [ret(null)], opts: { result: { k: "void" } } },
  returnOpt: { stmts: [ret(null)], opts: { result: OPTN } },
  switchCall: { stmts: [s({ k: "switch", scrutinee: call("f"), cases: [{ match: { values: [1] }, body: [ret(lit(1))], fallsThrough: false }, { match: { values: [2, 3] }, body: [ret(lit(2))], fallsThrough: false }], default: [ret(lit(0))] })], opts: R },
  switchDefaultOnly: { stmts: [s({ k: "switch", scrutinee: call("f"), cases: [], default: [run(call("f"))] }), ret(lit(0))], opts: R },
  switchOpt: { stmts: [s({ k: "switch", scrutinee: v("o", OPTN), cases: [{ match: { values: [1] }, body: [ret(lit(1))], fallsThrough: false }, { match: { values: [2] }, body: [ret(lit(2))], fallsThrough: false }], default: null }), ret(lit(0))], opts: { ...R, params: { o: OPTN } } },
  switchBreak: { stmts: [let_("s", lit(0)), s({ k: "switch", scrutinee: v("n"), cases: [{ match: { values: [1] }, body: [when(v("c", BOOL), [brk()]), set("s", lit(1)), brk()], fallsThrough: false }], default: null }), ret(v("s"))], opts: R },
  switchBreakInTry: { stmts: [s({ k: "switch", scrutinee: v("n"), cases: [{ match: { values: [1] }, body: [tryS([brk()], null, [])], fallsThrough: false }], default: null }), ret(lit(0))], opts: R },
}


/** Fresh names are numbered per declaration (`add_3`): compared as `add_N`. */
const norm = (l: string): string => l.replace(/\b([a-z]+)_\d+\b/g, "$1_N")
/** The probe function's body, or `CODE: detail` when it is refused. */
const emission = (name: string): readonly string[] | string => {
  const c = CASES[name]!
  const t = translateOne({ stmts: c.stmts }, c.opts)
  return t.outcome.status === "refused" ? `${t.outcome.code}: ${t.outcome.detail}` : t.bodyLines.map(norm)
}

describe("statement emission, whole bodies (T-P2-74)", () => {
  it("a `for` with a declared initialiser: the initialiser runs in a `do` term, its locals join the state, the carried outer local is rebound after the loop", () => {
    expect(emission("forLet")).toEqual([
      "let mut s := (TsLean.JsNum.int 0)",
      "let loop_1_s0 ← (do",
      "    let mut i := (TsLean.JsNum.int 0)",
      "    pure (s, i)",
      "  )",
      "let (_, loop_1_st) ← TsLean.Loop.run (ε := ε) (ρ := TsLean.JsNum) (fun (loop_N : type_of% loop_1_s0) => do",
      "    let mut s := loop_N.1",
      "    let mut i := loop_N.2",
      "    let lt_N ← TsLean.JsNum.lt i n",
      "    if !lt_N then",
      "      return (TsLean.Loop.Step.done .normal (s, i))",
      "    let add_N ← TsLean.JsNum.add s i",
      "    s := add_N",
      "    let add_N ← TsLean.JsNum.add i (TsLean.JsNum.int 1)",
      "    i := add_N",
      "    pure (TsLean.Loop.Step.next (s, i))",
      "  ) loop_1_s0",
      "s := loop_1_st.1",
      "return s",
    ])
  })

  it("a `for` whose initialiser is an expression runs it in the enclosing block; no condition means no test", () => {
    expect(emission("forExprInitNoCond")).toEqual([
      "let mut s := (TsLean.JsNum.int 0)",
      "s := (TsLean.JsNum.int 1)",
      "let (_, loop_1_st) ← TsLean.Loop.run (ε := ε) (ρ := TsLean.JsNum) (fun (loop_N : type_of% s) => do",
      "    let mut s := loop_N",
      "    return (TsLean.Loop.Step.done .normal s)",
      "  ) s",
      "s := loop_1_st",
      "return s",
    ])
  })

  it("`do … while` runs the body first and tests after it, on `continue` too", () => {
    expect(emission("doWhile")).toEqual([
      "let mut s := (TsLean.JsNum.int 0)",
      "let (_, loop_1_st) ← TsLean.Loop.run (ε := ε) (ρ := TsLean.JsNum) (fun (loop_N : type_of% s) => do",
      "    let mut s := loop_N",
      "    if c then",
      "      let lt_N ← TsLean.JsNum.lt s (TsLean.JsNum.int 3)",
      "      return (if lt_N then TsLean.Loop.Step.next s else TsLean.Loop.Step.done .normal s)",
      "    let add_N ← TsLean.JsNum.add s (TsLean.JsNum.int 1)",
      "    s := add_N",
      "    let lt_N ← TsLean.JsNum.lt s (TsLean.JsNum.int 3)",
      "    pure (if lt_N then TsLean.Loop.Step.next s else TsLean.Loop.Step.done .normal s)",
      "  ) s",
      "s := loop_1_st",
      "return s",
    ])
  })

  it("a loop with no state and nothing read after it is a discarded statement, `Functor.discard`", () => {
    expect(emission("doWhileNull")).toEqual([
      "_root_.Functor.discard <| TsLean.Loop.run (ε := ε) (ρ := TsLean.JsNum) (fun (loop_N : type_of% ()) => do",
      "    return (TsLean.Loop.Step.done .normal ())",
      "  ) ()",
      "return (TsLean.JsNum.int 0)",
    ])
  })

  it("`continue` in a `for` runs the update before the next iteration", () => {
    expect(emission("forContinue")).toEqual([
      "let mut s := (TsLean.JsNum.int 0)",
      "let loop_1_s0 ← (do",
      "    let mut i := (TsLean.JsNum.int 0)",
      "    pure (s, i)",
      "  )",
      "let (_, loop_1_st) ← TsLean.Loop.run (ε := ε) (ρ := TsLean.JsNum) (fun (loop_N : type_of% loop_1_s0) => do",
      "    let mut s := loop_N.1",
      "    let mut i := loop_N.2",
      "    let lt_N ← TsLean.JsNum.lt i (TsLean.JsNum.int 3)",
      "    if !lt_N then",
      "      return (TsLean.Loop.Step.done .normal (s, i))",
      "    if c then",
      "      let add_N ← TsLean.JsNum.add i (TsLean.JsNum.int 1)",
      "      i := add_N",
      "      return (TsLean.Loop.Step.next (s, i))",
      "    s := (TsLean.JsNum.int 2)",
      "    let add_N ← TsLean.JsNum.add i (TsLean.JsNum.int 1)",
      "    i := add_N",
      "    pure (TsLean.Loop.Step.next (s, i))",
      "  ) loop_1_s0",
      "s := loop_1_st.1",
      "return s",
    ])
  })

  it("a labelled jump out of a nested loop is an outcome, dispatched in the enclosing iteration (loops numbered from 1)", () => {
    expect(emission("labelled")).toEqual([
      "_root_.Functor.discard <| TsLean.Loop.run (ε := ε) (ρ := TsLean.JsNum) (fun (loop_N : type_of% ()) => do",
      "    let (loop_2_ctl, _) ← TsLean.Loop.run (ε := ε) (ρ := TsLean.JsNum) (fun (loop_N : type_of% ()) => do",
      "        if c then",
      "          return (TsLean.Loop.Step.done (.brk 1) ())",
      "        else",
      "          return (TsLean.Loop.Step.done (.cont 1) ())",
      "      ) ()",
      "    match loop_2_ctl with",
      "    | .brk 1 =>",
      "        return (TsLean.Loop.Step.done .normal ())",
      "    | .cont 1 =>",
      "        return (TsLean.Loop.Step.next ())",
      "    | _ => pure ()",
      "    pure (TsLean.Loop.Step.next ())",
      "  ) ()",
      "return (TsLean.JsNum.int 1)",
    ])
  })

  it("a loop whose outcome nobody reads is `_root_.Functor.discard <| …`", () => {
    expect(emission("discard")).toEqual([
      "_root_.Functor.discard <| TsLean.Loop.run (ε := ε) (ρ := TsLean.JsNum) (fun (loop_N : type_of% ()) => do",
      "    if !c then",
      "      return (TsLean.Loop.Step.done .normal ())",
      "    let _ ← TsLeanCorpus.Input.f",
      "    pure (TsLean.Loop.Step.next ())",
      "  ) ()",
      "return (TsLean.JsNum.int 1)",
    ])
  })

  it("a `return` from a loop leaves with `.ret` and is re-dispatched after it", () => {
    expect(emission("returnInLoop")).toEqual([
      "let (loop_1_ctl, _) ← TsLean.Loop.run (ε := ε) (ρ := TsLean.JsNum) (fun (loop_N : type_of% ()) => do",
      "    return (TsLean.Loop.Step.done (.ret (TsLean.JsNum.int 5)) ())",
      "  ) ()",
      "match loop_1_ctl with",
      "| .ret ret_N =>",
      "    return ret_N",
      "| _ => pure ()",
      "TsLean.failModel TsLean.ModelError.unsupported",
    ])
  })

  it("a `for…of` binding the body writes is a mutable copy of the Lean binder", () => {
    expect(emission("forOfCopy")).toEqual([
      "let mut s := (TsLean.JsNum.int 0)",
      "for x in a do",
      "  let mut x := x",
      "  let add_N ← TsLean.JsNum.add x (TsLean.JsNum.int 1)",
      "  x := add_N",
      "  s := x",
      "return s",
    ])
  })

  it("a `for…of` over a call result binds it first and iterates the bound name", () => {
    expect(emission("forOfCall")).toEqual([
      "let mut s := (TsLean.JsNum.int 0)",
      "let xs_N ← TsLeanCorpus.Input.xs",
      "for x in xs_N do",
      "  s := x",
      "return s",
    ])
  })

  it("a `for…of` left by a labelled jump from a nested loop is a `Loop.run` over the rest of the list", () => {
    expect(emission("forOfLabelled")).toEqual([
      "let mut s := (TsLean.JsNum.int 0)",
      "let (_, loop_1_st) ← TsLean.Loop.run (ε := ε) (ρ := TsLean.JsNum) (fun (loop_N : type_of% (s, a)) => do",
      "    let mut s := loop_N.1",
      "    let mut loop_1_xs := loop_N.2",
      "    let x :: loop_1_rest := loop_1_xs | return (TsLean.Loop.Step.done .normal (s, loop_1_xs))",
      "    let (loop_2_ctl, _) ← TsLean.Loop.run (ε := ε) (ρ := TsLean.JsNum) (fun (loop_N : type_of% ()) => do",
      "        if c then",
      "          return (TsLean.Loop.Step.done (.cont 1) ())",
      "        else",
      "          return (TsLean.Loop.Step.done (.brk 1) ())",
      "      ) ()",
      "    match loop_2_ctl with",
      "    | .brk 1 =>",
      "        return (TsLean.Loop.Step.done .normal (s, loop_1_rest))",
      "    | .cont 1 =>",
      "        return (TsLean.Loop.Step.next (s, loop_1_rest))",
      "    | _ => pure ()",
      "    s := x",
      "    pure (TsLean.Loop.Step.next (s, loop_1_rest))",
      "  ) (s, a)",
      "s := loop_1_st.1",
      "return s",
    ])
  })

  it("a labelled `for…of` whose label no nested loop names stays a Lean `for`", () => {
    expect(emission("forOfLabelledNoJump")).toEqual([
      "let mut s := (TsLean.JsNum.int 0)",
      "for x in a do",
      "  s := x",
      "  break",
      "return s",
    ])
  })

  it("a `try` that assigns an outer local carries it through the body, the handler and the finalizer (T-P2-33)", () => {
    expect(emission("tryCarry")).toEqual([
      "let mut s := (TsLean.JsNum.int 0)",
      "let (_, try_1_st) ← TsLean.Carry.run (ε := ε) (TsLean.tryFinallyState (ε := ε) (σ := type_of% s) (α := Unit)",
      "    (TsLean.tryCatch (ε := ε × type_of% s) (α := Unit × type_of% s)",
      "      (do",
      "          let mut s := s",
      "          let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "          s := (TsLean.JsNum.int 1)",
      "          let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "          let _ ← TsLeanCorpus.Input.f",
      "          pure ((), s)",
      "        )",
      "      (fun (e, try_1_s) => do",
      "          let mut s := try_1_s",
      "          let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "          s := (TsLean.JsNum.int 2)",
      "          let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "          pure ((), s)",
      "        ))",
      "    (fun try_1_s => do",
      "      let mut s := try_1_s",
      "      let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "      let add_N ← TsLean.JsNum.add s (TsLean.JsNum.int 3)",
      "      s := add_N",
      "      let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "      pure s",
      "    )",
      "  )",
      "s := try_1_st",
      "return s",
    ])
  })

  it("a carrying `try`: a throw carries the state; a `return` from the handler is dispatched after it", () => {
    expect(emission("tryCarryNoFinal")).toEqual([
      "let mut s := (TsLean.JsNum.int 0)",
      "let (try_1_ctl, try_1_st) ← TsLean.Carry.run (ε := ε) (TsLean.tryCatch (ε := ε × type_of% s) (α := TsLean.Loop.Ctl TsLean.JsNum × type_of% s)",
      "    (do",
      "        let mut s := s",
      "        let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        s := (TsLean.JsNum.int 1)",
      "        let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        throwJs ((TsLean.JsNum.int 9), s)",
      "      )",
      "    (fun (_, try_1_s) => do",
      "        let mut s := try_1_s",
      "        let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        return (TsLean.Loop.Ctl.ret s, s)",
      "      )",
      "  )",
      "s := try_1_st",
      "match try_1_ctl with",
      "| .ret ret_N =>",
      "    return ret_N",
      "| _ => pure ()",
      "return s",
    ])
  })

  it("a carrying `try` inside a carrying block nests (`Carry.nest`)", () => {
    expect(emission("tryNested")).toEqual([
      "let mut s := (TsLean.JsNum.int 0)",
      "let (_, try_1_st) ← TsLean.Carry.run (ε := ε) (TsLean.tryCatch (ε := ε × type_of% s) (α := Unit × type_of% s)",
      "    (do",
      "        let mut s := s",
      "        let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        let mut t := (TsLean.JsNum.int 0)",
      "        let (_, try_2_st) ← TsLean.Carry.nest (fun (s, t) => s) (TsLean.tryCatch (ε := ε × type_of% (s, t)) (α := Unit × type_of% (s, t))",
      "            (do",
      "                let mut s := s",
      "                let mut t := t",
      "                let try_2_lift : TsLean.Carry.Lift ε (type_of% (s, t)) := TsLean.Carry.tag (s, t)",
      "                t := (TsLean.JsNum.int 1)",
      "                let try_2_lift : TsLean.Carry.Lift ε (type_of% (s, t)) := TsLean.Carry.tag (s, t)",
      "                s := (TsLean.JsNum.int 1)",
      "                let try_2_lift : TsLean.Carry.Lift ε (type_of% (s, t)) := TsLean.Carry.tag (s, t)",
      "                pure ((), (s, t))",
      "              )",
      "            (fun (_, try_2_s) => do",
      "                let mut s := try_2_s.1",
      "                let mut t := try_2_s.2",
      "                let try_2_lift : TsLean.Carry.Lift ε (type_of% (s, t)) := TsLean.Carry.tag (s, t)",
      "                t := (TsLean.JsNum.int 2)",
      "                let try_2_lift : TsLean.Carry.Lift ε (type_of% (s, t)) := TsLean.Carry.tag (s, t)",
      "                pure ((), (s, t))",
      "              )",
      "          )",
      "        s := try_2_st.1",
      "        t := try_2_st.2",
      "        let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        s := t",
      "        let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        pure ((), s)",
      "      )",
      "    (fun (_, try_1_s) => do",
      "        let mut s := try_1_s",
      "        let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        s := (TsLean.JsNum.int 3)",
      "        let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        pure ((), s)",
      "      )",
      "  )",
      "s := try_1_st",
      "return s",
    ])
  })

  it("a loop in a carrying block runs at the paired error type and re-declares the lift (T-P2-61)", () => {
    expect(emission("loopInCarry")).toEqual([
      "let mut s := (TsLean.JsNum.int 0)",
      "let (_, try_1_st) ← TsLean.Carry.run (ε := ε) (TsLean.tryCatch (ε := ε × type_of% s) (α := Unit × type_of% s)",
      "    (do",
      "        let mut s := s",
      "        let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        let (_, loop_2_st) ← TsLean.Loop.run (ε := ε × type_of% s) (ρ := TsLean.JsNum) (fun (loop_N : type_of% s) => do",
      "            let mut s := loop_N",
      "            let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "            let lt_N ← TsLean.JsNum.lt s (TsLean.JsNum.int 3)",
      "            if !lt_N then",
      "              return (TsLean.Loop.Step.done .normal s)",
      "            let add_N ← TsLean.JsNum.add s (TsLean.JsNum.int 1)",
      "            s := add_N",
      "            let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "            pure (TsLean.Loop.Step.next s)",
      "          ) s",
      "        s := loop_2_st",
      "        let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        pure ((), s)",
      "      )",
      "    (fun (_, try_1_s) => do",
      "        let mut s := try_1_s",
      "        let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        s := (TsLean.JsNum.int 9)",
      "        let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        pure ((), s)",
      "      )",
      "  )",
      "s := try_1_st",
      "return s",
    ])
  })

  it("a `for…of` in a carrying block re-declares the lift at the start of each iteration", () => {
    expect(emission("forOfInCarry")).toEqual([
      "let mut s := (TsLean.JsNum.int 0)",
      "let (_, try_1_st) ← TsLean.Carry.run (ε := ε) (TsLean.tryCatch (ε := ε × type_of% s) (α := Unit × type_of% s)",
      "    (do",
      "        let mut s := s",
      "        let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        for x in a do",
      "          let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "          let add_N ← TsLean.JsNum.add s x",
      "          s := add_N",
      "          let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        pure ((), s)",
      "      )",
      "    (fun (_, try_1_s) => do",
      "        let mut s := try_1_s",
      "        let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        s := (TsLean.JsNum.int 9)",
      "        let try_1_lift : TsLean.Carry.Lift ε (type_of% s) := TsLean.Carry.tag s",
      "        pure ((), s)",
      "      )",
      "  )",
      "s := try_1_st",
      "return s",
    ])
  })

  it("a `try … finally` that carries nothing is `TsLean.tryFinally`", () => {
    expect(emission("tryFinallyPlain")).toEqual([
      "TsLean.tryFinally",
      "  (do",
      "      let _ ← TsLeanCorpus.Input.f",
      "      pure ()",
      "    )",
      "  (do",
      "    let _ ← TsLeanCorpus.Input.f",
      "    pure ()",
      "  )",
      "return (TsLean.JsNum.int 0)",
    ])
  })

  it("`break` and `continue` out of a `try` are outcomes of its blocks, dispatched after it", () => {
    expect(emission("tryJumps")).toEqual([
      "let (loop_1_ctl, _) ← TsLean.Loop.run (ε := ε) (ρ := TsLean.JsNum) (fun (loop_N : type_of% ()) => do",
      "    let try_N : TsLean.Loop.Ctl TsLean.JsNum ← TsLean.tryCatch",
      "        (do",
      "            if c then",
      "              return (TsLean.Loop.Ctl.brk 1)",
      "            else",
      "              return (TsLean.Loop.Ctl.cont 1)",
      "          )",
      "        (fun _ => do",
      "            return (TsLean.Loop.Ctl.ret (TsLean.JsNum.int 4))",
      "          )",
      "    match try_N with",
      "    | .ret ret_N =>",
      "        return (TsLean.Loop.Step.done (.ret ret_N) ())",
      "    | .brk 1 =>",
      "        return (TsLean.Loop.Step.done .normal ())",
      "    | .cont 1 =>",
      "        return (TsLean.Loop.Step.next ())",
      "    | _ => pure ()",
      "    pure (TsLean.Loop.Step.next ())",
      "  ) ()",
      "match loop_1_ctl with",
      "| .ret ret_N =>",
      "    return ret_N",
      "| _ => pure ()",
      "TsLean.failModel TsLean.ModelError.unsupported",
    ])
  })

  it("a `return` inside `finally` is TSL-E504", () => {
    expect(emission("returnInFinally")).toBe("TSL-E504: `return` inside a `finally` block")
  })

  it("a `break` out of `finally` is TSL-E504", () => {
    expect(emission("breakInFinally")).toBe("TSL-E504: `break` out of a `finally` block")
  })

  it("a labelled `break` with no enclosing loop of that label is TSL-E500", () => {
    expect(emission("breakNoLoop")).toBe("TSL-E500: `break Z` has no enclosing loop")
  })

  it("a `continue` with no enclosing loop is TSL-E500", () => {
    expect(emission("continueNoLoop")).toBe("TSL-E500: `continue` has no enclosing loop")
  })

  it("a local declared without an initialiser and written on every path starts from a placeholder", () => {
    expect(emission("letNoInit")).toEqual([
      "let mut x : TsLean.JsNum := (TsLean.JsNum.int 0)",
      "if c then",
      "  x := (TsLean.JsNum.int 1)",
      "else",
      "  x := (TsLean.JsNum.int 2)",
      "return x",
    ])
  })

  it("an option local declared without an initialiser starts from `none`", () => {
    expect(emission("letNoInitOpt")).toEqual([
      "let mut x : (Option TsLean.JsNum) := none",
      "return (TsLean.JsNum.int 1)",
    ])
  })

  it("a local without initialiser read before a write on some path is TSL-E508", () => {
    expect(emission("letNoInitRead")).toBe("TSL-E508: `let x` has no initialiser and its type has no `undefined` to start from (a read is not proven to follow a write on every path)")
  })

  it("a local without initialiser of a type with no placeholder is TSL-E508", () => {
    expect(emission("letNoInitRecord")).toBe("TSL-E508: `let x` has no initialiser and its type has no `undefined` to start from (nor a placeholder value)")
  })

  it("a generator block has no emission (TSL-E500)", () => {
    expect(emission("genBlock")).toBe("TSL-E500: a generator block (`effect:Effect.gen`) has no emission (library adapters, P5)")
  })

  it("`return` with no value in a void function is `return ()`", () => {
    expect(emission("returnVoid")).toEqual([
      "return ()",
    ])
  })

  it("`return` with no value in an option function is `return none`", () => {
    expect(emission("returnOpt")).toEqual([
      "return none",
    ])
  })

  it("a `switch` over a call evaluates it once; cases are an `if` chain, several labels joined by `||`", () => {
    expect(emission("switchCall")).toEqual([
      "let f_N ← TsLeanCorpus.Input.f",
      "if (f_N == (TsLean.JsNum.int 1)) then",
      "  return (TsLean.JsNum.int 1)",
      "else if (f_N == (TsLean.JsNum.int 2)) || (f_N == (TsLean.JsNum.int 3)) then",
      "  return (TsLean.JsNum.int 2)",
      "else",
      "  return (TsLean.JsNum.int 0)",
      "TsLean.failModel TsLean.ModelError.unsupported",
    ])
  })

  it("a `switch` with only a default runs it in place, after evaluating the scrutinee", () => {
    expect(emission("switchDefaultOnly")).toEqual([
      "let f_N ← TsLeanCorpus.Input.f",
      "let _ ← TsLeanCorpus.Input.f",
      "return (TsLean.JsNum.int 0)",
    ])
  })

  it("a case test that binds opens a nested `else` so it runs only when reached", () => {
    expect(emission("switchOpt")).toEqual([
      "let eq_N ← match o, (some (TsLean.JsNum.int 1)) with",
      "  | some eqx_N, some eqy_N => TsLean.JsNum.strictEq eqx_N eqy_N",
      "  | none, none => pure true",
      "  | _, _ => pure false",
      "if eq_N then",
      "  return (TsLean.JsNum.int 1)",
      "else",
      "  let eq_N ← match o, (some (TsLean.JsNum.int 2)) with",
      "    | some eqx_N, some eqy_N => TsLean.JsNum.strictEq eqx_N eqy_N",
      "    | none, none => pure true",
      "    | _, _ => pure false",
      "  if eq_N then",
      "    return (TsLean.JsNum.int 2)",
      "return (TsLean.JsNum.int 0)",
    ])
  })

  it("a `break` that leaves a case early moves the rest of the case into the other branch", () => {
    expect(emission("switchBreak")).toEqual([
      "let mut s := (TsLean.JsNum.int 0)",
      "if (n == (TsLean.JsNum.int 1)) then",
      "  if c then",
      "    pure ()",
      "  else",
      "    s := (TsLean.JsNum.int 1)",
      "return s",
    ])
  })

  it("a `break` from a `try` inside a case cannot be restructured: TSL-E506", () => {
    expect(emission("switchBreakInTry")).toBe("TSL-E506: a `break` leaves a `switch` case from a position that cannot be restructured")
  })

})
