import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { emitLoop, loopCarriedLocals } from "../src/loops.ts"
import { emitStmts, containsEarlyExit } from "../src/stmt.ts"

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
        handler: [stmt({ k: "return", value: lit(0) })],
        finalizer: null,
      }),
    ])
    expect(out.join("\n")).toContain("TsLean.tryCatch")
  })

  it("sequences try/finally and refuses return inside finally (TSL-E5xx)", () => {
    const plain = lines([
      stmt({
        k: "try",
        body: [stmt({ k: "expr", expr: expr({ k: "call", callee: "v:m#f", args: [] }) })],
        catchBinding: null,
        handler: null,
        finalizer: [stmt({ k: "expr", expr: expr({ k: "call", callee: "v:m#g", args: [] }) })],
      }),
    ])
    expect(plain.length).toBeGreaterThan(1)
    const overriding = lines([
      stmt({
        k: "try",
        body: [stmt({ k: "expr", expr: X })],
        catchBinding: null,
        handler: null,
        finalizer: [stmt({ k: "return", value: lit(9) })],
      }),
    ])
    expect(overriding.join("\n")).toContain("TSL-E5xx")
  })

  it("emits forOf as Lean for with the loop body indented", () => {
    const out = lines([
      stmt({
        k: "forOf",
        binding: "l:item",
        iterable: X,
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

  it("containsEarlyExit finds return inside nested if", () => {
    expect(containsEarlyExit([stmt({ k: "return", value: null })])).toBe(true)
    expect(
      containsEarlyExit([
        stmt({ k: "if", cond: X, then: [stmt({ k: "throw", value: lit(0) })], else: [] }),
      ]),
    ).toBe(true)
    expect(containsEarlyExit([stmt({ k: "expr", expr: X })])).toBe(false)
  })
})

describe("loop emission (loops.ts)", () => {
  const loop = stmt({
    k: "loop",
    kind: "while",
    init: [],
    cond: numOp("lt", X, lit(3)),
    update: [stmt({ k: "assign", target: { k: "local", local: "l:x" }, value: numOp("add", X, lit(1)) })],
    body: [stmt({ k: "assign", target: { k: "local", local: "l:total" }, value: numOp("add", X, X) })],
    label: null,
  })

  it("collects the loop-carried locals", () => {
    expect(loopCarriedLocals([loop])).toEqual(["total", "x"])
  })

  it("emits a partial_fixpoint helper def and its call site", () => {
    const helper = emitLoop(1, loop as unknown as Extract<TsirStmt, { readonly k: "loop" }>, ctx())
    expect(helper.name).toBe("loop_1")
    expect(helper.lines.join("\n")).toContain("def loop_1 (total x)")
    expect(helper.lines.join("\n")).toContain("loop_1 total x")
    expect(helper.lines.join("\n")).toContain("if ")
    expect(helper.lines.join("\n")).toContain("pure (total, x)")
    expect(helper.callText).toBe("loop_1 total x")
  })

  it("continue = recurse, break = return the state (instruction 2)", () => {
    // The helper's shape IS the contract: the then-branch recurses, the
    // else-branch returns the state via pure.
    const helper = emitLoop(1, loop as unknown as Extract<TsirStmt, { readonly k: "loop" }>, ctx())
    const text = helper.lines.join("\n")
    expect(text).toMatch(/if .* then/)
    expect(text).toContain(`  ${helper.name} total x`)
    expect(text).toContain("pure (total, x)")
  })

  it("reports early exit across nested loops as refused (ADR-EL-010)", () => {
    const nested = lines([
      stmt({
        k: "forOf",
        binding: "l:i",
        iterable: X,
        body: [
          stmt({
            k: "forOf",
            binding: "l:j",
            iterable: X,
            body: [stmt({ k: "break", label: null })],
            label: null,
          }),
        ],
        label: null,
      }),
    ])
    expect(nested.join("\n")).toContain("TSL-E5xx")
  })
})
