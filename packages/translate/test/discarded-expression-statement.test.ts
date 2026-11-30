import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { functionOf, translateOne } from "./support/translate-one.ts"

/** T-P2-42: an expression statement discards its value (`guard(i);`, `failWith(n);`, `g(n) + 1;`). Its bindings still
 * run, in order (the call and its throw are the statement's effect), but the binder of the discarded value is `_`:
 * a named binder nothing reads made Lean's `linter.unusedVariables` warn in every build of generated code
 * (`EmittedLoops.lean`: `failWith_23`, `guard_80`, `guard_207`). */

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const e = (node: Record<string, unknown>, type: TsirType = NUM): TsirExpr => ({ ...node, type, span: SPAN }) as unknown as TsirExpr
const lit = (value: number): TsirExpr => e({ k: "lit", value })
const n = e({ k: "var", ref: "l:n" })
const flag = e({ k: "var", ref: "l:b" }, BOOL)
const g = (arg: TsirExpr): TsirExpr => e({ k: "call", callee: "v:input.ts#g", args: [arg] })
const exprStmt = (expr: TsirExpr): TsirStmt => ({ k: "expr", expr }) as unknown as TsirStmt
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as unknown as TsirStmt

/** `function g(n: number): number` that may throw (a fallible, monadic callee). */
const G = functionOf("input.ts", "g", { params: { n: NUM }, result: NUM, throws: NUM, body: [ret(n)] })

const body = (stmts: readonly TsirStmt[]): readonly string[] =>
  translateOne({ stmts: [...stmts, ret(lit(0))] }, { functions: [G], params: { n: NUM, b: BOOL }, result: NUM, throws: NUM }).bodyLines

/** The names a `let <name> ←` / `let <name> :=` (optionally typed) binds in `lines` that no other line reads. */
function unusedBinders(lines: readonly string[]): readonly string[] {
  const text = lines.join("\n")
  const bound = [...text.matchAll(/\blet (?:mut )?([A-Za-z][A-Za-z0-9_]*)\b(?: :[^\n←=]*)? (?:←|:=)/g)].map((m) => m[1]!)
  return bound.filter((name) => (text.match(new RegExp(`\\b${name}\\b`, "g")) ?? []).length < 2)
}

describe("an expression statement binds its discarded value to `_` (T-P2-42)", () => {
  it("a discarded call is run as `let _ ← g n`, with no named binder", () => {
    const lines = body([exprStmt(g(n))])
    expect(lines[0]).toBe("let _ ← TsLeanCorpus.Input.g n")
    expect(unusedBinders(lines)).toEqual([])
  })

  it("a discarded arithmetic over a call keeps the call's binder (it is read) and discards only the sum", () => {
    const lines = body([exprStmt(e({ k: "num", op: "add", args: [g(n), lit(1)] }))])
    expect(lines[0]).toMatch(/^let (g_\d+) ← TsLeanCorpus\.Input\.g n$/)
    expect(lines[1]).toMatch(/^let _ ← TsLean\.JsNum\.add g_\d+ \(TsLean\.JsNum\.int 1\)$/)
    expect(unusedBinders(lines)).toEqual([])
  })

  it("a discarded conditional runs its taken branch's call under `let _ ← if …`", () => {
    const lines = body([exprStmt(e({ k: "cond", test: flag, then: g(lit(1)), else: g(lit(2)) }))])
    expect(lines.join("\n")).toMatch(/^let _ ← if b then do\n/)
    expect(lines.join("\n")).toContain("TsLeanCorpus.Input.g (TsLean.JsNum.int 1)")
    expect(lines.join("\n")).toContain("TsLeanCorpus.Input.g (TsLean.JsNum.int 2)")
    expect(unusedBinders(lines)).toEqual([])
  })

  it("several discarded calls in a row each run, in order, all bound to `_`", () => {
    const lines = body([exprStmt(g(lit(1))), exprStmt(g(lit(2))), exprStmt(g(n))])
    expect(lines.slice(0, 3)).toEqual([
      "let _ ← TsLeanCorpus.Input.g (TsLean.JsNum.int 1)",
      "let _ ← TsLeanCorpus.Input.g (TsLean.JsNum.int 2)",
      "let _ ← TsLeanCorpus.Input.g n",
    ])
  })

  it("a call whose value is used keeps its named binder", () => {
    const lines = translateOne({ stmts: [ret(g(n))] }, { functions: [G], params: { n: NUM }, result: NUM, throws: NUM }).bodyLines
    expect(lines[0]).toMatch(/^let g_\d+ ← TsLeanCorpus\.Input\.g n$/)
    expect(unusedBinders(lines)).toEqual([])
  })
})
