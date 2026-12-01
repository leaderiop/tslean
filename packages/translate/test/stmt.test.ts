import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import { assignedOuterLocals } from "../src/loops.ts"
import { indexProgram } from "../src/program.ts"
import type { OneOptions } from "./support/translate-one.ts"
import * as bw from "./support/backward-module.ts"
import { functionOf, moduleOf, translateOne } from "./support/translate-one.ts"

const NUM: TsirType = { k: "num" }
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const meta = { type: NUM, span: SPAN }

function expr(e: Record<string, unknown>): TsirExpr {
  return { ...meta, ...e } as unknown as TsirExpr
}

const X = expr({ k: "var", ref: "l:x" })
const lit = (value: number): TsirExpr => expr({ k: "lit", value })
/** A comparison is a boolean, as the front-end types it (a `number` test is
 * its ToBoolean, T-P2-41). */
const COMPARISONS = new Set(["lt", "le", "gt", "ge", "eq", "ne"])
const numOp = (op: string, ...args: readonly TsirExpr[]): TsirExpr => expr({ k: "num", op, args, ...(COMPARISONS.has(op) ? { type: { k: "bool" } } : {}) })
const XB = expr({ k: "var", ref: "l:x", type: { k: "bool" } })
/** A library type: its values have no `typeof` the static type fixes. */
const LIB: TsirType = { k: "lib", model: "lib:es/Promise#value", args: [NUM] } as unknown as TsirType

function stmt(s: Record<string, unknown>): TsirStmt {
  return s as unknown as TsirStmt
}

/** The module functions the statements below call (`v:input.ts#f`, `#g`). */
const SIBLINGS = ["f", "g"].map((name) => functionOf("input.ts", name, { result: NUM, body: [{ k: "return", value: { k: "lit", value: 0, type: NUM, span: SPAN } } as never] }))

/** What surrounds the statements. A local a statement WRITES must be declared (a flow site needs the type of the
 * place, T-FLOW-05): by `declare` (number locals `let mut <name> := 0` ahead of the statements) or by `params`. A
 * `return` of a number needs `result` (the default is `void`). */
type Frame = Pick<OneOptions, "params" | "types" | "result"> & { readonly declare?: readonly string[] }
const declaring = (frame: Frame): readonly TsirStmt[] => (frame.declare ?? []).map((name) => stmt({ k: "let", id: `l:${name}`, name, type: NUM, mutable: true, init: lit(0) }))
const RETURNS_NUM: Frame = { result: NUM }

/** The body of the probe function the statements are wrapped in (without the lines of the `declare`d locals). */
function lines(stmts: readonly TsirStmt[], frame: Frame = {}): readonly string[] {
  const { declare: _declare, ...options } = frame
  return translateOne({ stmts: [...declaring(frame), ...stmts] }, { functions: SIBLINGS, ...options }).bodyLines.slice((frame.declare ?? []).length)
}

/** The registered code a statement list is refused with. */
function refusal(stmts: readonly TsirStmt[], frame: Frame = {}): string {
  const { declare: _declare, ...options } = frame
  const { outcome } = translateOne({ stmts: [...declaring(frame), ...stmts] }, { functions: SIBLINGS, ...options })
  return outcome.status === "refused" ? `${outcome.code}: ${outcome.detail}` : "emitted"
}

/** The spelling of a local id (a pure function of the id: no program is needed). */
const local = leanNames(indexProgram([]), DEFAULT_LEAN_ROOT).local

describe("statement emission", () => {
  it("emits let with := for pure inits and ← for monadic ones", () => {
    const out = lines([
      stmt({ k: "let", id: "l:a", name: "a", type: NUM, mutable: false, init: numOp("add", X, lit(1)) }),
      stmt({ k: "let", id: "l:b", name: "b", type: NUM, mutable: true, init: expr({ k: "call", callee: "v:input.ts#f", args: [] }) }),
    ])
    // A fallible init is bound with ← first; the local is then a plain := of the bound name.
    expect(out.some((l) => /^let add_\d+ ← TsLean\.JsNum\.add x /.test(l))).toBe(true)
    expect(out.some((l) => /^let a := add_\d+$/.test(l))).toBe(true)
    expect(out.some((l) => /^let mut b := f_\d+$/.test(l))).toBe(true)
  })

  it("emits assignment to locals and field places", () => {
    const cfg = { k: "ref", decl: "t:input.ts#Cfg" } as TsirType
    const out = lines([
      stmt({ k: "let", id: "l:cfg", name: "cfg", type: cfg, mutable: true, init: expr({ k: "var", ref: "l:src", type: cfg }) }),
      stmt({ k: "assign", target: { k: "local", local: "l:total" }, value: lit(0) }),
      stmt({ k: "assign", target: { k: "field", base: { k: "local", local: "l:cfg" }, name: "done" }, value: expr({ k: "lit", value: true, type: { k: "bool" } }) }),
    ], {
      declare: ["total"],
      params: { src: cfg },
      types: [{ k: "record", id: "t:input.ts#Cfg", name: "Cfg", fields: [{ name: "done", type: { k: "bool" }, optional: false }], exact: false }] as never,
    })
    expect(out[0]).toBe("let mut cfg := src")
    expect(out[1]).toContain("total := ")
    expect(out[2]).toBe("cfg := { cfg with done := true }")
  })

  it("emits if with then/else blocks", () => {
    const out = lines([
      stmt({
        k: "if",
        cond: XB,
        then: [stmt({ k: "return", value: lit(1) })],
        else: [stmt({ k: "return", value: lit(2) })],
      }),
    ], RETURNS_NUM)
    expect(out).toContain("if x then")
    expect(out).toContain("else")
    expect(out.some((l) => l.includes("return"))).toBe(true)
  })

  it("emits throw as throwJs", () => {
    const out = lines([stmt({ k: "throw", value: lit(0) })])
    expect(out.join("\n")).toContain("throwJs")
  })

  it("a thrown value under the opaque carrier is encoded as its own type, never converted to the function's thrown type (T-FLOW-05)", () => {
    // `throws` is `number | undefined`: the flow site of `throw 7` has the target `Option num`, and converting would
    // hand `encNum` a `some 7`.
    const { bodyLines } = translateOne({ stmts: [stmt({ k: "throw", value: lit(7) })] }, { throws: { k: "option", some: NUM, none: "undef" } })
    expect(bodyLines.join("\n")).toBe("throwJs (TsLean.Oracle.encNum (TsLean.JsNum.int 7))")
  })

  it("emits try/catch with TsLean.tryCatch", () => {
    const out = lines([
      stmt({
        k: "try",
        body: [stmt({ k: "expr", expr: expr({ k: "call", callee: "v:input.ts#f", args: [] }) })],
        catchBinding: "l:e",
        handler: [stmt({ k: "expr", expr: expr({ k: "call", callee: "v:input.ts#g", args: [] }) })],
        finalizer: null,
      }),
    ])
    expect(out.join("\n")).toContain("TsLean.tryCatch")
    expect(out).toContain("  (fun e => do")
  })

  it("a return out of a try block is its outcome, re-dispatched after the try; finally is tryFinally", () => {
    const call = stmt({ k: "expr", expr: expr({ k: "call", callee: "v:input.ts#f", args: [] }) })
    const tryOf = (body: readonly TsirStmt[], finalizer: readonly TsirStmt[] | null = null) =>
      stmt({ k: "try", body, catchBinding: null, handler: [call], finalizer })
    const returned = lines([tryOf([stmt({ k: "return", value: lit(1) })])], RETURNS_NUM)
    expect(returned[0]).toMatch(/^let try_\d+ : TsLean\.Loop\.Ctl TsLean\.JsNum ← TsLean\.tryCatch$/)
    expect(returned).toContain("        return (TsLean.Loop.Ctl.ret (TsLean.JsNum.int 1))")
    expect(returned.join("\n")).toMatch(/\n\| \.ret (ret_\d+) =>\n {4}return \1\n\| _ => pure \(\)\nTsLean\.failModel TsLean\.ModelError\.unsupported$/)
    const finalized = lines([tryOf([call], [call])])
    expect(finalized[0]).toBe("TsLean.tryFinally")
    expect(finalized).toContain("  (TsLean.tryCatch")
  })

  it("carries an enclosing write through a try (T-P2-33): the blocks complete and throw with the carried locals", () => {
    const call = stmt({ k: "expr", expr: expr({ k: "call", callee: "v:input.ts#f", args: [] }) })
    const setTotal = (v: number) => stmt({ k: "assign", target: { k: "local", local: "l:total" }, value: lit(v) })
    const out = lines([stmt({ k: "try", body: [setTotal(1), call], catchBinding: null, handler: [setTotal(2)], finalizer: null })], { declare: ["total"] })
    const tag = "let try_1_lift : TsLean.Carry.Lift ε (type_of% total) := TsLean.Carry.tag total"
    expect(out).toEqual([
      "let (_, try_1_st) ← TsLean.Carry.run (ε := ε) (TsLean.tryCatch (ε := ε × type_of% total) (α := Unit × type_of% total)",
      "    (do",
      "        let mut total := total",
      `        ${tag}`,
      "        total := (TsLean.JsNum.int 1)",
      // the call after the assignment throws with `total` = 1
      `        ${tag}`,
      "        let _ ← TsLeanCorpus.Input.f",
      "        pure ((), total)",
      "      )",
      // the handler starts from the state at the throw
      "    (fun (_, try_1_s) => do",
      "        let mut total := try_1_s",
      `        ${tag}`,
      "        total := (TsLean.JsNum.int 2)",
      `        ${tag}`,
      "        pure ((), total)",
      "      )",
      "  )",
      "total := try_1_st",
    ])
  })

  it("carries a `Loop.run` loop's write inside a carried try (T-P2-61, was TSL-E505); refuses a jump out of finally (TSL-E504)", () => {
    const call = stmt({ k: "expr", expr: expr({ k: "call", callee: "v:input.ts#f", args: [] }) })
    const tryOf = (body: readonly TsirStmt[], finalizer: readonly TsirStmt[] | null = null) =>
      stmt({ k: "try", body, catchBinding: null, handler: [call], finalizer })
    const setTotal = stmt({ k: "assign", target: { k: "local", local: "l:total" }, value: lit(0) })
    const tag = "let try_1_lift : TsLean.Carry.Lift ε (type_of% total) := TsLean.Carry.tag total"
    // a `while` inside the try that assigns the carried local: the loop runs at the block's error type, and its
    // iteration re-declares the lift at its start (after the state rebinding) and after the assignment
    const loop = stmt({ k: "loop", kind: "while", label: null, init: [], cond: XB, update: [], body: [setTotal, call] })
    const whileFrame: Frame = { declare: ["total"], params: { x: { k: "bool" } } }
    const out = lines([tryOf([loop])], whileFrame)
    const run = out.findIndex((l) => l.includes("TsLean.Loop.run"))
    expect(out[run]).toContain("TsLean.Loop.run (ε := ε × type_of% total)")
    expect(out.slice(run + 1, run + 3).map((l) => l.trim())).toEqual(["let mut total := loop_2", tag])
    const assigned = out.findIndex((l, i) => i > run && l.trim() === "total := (TsLean.JsNum.int 0)")
    expect(out[assigned + 1]!.trim()).toBe(tag)
    // the same `while` nested in a compound statement of the carrying try, alone in one arm each (the T-P2-33 review
    // arms: an `if`'s `then`/`else` branch, a `switch` case/default, an unlabelled `for…of`, the handler and the
    // finalizer of a nested try, the carrying try's own handler and finalizer): carried at the pair error type
    const N = expr({ k: "var", ref: "l:n" })
    const caseOf = (body: readonly TsirStmt[]) => ({ match: { k: "literal", values: [1] }, body, fallsThrough: false })
    const ys = expr({ k: "var", ref: "l:ys", type: { k: "array", elem: NUM, readonly: true } })
    const innerTry = (handler: readonly TsirStmt[] | null, finalizer: readonly TsirStmt[] | null) =>
      stmt({ k: "try", body: [call], catchBinding: null, handler, finalizer })
    const nested: Readonly<Record<string, TsirStmt>> = {
      then: tryOf([stmt({ k: "if", cond: XB, then: [loop], else: [call] })]),
      else: tryOf([stmt({ k: "if", cond: XB, then: [call], else: [loop] })]),
      case: tryOf([stmt({ k: "switch", scrutinee: N, cases: [caseOf([loop])], default: [call] })]),
      default: tryOf([stmt({ k: "switch", scrutinee: N, cases: [caseOf([call])], default: [loop] })]),
      forOf: tryOf([stmt({ k: "forOf", binding: "l:y", iterable: ys, label: null, body: [call, loop] })]),
      "nested try handler": tryOf([innerTry([loop], null)]),
      "nested try finally": tryOf([innerTry([call], [loop])]),
      "own handler": stmt({ k: "try", body: [setTotal, call], catchBinding: null, handler: [loop], finalizer: null }),
      "own finally": stmt({ k: "try", body: [setTotal, call], catchBinding: null, handler: [call], finalizer: [loop] }),
      "own finally, no handler": stmt({ k: "try", body: [setTotal, call], catchBinding: null, handler: null, finalizer: [loop] }),
    }
    const nestedFrame: Frame = { declare: ["total"], params: { x: { k: "bool" }, n: NUM, ys: { k: "array", elem: NUM, readonly: true } as TsirType } }
    for (const [arm, whole] of Object.entries(nested)) {
      expect.soft(refusal([whole], nestedFrame), arm).toBe("emitted")
      expect.soft(lines([whole], nestedFrame).join("\n"), arm).toMatch(/TsLean\.Loop\.run \(ε := ε × type_of% total\)/)
    }
    // a labelled `for…of` whose label a nested loop jumps to is a `Loop.run` too: carried, its iteration re-declares
    // the lift (T-P2-33 review M13); without the labelled jump it is a Lean `for` in the carrying block
    const xs = expr({ k: "var", ref: "l:xs", type: { k: "array", elem: NUM, readonly: true } })
    const labelled = (jump: TsirStmt | null) => stmt({
      k: "forOf", binding: "l:i", iterable: xs, label: "outer",
      body: [stmt({ k: "forOf", binding: "l:j", iterable: xs, label: null, body: [setTotal, call, ...(jump === null ? [] : [stmt({ k: "if", cond: XB, then: [jump], else: [] })])] })],
    })
    const loopFrame: Frame = { declare: ["total"], params: { x: { k: "bool" }, xs: { k: "array", elem: NUM, readonly: true } as TsirType } }
    const labelledOut = lines([tryOf([labelled(stmt({ k: "continue", label: "outer" }))])], loopFrame)
    expect(labelledOut.join("\n")).toMatch(/TsLean\.Loop\.run \(ε := ε × type_of% total\)/)
    const unpacked = labelledOut.findIndex((l) => /^\s*let i :: loop_\d+_rest := loop_\d+_xs /.test(l))
    expect(unpacked).toBeGreaterThan(0)
    expect(labelledOut[unpacked + 1]!.trim()).toBe(tag)
    expect(lines([tryOf([labelled(null)])], loopFrame).join("\n")).not.toContain("TsLean.Loop.run")
    // a loop outside any carrying try keeps the function's error type
    expect(lines([loop], whileFrame).join("\n")).toContain("TsLean.Loop.run (ε := ε) ")
    expect(refusal([tryOf([call], [stmt({ k: "return", value: lit(9) })])], RETURNS_NUM)).toMatch(/^TSL-E504: `return` inside a `finally` block/)
    const inLoop = stmt({ k: "forOf", binding: "l:i", iterable: expr({ k: "var", ref: "l:xs", type: { k: "array", elem: NUM, readonly: true } }), label: null, body: [tryOf([call], [stmt({ k: "break", label: null })])] })
    expect(refusal([inLoop])).toMatch(/^TSL-E504: `break` out of a `finally` block/)
    // A local declared inside the try is its own.
    expect(refusal([tryOf([stmt({ k: "let", id: "l:t", name: "t", type: NUM, mutable: true, init: lit(0) }), stmt({ k: "assign", target: { k: "local", local: "l:t" }, value: lit(1) })])])).toBe("emitted")
  })

  it("refuses a carrying try in a backward function (TSL-E505, review F3); the same try in a forward function is carried", () => {
    // `r` is a local of the function, assigned in the try; the backward function also writes its parameter `c`
    const body = (bump: boolean): readonly TsirStmt[] => [
      ...(bump ? [bw.bumpCounter("c")] : []),
      bw.let_("r", NUM, bw.lit(0), true),
      bw.attempt([bw.assign(bw.at("r"), bw.lit(1)), bw.run(bw.call("fail", [], NUM))], null, [bw.ret(bw.local("r", NUM))]),
      bw.ret(bw.local("r", NUM)),
    ]
    const fail = bw.fn("fail", [], NUM, [bw.thr(bw.lit("y"))], { throws: bw.STR })
    const outcome = (bump: boolean) =>
      translateOne({ module: moduleOf(bw.REL, { types: bw.TYPES, functions: [bw.fn("bumpTry", bw.C, NUM, body(bump), bump ? { mutates: ["c"] } : {}), fail] }) }).outcome
    const backward = outcome(true)
    expect(backward.status === "refused" && `${backward.code}: ${backward.detail}`).toMatch(/^TSL-E505: the `try` statement assigns `r`, declared outside it, in a function that writes back to its parameters/)
    expect(outcome(false).status).toBe("emitted")
  })

  it("emits forOf as Lean for with the loop body indented", () => {
    const out = lines([
      stmt({
        k: "forOf",
        binding: "l:item",
        iterable: expr({ k: "var", ref: "l:xs", type: { k: "array", elem: NUM, readonly: true } }),
        body: [stmt({ k: "expr", expr: numOp("add", expr({ k: "var", ref: "l:item" }), lit(1)) })],
        label: null,
      }),
    ])
    expect(out.some((l) => l.startsWith("for item in "))).toBe(true)
    expect(out.some((l) => l.startsWith("  "))).toBe(true)
  })

  it("emits switch over literal cases as an if/else chain", () => {
    const out = lines([
      stmt({
        k: "switch",
        scrutinee: X,
        cases: [
          { match: { k: "literal", values: [1] }, body: [stmt({ k: "return", value: lit(1) })], fallsThrough: false },
          { match: { k: "literal", values: [2] }, body: [stmt({ k: "return", value: lit(2) })], fallsThrough: false },
        ],
        default: [stmt({ k: "return", value: lit(0) })],
      }),
    ], RETURNS_NUM)
    expect(out.filter((l) => l.includes("if ") || l.includes("else if ")).length).toBe(2)
  })

  it("refuses constructs it has no emission for, with a registered code (never a comment in place)", () => {
    expect(refusal([stmt({ k: "genBlock", lib: "lib:effect/Effect#gen", body: [] })])).toMatch(/^TSL-E500: a generator block/)
    expect(refusal([stmt({ k: "let", id: "l:n", name: "n", type: NUM, mutable: true, init: null }), stmt({ k: "return", value: expr({ k: "var", ref: "l:n" }) })], RETURNS_NUM)).toMatch(/^TSL-E508: `let n`/)
    expect(refusal([stmt({ k: "assign", target: { k: "index", base: { k: "local", local: "l:xs" }, index: lit(0) }, value: lit(1) })], { params: { xs: { k: "array", elem: NUM, readonly: false } } })).toMatch(/^TSL-E500: an assignment to an array element/)
    expect(refusal([stmt({ k: "expr", expr: expr({ k: "yieldStar", arg: X }) })])).toMatch(/^TSL-E500: `yield\*`/)
    expect(refusal([stmt({ k: "expr", expr: expr({ k: "typeTest", op: "isArray", arg: expr({ k: "var", ref: "l:x", type: LIB }), value: null, type: { k: "bool" } }) })], { params: { x: LIB } })).toMatch(/^TSL-E500: the type test `isArray`/)
    expect(refusal([stmt({ k: "expr", expr: expr({ k: "libCall", model: "lib:es/Array#prototype.nope", form: null, receiver: X, args: [] }) })])).toMatch(/^TSL-E500: the library call/)
    expect(refusal([stmt({ k: "expr", expr: expr({ k: "libConst", model: "lib:es/Math#LN2" }) })])).toMatch(/^TSL-E500: the library constant/)
    // An uninitialised optional local starts at `none` (JS `undefined`).
    expect(lines([stmt({ k: "let", id: "l:o", name: "o", type: { k: "option", some: NUM, none: "undef" }, mutable: true, init: null })])).toEqual(["let mut o : (Option TsLean.JsNum) := none"])
  })

  it("a switch case's break leaves the switch: a closing one is dropped, an early one restructures the case", () => {
    const sw = (body: readonly TsirStmt[]) => stmt({
      k: "forOf", binding: "l:i", iterable: expr({ k: "var", ref: "l:xs", type: { k: "array", elem: NUM, readonly: true } }), label: null,
      body: [stmt({ k: "switch", scrutinee: X, cases: [{ match: { k: "literal", values: [1] }, body, fallsThrough: false }], default: null })],
    })
    const closing = lines([sw([stmt({ k: "expr", expr: X }), stmt({ k: "break", label: null })])])
    // The closing `break` leaves the switch, not the enclosing loop.
    expect(closing.some((l) => l.trim() === "break")).toBe(false)
    // `case 1: if (x) break; f(); break` → `if x then pure () else f()`.
    const early = lines([sw([stmt({ k: "if", cond: XB, then: [stmt({ k: "break", label: null })], else: [] }), stmt({ k: "expr", expr: expr({ k: "call", callee: "v:input.ts#f", args: [] }) }), stmt({ k: "break", label: null })])])
    expect(early.some((l) => l.trim() === "break")).toBe(false)
    expect(early.join("\n")).toMatch(/if x then\n\s+pure \(\)\n\s+else\n\s+let _ ← TsLeanCorpus\.Input\.f/)
    // One inside a `try` cannot be moved.
    const inTry = stmt({ k: "try", body: [stmt({ k: "break", label: null })], catchBinding: null, handler: [], finalizer: null })
    expect(refusal([sw([inTry, stmt({ k: "break", label: null })])])).toMatch(/^TSL-E506/)
    // `continue` inside the switch continues the loop.
    expect(lines([sw([stmt({ k: "continue", label: null })])]).some((l) => l.trim() === "continue")).toBe(true)
  })
})

describe("loops (T-P2-32)", () => {
  const XS = expr({ k: "var", ref: "l:xs", type: { k: "array", elem: NUM, readonly: true } })
  const loop = stmt({
    k: "loop",
    kind: "while",
    init: [],
    cond: numOp("lt", X, lit(3)),
    update: [stmt({ k: "assign", target: { k: "local", local: "l:x" }, value: numOp("add", X, lit(1)) })],
    body: [stmt({ k: "assign", target: { k: "local", local: "l:total" }, value: numOp("add", X, X) })],
    label: null,
  })

  it("a while loop is a Loop.run over its carried locals, rebound after it (never a comment)", () => {
    const out = lines([loop], { declare: ["total", "x"] }).join("\n")
    expect(out).not.toContain("--")
    expect(out).toContain("let (_, loop_1_st) ← TsLean.Loop.run (ε := ε) (ρ := Unit) (fun (loop_1 : type_of% (total, x)) => do")
    expect(out).toMatch(/let mut total := loop_1\.1\n\s+let mut x := loop_1\.2\n/)
    // The test comes first: a false test leaves with the state.
    expect(out).toMatch(/if !lt_\d+ then\n\s+return \(TsLean\.Loop\.Step\.done \.normal \(total, x\)\)/)
    // The update runs after the body; the iteration ends with the next state. The loop's lines end with the rebinding:
    // no no-op `pure ()` after it (T-OUT-24, a dozen of those timed out Lean's heartbeats).
    expect(out).toMatch(/total := add_\d+\n[^]*x := add_\d+\n\s+pure \(TsLean\.Loop\.Step\.next \(total, x\)\)\n\s+\) \(total, x\)\ntotal := loop_1_st\.1\nx := loop_1_st\.2$/)
  })

  it("a loop nothing reads the outcome of is a rooted `discard` statement, with nothing after it (T-OUT-24)", () => {
    const quiet = lines([stmt({ ...(loop as object), update: [], body: [] })], { declare: ["total", "x"] }).join("\n")
    expect(quiet.startsWith("_root_.Functor.discard <| TsLean.Loop.run (ε := ε) (ρ := Unit) (fun (loop_1 : type_of% ()) => do\n")).toBe(true)
    expect(quiet).toMatch(/\n\s+\) \(\)$/)
    expect(quiet).not.toContain("let (")
  })

  it("do…while tests after the body; a for initialiser's locals are the loop's own", () => {
    const doWhile = lines([stmt({ ...(loop as object), kind: "doWhile", update: [] })], { declare: ["total", "x"] }).join("\n")
    expect(doWhile).not.toMatch(/if !/)
    // (without the update, `x` is not carried: only `total` is assigned)
    expect(doWhile).toMatch(/total := add_\d+\n\s+let lt_\d+ ← TsLean\.JsNum\.lt x \(TsLean\.JsNum\.int 3\)\n\s+pure \(if lt_\d+ then TsLean\.Loop\.Step\.next total else TsLean\.Loop\.Step\.done \.normal total\)/)
    const forLoop = lines([stmt({ ...(loop as object), kind: "for", init: [stmt({ k: "let", id: "l:i", name: "i", type: NUM, mutable: true, init: lit(0) })] })], { declare: ["total", "x"] }).join("\n")
    expect(forLoop).toMatch(/^let loop_1_s0 ← \(do\n\s+let mut i := \(TsLean\.JsNum\.int 0\)\n\s+pure \(total, x, i\)/)
    // `i` is not rebound after the loop (JS scopes it to the loop).
    expect(forLoop).not.toMatch(/\ni := /)
  })

  it("collects the locals a loop assigns that are declared outside it (JS block scoping)", () => {
    expect(assignedOuterLocals([loop], local)).toEqual(["total", "x"])
    const shadowing = stmt({ ...(loop as object), body: [stmt({ k: "let", id: "l:total", name: "total", type: NUM, mutable: true, init: lit(0) }), ...(loop as unknown as { body: TsirStmt[] }).body] })
    expect(assignedOuterLocals([shadowing], local)).toEqual(["x"])
  })

  it("break/continue leave the innermost for…of; a labelled jump past it makes the outer one a Loop.run", () => {
    const nested = (jump: TsirStmt) => [stmt({
      k: "forOf", binding: "l:i", iterable: XS, label: "outer",
      body: [stmt({ k: "forOf", binding: "l:j", iterable: XS, body: [jump], label: null })],
    })]
    const inner = lines(nested(stmt({ k: "break", label: null })))
    expect(inner.some((l) => l.trim() === "break")).toBe(true)
    expect(inner[0]).toBe("for i in xs do")
    const outer = lines(nested(stmt({ k: "break", label: "outer" }))).join("\n")
    expect(outer).toMatch(/let i :: loop_1_rest := loop_1_xs \| return \(TsLean\.Loop\.Step\.done \.normal loop_1_xs\)/)
    expect(outer).toContain("  for j in xs do\n      return (TsLean.Loop.Step.done .normal loop_1_rest)")
    const cont = lines(nested(stmt({ k: "continue", label: "outer" }))).join("\n")
    expect(cont).toContain("return (TsLean.Loop.Step.next loop_1_rest)")
  })

  it("a for…of binding the body reassigns is a mutable copy", () => {
    const out = lines([stmt({ k: "forOf", binding: "l:v", iterable: XS, label: null, body: [stmt({ k: "assign", target: { k: "local", local: "l:v" }, value: lit(0) })] })])
    expect(out.slice(0, 3)).toEqual(["for v in xs do", "  let mut v := v", "  v := (TsLean.JsNum.int 0)"])
  })

  it("a jump out of a nested loop is its outcome, re-dispatched by the enclosing loop", () => {
    const inner = stmt({ k: "loop", kind: "while", init: [], cond: null, update: [], body: [stmt({ k: "break", label: "outer" })], label: null })
    const outer = stmt({ k: "loop", kind: "while", init: [], cond: null, update: [], body: [inner], label: "outer" })
    const out = lines([outer]).join("\n")
    expect(out).toContain("return (TsLean.Loop.Step.done (.brk 1) ())")
    expect(out).toMatch(/match loop_2_ctl with\n\s+\| \.brk 1 =>\n\s+return \(TsLean\.Loop\.Step\.done \.normal \(\)\)\n\s+\| _ => pure \(\)/)
  })
})

describe("a let without an initialiser starts from a placeholder only where it is written before any read (T-P2-36)", () => {
  const N = expr({ k: "var", ref: "l:n" })
  const decl = (type: TsirType = NUM) => stmt({ k: "let", id: "l:n", name: "n", type, mutable: true, init: null })
  const write = (value: TsirExpr = lit(1)) => stmt({ k: "assign", target: { k: "local", local: "l:n" }, value })
  const ret = (value: TsirExpr = N) => stmt({ k: "return", value })
  const iff = (then: readonly TsirStmt[], els: readonly TsirStmt[], cond: TsirExpr = XB) => stmt({ k: "if", cond, then, else: els })
  const frame: Frame = { ...RETURNS_NUM, params: { x: { k: "bool" } } }

  it("emits the placeholder when every path writes it first, or leaves, or never names it", () => {
    expect(lines([decl(), iff([write()], [write(lit(2))]), ret()], frame)[0]).toBe("let mut n : TsLean.JsNum := (TsLean.JsNum.int 0)")
    expect(refusal([decl(), iff([write()], [ret(lit(0))]), ret()], frame)).toBe("emitted")
    // a branch that does not write it, then an unconditional write
    expect(refusal([decl(), iff([write()], []), write(lit(3)), ret()], frame)).toBe("emitted")
    // never named again: unobservable
    expect(refusal([decl(), ret(lit(0))], frame)).toBe("emitted")
    // the placeholder of each primitive type
    expect(lines([decl({ k: "str" }), ret(lit(0))], frame)[0]).toBe('let mut n : TsLean.JsString := (TsLean.JsString.ofUtf16 "")')
    expect(lines([decl({ k: "bool" }), ret(lit(0))], frame)[0]).toBe("let mut n : Bool := false")
    expect(lines([decl({ k: "array", elem: NUM, readonly: false }), ret(lit(0))], frame)[0]).toBe("let mut n : (List TsLean.JsNum) := []")
    expect(lines([decl({ k: "bigint" }), ret(lit(0))], frame)[0]).toBe("let mut n : Int := (0 : Int)")
    expect(lines([decl({ k: "lit", value: "a" } as TsirType), ret(lit(0))], frame)[0]).toMatch(/^let mut n : .* := \(TsLean\.JsString\.ofUtf16 "a"\)$/)
  })

  it("keeps TSL-E508 for a read that a write does not precede on every path", () => {
    const e508 = /^TSL-E508: `let n` .*not proven to follow a write/
    // read straight away; a write that reads it (`n = n + 1`)
    expect(refusal([decl(), ret()], frame)).toMatch(e508)
    expect(refusal([decl(), write(numOp("add", N, lit(1))), ret()], frame)).toMatch(e508)
    // one branch completes without writing it, then a read
    expect(refusal([decl(), iff([write()], []), ret()], frame)).toMatch(e508)
    // a branch reads it before writing it; the test reads it
    expect(refusal([decl(), iff([ret(), write()], [write()]), ret()], frame)).toMatch(e508)
    // the same, in the else branch
    expect(refusal([decl(), iff([write()], [ret(), write(lit(2))]), ret()], frame)).toMatch(e508)
    expect(refusal([decl(), iff([write()], [write()], expr({ k: "num", op: "eq", args: [N, lit(1)], type: { k: "bool" } })), ret()], frame)).toMatch(e508)
    // a closure that reads it, built before the write (TypeScript's definite-assignment check does not see it)
    const reader = stmt({ k: "let", id: "l:f", name: "f", type: { k: "fn", params: [], result: NUM, throws: null }, mutable: false, init: expr({ k: "lambda", params: [], body: N, captures: ["l:n"], type: { k: "fn", params: [], result: NUM, throws: null } }) })
    expect(refusal([decl(), reader, write(), ret()], frame)).toMatch(e508)
    // a write inside a loop or a try is not followed into
    const loop = stmt({ k: "forOf", binding: "l:i", iterable: expr({ k: "var", ref: "l:xs", type: { k: "array", elem: NUM, readonly: true } }), label: null, body: [write()] })
    expect(refusal([decl(), loop, ret()], { ...frame, params: { x: { k: "bool" }, xs: { k: "array", elem: NUM, readonly: true } } })).toMatch(e508)
  })

  it("keeps TSL-E508 for a type with no placeholder value", () => {
    expect(refusal([decl({ k: "map", key: { k: "str" }, value: NUM }), iff([write()], [write()]), ret(lit(0))], frame)).toMatch(/^TSL-E508: `let n` .*nor a placeholder value/)
  })
})
