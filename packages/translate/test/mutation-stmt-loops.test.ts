import { describe, expect, it } from "vitest"
import type { Place, TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { assignedOuterLocals, declaredName, placeRootName, type WriteBacks } from "../src/loops.ts"

/** In-process coverage of the loop-state scope analysis (`src/loops.ts`) for the Stryker run (T-P2-74).
 *
 * `assignedOuterLocals(stmts)` is the set of locals `stmts` write (an assignment's root, or a place a backward call
 * writes back) that are declared OUTSIDE `stmts`, sorted (ADR-EL-010; the emitted Lean's block scoping is JS's):
 * - a `let` declares its name for the rest of its block, a `for…of` binding and a `for` initialiser for the loop, a
 *   catch binding for its handler; a write to such a local is not outer;
 * - the write-backs of the calls of every expression position count (a `let` initialiser, an assigned value, an
 *   expression statement, a `return`/`throw` value, an `if` condition, a `switch` scrutinee, a `for…of` iterable, a
 *   loop condition), and every nested block is walked (branches, cases, default, bodies, update, handler, finalizer,
 *   a `genBlock`). */

const T: TsirType = { k: "num" }
const SPAN = { file: "m.ts", start: { line: 1, column: 0 }, end: { line: 1, column: 1 } } as never
/** The emitter's local naming, as a test double: the id without its `l:` prefix. */
const local = (id: string): string => id.replace(/^l:/, "")
const v = (name: string): TsirExpr => ({ k: "var", ref: `l:${name}`, type: T, span: SPAN }) as unknown as TsirExpr
const lit = (value: number): TsirExpr => ({ k: "lit", value, type: T, span: SPAN }) as TsirExpr
/** A call of the backward function `bump`, which writes back its first argument. */
const bump = (name: string): TsirExpr => ({ k: "call", callee: "v:m.ts#bump", args: [v(name)], type: T, span: SPAN }) as unknown as TsirExpr
const writeBacks: WriteBacks = (call) => (String(call.callee) === "v:m.ts#bump" ? call.args.map((a) => (a.k === "var" ? ({ k: "local", local: a.ref } as Place) : null)) : [])
const at = (name: string): Place => ({ k: "local", local: `l:${name}` }) as unknown as Place
const assign = (name: string, value: TsirExpr = lit(1)): TsirStmt => ({ k: "assign", target: at(name), value })
const let_ = (name: string, init: TsirExpr | null = lit(0)): TsirStmt => ({ k: "let", id: `l:${name}`, name, type: T, mutable: true, init }) as unknown as TsirStmt
const outer = (stmts: readonly TsirStmt[]): readonly string[] => assignedOuterLocals(stmts, local, writeBacks)

describe("declaredName and placeRootName", () => {
  it("a declared local is named by the emitter's local name, or by its source name when that is empty", () => {
    expect(declaredName("l:x", "src", local)).toBe("x")
    expect(declaredName("l:x", "src", () => "")).toBe("src")
  })

  it("an assignment place's root is the local below every field and index", () => {
    const deep = { k: "field", base: { k: "index", base: at("o"), index: lit(0) }, name: "f" } as unknown as Place
    expect(placeRootName(deep, local)).toBe("o")
  })
})

describe("assignedOuterLocals: which writes reach outside the statements", () => {
  it("an assignment to a local declared outside is outer; one declared earlier in the block is not; the result is sorted", () => {
    expect(outer([assign("b"), let_("x"), assign("x"), assign("a")])).toEqual(["a", "b"])
  })

  it("a write before the `let` of the same name is outer (the `let` declares for the rest of its block only)", () => {
    expect(outer([assign("x"), let_("x")])).toEqual(["x"])
  })

  it("the write-back of a backward call is outer in every expression position of a statement", () => {
    const positions: Record<string, TsirStmt> = {
      "let initialiser": let_("y", bump("p")),
      "assigned value": assign("y", bump("p")),
      "expression statement": { k: "expr", expr: bump("p") } as TsirStmt,
      "return value": { k: "return", value: bump("p") } as TsirStmt,
      "throw value": { k: "throw", value: bump("p") } as TsirStmt,
      "if condition": { k: "if", cond: bump("p"), then: [], else: [] },
      "switch scrutinee": { k: "switch", scrutinee: bump("p"), cases: [], default: null },
      "for…of iterable": { k: "forOf", binding: "l:e", iterable: bump("p"), body: [], label: null } as unknown as TsirStmt,
      "loop condition": { k: "loop", kind: "while", init: [], cond: bump("p"), update: [], body: [], label: null },
    }
    for (const [where, stmt] of Object.entries(positions)) {
      expect(outer([stmt]).includes("p"), where).toBe(true)
    }
  })

  it("the write-back to a local declared inside the statements is not outer; a non-place argument writes nothing back", () => {
    expect(outer([let_("q"), { k: "expr", expr: bump("q") } as TsirStmt])).toEqual([])
    const fresh = { k: "call", callee: "v:m.ts#bump", args: [lit(3)], type: T, span: SPAN } as unknown as TsirExpr
    expect(outer([{ k: "expr", expr: fresh } as TsirStmt])).toEqual([])
  })

  it("a call writes back nothing without a write-back oracle", () => {
    expect(assignedOuterLocals([{ k: "expr", expr: bump("p") } as TsirStmt], local)).toEqual([])
  })

  it("every nested block is walked: if branches, switch cases and default, try body, handler and finalizer, genBlock", () => {
    const stmts: TsirStmt[] = [
      { k: "if", cond: lit(1), then: [assign("a")], else: [assign("b")] },
      { k: "switch", scrutinee: lit(1), cases: [{ match: { k: "lit", value: 1 }, body: [assign("c")], fallsThrough: false } as never], default: [assign("d")] },
      { k: "try", body: [assign("e")], catchBinding: null, handler: [assign("f")], finalizer: [assign("g")] },
      { k: "genBlock", lib: "effect:Effect.gen", body: [assign("h")] } as unknown as TsirStmt,
    ]
    expect(outer(stmts)).toEqual(["a", "b", "c", "d", "e", "f", "g", "h"])
  })

  it("a `let` inside a nested block does not hide the name after the block", () => {
    expect(outer([{ k: "if", cond: lit(1), then: [let_("x")], else: [] }, assign("x")])).toEqual(["x"])
  })

  it("a `for…of` binding is scoped to the loop body: writing it is not outer, but its body's other writes are", () => {
    const loop = { k: "forOf", binding: "l:e", iterable: v("xs"), body: [assign("e"), assign("acc")], label: null } as unknown as TsirStmt
    expect(outer([loop])).toEqual(["acc"])
    expect(outer([loop, assign("e")])).toEqual(["acc", "e"])
  })

  it("a `for` initialiser is scoped to the loop; its condition, update and body are walked", () => {
    const loop: TsirStmt = { k: "loop", kind: "for", init: [let_("i")], cond: v("i"), update: [assign("i"), assign("u")], body: [assign("i"), assign("s")], label: null }
    expect(outer([loop])).toEqual(["s", "u"])
    expect(outer([loop, assign("i")])).toEqual(["i", "s", "u"])
    const initWrites: TsirStmt = { k: "loop", kind: "for", init: [assign("j")], cond: null, update: [], body: [], label: null }
    expect(outer([initWrites])).toEqual(["j"])
  })

  it("a catch binding is scoped to its handler; a try without one declares nothing", () => {
    const caught: TsirStmt = { k: "try", body: [], catchBinding: "l:err" as never, handler: [assign("err"), assign("z")], finalizer: null }
    expect(outer([caught])).toEqual(["z"])
    const unbound: TsirStmt = { k: "try", body: [], catchBinding: null, handler: [assign("null")], finalizer: null }
    expect(outer([unbound])).toEqual(["null"])
  })

  it("break and continue write nothing", () => {
    expect(outer([{ k: "break", label: null } as TsirStmt, { k: "continue", label: null } as TsirStmt])).toEqual([])
  })

  it("an unknown statement kind is refused, not skipped", () => {
    expect(() => outer([{ k: "nope" } as unknown as TsirStmt])).toThrow(/TSIR statement/)
  })
})
