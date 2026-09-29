import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { assignedOuterLocals } from "../src/loops.ts"
import { TranslatorRefusal } from "../src/refusal.ts"
import { emitStmts } from "../src/stmt.ts"

const NUM: TsirType = { k: "num" }
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const meta = { type: NUM, span: SPAN }

function expr(e: Record<string, unknown>): TsirExpr {
  return { ...meta, ...e } as unknown as TsirExpr
}

const X = expr({ k: "var", ref: "l:x" })
const lit = (value: number): TsirExpr => expr({ k: "lit", value })
const numOp = (op: string, ...args: readonly TsirExpr[]): TsirExpr => expr({ k: "num", op, args })

function ctx() {
  let counter = 0
  return { fresh: (base: string) => `${base}_${++counter}` }
}

function stmt(s: Record<string, unknown>): TsirStmt {
  return s as unknown as TsirStmt
}

function lines(stmts: readonly TsirStmt[]): readonly string[] {
  return emitStmts(stmts, ctx()).lines
}

/** The registered code a statement list is refused with. */
function refusal(stmts: readonly TsirStmt[]): string {
  try {
    emitStmts(stmts, ctx())
  } catch (error) {
    if (error instanceof TranslatorRefusal) return `${error.code}: ${error.detail}`
    throw error
  }
  return "emitted"
}

describe("statement emission", () => {
  it("emits let with := for pure inits and ← for monadic ones", () => {
    const out = lines([
      stmt({ k: "let", id: "l:a", name: "a", type: NUM, mutable: false, init: numOp("add", X, lit(1)) }),
      stmt({ k: "let", id: "l:b", name: "b", type: NUM, mutable: true, init: expr({ k: "call", callee: "v:m#f", args: [] }) }),
    ])
    // A fallible init is bound with ← first; the local is then a plain := of the bound name.
    expect(out.some((l) => /^let add_\d+ ← TsLean\.JsNum\.add x /.test(l))).toBe(true)
    expect(out.some((l) => /^let a := add_\d+$/.test(l))).toBe(true)
    expect(out.some((l) => /^let mut b := f_\d+$/.test(l))).toBe(true)
  })

  it("emits assignment to locals and field places", () => {
    const out = lines([
      stmt({ k: "assign", target: { k: "local", local: "l:total" }, value: lit(0) }),
      stmt({ k: "assign", target: { k: "field", base: { k: "local", local: "l:cfg" }, name: "done" }, value: expr({ k: "lit", value: true }) }),
    ])
    expect(out[0]).toContain("total := ")
    expect(out[1]).toBe("cfg := { cfg with done := true }")
  })

  it("emits if with then/else blocks", () => {
    const out = lines([
      stmt({
        k: "if",
        cond: X,
        then: [stmt({ k: "return", value: lit(1) })],
        else: [stmt({ k: "return", value: lit(2) })],
      }),
    ])
    expect(out).toContain("if x then")
    expect(out).toContain("else")
    expect(out.some((l) => l.includes("return"))).toBe(true)
  })

  it("emits throw as throwJs", () => {
    const out = lines([stmt({ k: "throw", value: lit(0) })])
    expect(out.join("\n")).toContain("throwJs")
  })

  it("emits try/catch with TsLean.tryCatch", () => {
    const out = lines([
      stmt({
        k: "try",
        body: [stmt({ k: "expr", expr: expr({ k: "call", callee: "v:m#f", args: [] }) })],
        catchBinding: "l:e",
        handler: [stmt({ k: "expr", expr: expr({ k: "call", callee: "v:m#g", args: [] }) })],
        finalizer: null,
      }),
    ])
    expect(out.join("\n")).toContain("TsLean.tryCatch")
    expect(out).toContain("  (fun e => do")
  })

  it("refuses what a separate try `do` term cannot carry: return out of it, enclosing writes, finally", () => {
    const call = stmt({ k: "expr", expr: expr({ k: "call", callee: "v:m#f", args: [] }) })
    const tryOf = (body: readonly TsirStmt[], finalizer: readonly TsirStmt[] | null = null) =>
      stmt({ k: "try", body, catchBinding: null, handler: [call], finalizer })
    expect(refusal([tryOf([stmt({ k: "return", value: lit(1) })])])).toMatch(/^TSL-E500: `return` out of a `try` block/)
    expect(refusal([tryOf([stmt({ k: "assign", target: { k: "local", local: "l:total" }, value: lit(0) })])])).toMatch(/^TSL-E505: .*`total`/)
    expect(refusal([tryOf([call], [call])])).toMatch(/^TSL-E500: `try … finally`/)
    // A local declared inside the try is its own.
    expect(refusal([tryOf([stmt({ k: "let", id: "l:t", name: "t", type: NUM, mutable: true, init: lit(0) }), stmt({ k: "assign", target: { k: "local", local: "l:t" }, value: lit(1) })])])).toBe("emitted")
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
    ])
    expect(out.filter((l) => l.includes("if ") || l.includes("else if ")).length).toBe(2)
  })

  it("refuses constructs it has no emission for, with a registered code (never a comment in place)", () => {
    expect(refusal([stmt({ k: "genBlock", lib: "lib:effect/Effect#gen", body: [] })])).toMatch(/^TSL-E500: a generator block/)
    expect(refusal([stmt({ k: "let", id: "l:n", name: "n", type: NUM, mutable: true, init: null })])).toMatch(/^TSL-E508: `let n`/)
    expect(refusal([stmt({ k: "assign", target: { k: "index", base: { k: "local", local: "l:xs" }, index: lit(0) }, value: lit(1) })])).toMatch(/^TSL-E500: an assignment to an array element/)
    expect(refusal([stmt({ k: "expr", expr: expr({ k: "yieldStar", arg: X }) })])).toMatch(/^TSL-E500: `yield\*`/)
    expect(refusal([stmt({ k: "expr", expr: expr({ k: "typeTest", op: "isArray", arg: X, value: null, type: { k: "bool" } }) })])).toMatch(/^TSL-E500: the type test `isArray`/)
    expect(refusal([stmt({ k: "expr", expr: expr({ k: "libCall", model: "lib:es/Array#prototype.nope", receiver: X, args: [] }) })])).toMatch(/^TSL-E500: the library call/)
    expect(refusal([stmt({ k: "expr", expr: expr({ k: "libConst", model: "lib:es/Math#PI" }) })])).toMatch(/^TSL-E500: the library constant/)
    // An uninitialised optional local starts at `none` (JS `undefined`).
    expect(lines([stmt({ k: "let", id: "l:o", name: "o", type: { k: "option", some: NUM, none: "undef" }, mutable: true, init: null })])).toEqual(["let mut o : (Option TsLean.JsNum) := none"])
  })

  it("a switch case's closing break is the switch's own exit; an earlier one is refused (TSL-E506)", () => {
    const sw = (body: readonly TsirStmt[]) => stmt({
      k: "forOf", binding: "l:i", iterable: expr({ k: "var", ref: "l:xs", type: { k: "array", elem: NUM, readonly: true } }), label: null,
      body: [stmt({ k: "switch", scrutinee: X, cases: [{ match: { k: "literal", values: [1] }, body, fallsThrough: false }], default: null })],
    })
    const closing = lines([sw([stmt({ k: "expr", expr: X }), stmt({ k: "break", label: null })])])
    // The closing `break` leaves the switch, not the enclosing loop.
    expect(closing.some((l) => l.trim() === "break")).toBe(false)
    expect(refusal([sw([stmt({ k: "if", cond: X, then: [stmt({ k: "break", label: null })], else: [] }), stmt({ k: "break", label: null })])])).toMatch(/^TSL-E506/)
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

  it("a while/for/do-while loop is refused, never replaced by a comment", () => {
    expect(refusal([loop])).toMatch(/^TSL-E500: a `while` loop has no emission yet/)
  })

  it("collects the locals a loop assigns that are declared outside it (JS block scoping)", () => {
    expect(assignedOuterLocals([loop])).toEqual(["total", "x"])
    const shadowing = stmt({ ...(loop as object), body: [stmt({ k: "let", id: "l:total", name: "total", type: NUM, mutable: true, init: lit(0) }), ...(loop as unknown as { body: TsirStmt[] }).body] })
    expect(assignedOuterLocals([shadowing])).toEqual(["x"])
  })

  it("break/continue leave the innermost for…of; a labelled jump past it is refused", () => {
    const nested = (jump: TsirStmt) => [stmt({
      k: "forOf", binding: "l:i", iterable: XS, label: "outer",
      body: [stmt({ k: "forOf", binding: "l:j", iterable: XS, body: [jump], label: null })],
    })]
    expect(lines(nested(stmt({ k: "break", label: null }))).some((l) => l.trim() === "break")).toBe(true)
    expect(refusal(nested(stmt({ k: "break", label: "outer" })))).toMatch(/^TSL-E500: `break outer` leaves a loop other than the innermost/)
    expect(refusal(nested(stmt({ k: "continue", label: "outer" })))).toMatch(/^TSL-E500: `continue outer`/)
  })
})
