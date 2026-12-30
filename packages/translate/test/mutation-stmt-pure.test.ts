import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { completesNormally, definitelyAssigned, stripSwitchBreaks, unreachableEnd } from "../src/stmt.ts"

/** In-process coverage of the statement emitter's pure analyses (`src/stmt.ts`) for the Stryker run (T-P2-74):
 * - `completesNormally`: control can reach the end of a list unless it ends in `return`/`throw`/`break`/`continue`,
 *   or in an `if` both of whose branches cannot complete (conservative: every other statement completes);
 * - `unreachableEnd`: a value-returning body whose end is reachable ends in `TsLean.failModel …unsupported`, unless
 *   its result is `void`/`undefined` (nothing) or `T | undefined` (`pure none`, T-P6-31), or there is no result;
 * - `definitelyAssigned` (T-P2-36): a local declared without an initialiser is written on every path before any read;
 * - `stripSwitchBreaks`: a case body without the `break`s that leave the `switch`. */

const NUM: TsirType = { k: "num" }
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const v = (name: string): TsirExpr => ({ k: "var", ref: `l:${name}`, type: NUM, span: SPAN }) as unknown as TsirExpr
const lit = (value: number): TsirExpr => ({ k: "lit", value, type: NUM, span: SPAN }) as TsirExpr
const s = (stmt: Record<string, unknown>): TsirStmt => stmt as unknown as TsirStmt
const ret = (value: TsirExpr | null = null): TsirStmt => s({ k: "return", value })
const thr = (): TsirStmt => s({ k: "throw", value: lit(0) })
const brk = (label: string | null = null): TsirStmt => s({ k: "break", label })
const cont = (label: string | null = null): TsirStmt => s({ k: "continue", label })
const run = (e: TsirExpr): TsirStmt => s({ k: "expr", expr: e })
const set = (name: string, value: TsirExpr = lit(1)): TsirStmt => s({ k: "assign", target: { k: "local", local: `l:${name}` }, value })
const setField = (name: string): TsirStmt => s({ k: "assign", target: { k: "field", base: { k: "local", local: `l:${name}` }, name: "f" }, value: lit(1) })
const when = (cond: TsirExpr, then: readonly TsirStmt[], other: readonly TsirStmt[] = []): TsirStmt => s({ k: "if", cond, then, else: other })
const loop = (body: readonly TsirStmt[]): TsirStmt => s({ k: "loop", kind: "while", init: [], cond: lit(1), update: [], body, label: null })

describe("completesNormally", () => {
  it("an empty list and a list ending in a plain statement complete", () => {
    expect(completesNormally([])).toBe(true)
    expect(completesNormally([ret(), run(lit(1))])).toBe(true)
  })

  it("a list ending in return, throw, break or continue does not", () => {
    for (const last of [ret(), thr(), brk(), cont()]) expect(completesNormally([run(lit(1)), last]), last.k).toBe(false)
  })

  it("an `if` completes when either branch completes", () => {
    expect(completesNormally([when(lit(1), [ret()], [thr()])])).toBe(false)
    expect(completesNormally([when(lit(1), [ret()], [])])).toBe(true)
    expect(completesNormally([when(lit(1), [run(lit(1))], [ret()])])).toBe(true)
    expect(completesNormally([when(lit(1), [ret()], [run(lit(1))])])).toBe(true)
  })

  it("only the last statement decides", () => {
    expect(completesNormally([ret(), when(lit(1), [ret()], [thr()])])).toBe(false)
    expect(completesNormally([when(lit(1), [ret()], [thr()]), run(lit(1))])).toBe(true)
  })

  it("any other statement completes (a loop, a try, a switch), conservatively", () => {
    expect(completesNormally([loop([ret()])])).toBe(true)
    expect(completesNormally([s({ k: "try", body: [ret()], catchBinding: null, handler: [ret()], finalizer: null })])).toBe(true)
  })
})

describe("unreachableEnd", () => {
  const FAIL = ["TsLean.failModel TsLean.ModelError.unsupported"]

  it("a reachable end of a number-returning body fails the model", () => {
    expect(unreachableEnd([run(lit(1))], NUM)).toEqual(FAIL)
    expect(unreachableEnd([], { k: "str" })).toEqual(FAIL)
  })

  it("nothing when the body always leaves, or there is no result", () => {
    expect(unreachableEnd([ret(lit(1))], NUM)).toEqual([])
    expect(unreachableEnd([run(lit(1))], undefined)).toEqual([])
  })

  it("nothing for an undefined result (the block's value is `()`), `pure ()` for a void one, whose type is another (T-P6-262)", () => {
    expect(unreachableEnd([run(lit(1))], { k: "undef" })).toEqual([])
    expect(unreachableEnd([run(lit(1))], { k: "void" })).toEqual(["pure ()"])
  })

  it("`pure none` for a `T | undefined` result: falling off the end returns `undefined` (T-P6-31)", () => {
    expect(unreachableEnd([run(lit(1))], { k: "option", some: NUM, none: "undef" })).toEqual(["pure none"])
    expect(unreachableEnd([ret(lit(1))], { k: "option", some: NUM, none: "undef" })).toEqual([])
    // `T | null` cannot fall off its end in a checked program (TS2366): unreachable, a model failure if reached.
    expect(unreachableEnd([run(lit(1))], { k: "option", some: NUM, none: "null" })).toEqual(FAIL)
  })
})

describe("definitelyAssigned: a write on every path before any read", () => {
  const X = "l:x"

  it("a plain write first is a definite assignment; a block that never names the local leaves it unread", () => {
    expect(definitelyAssigned(X, [set("x"), run(v("x"))])).toBe(true)
    expect(definitelyAssigned(X, [run(lit(1))])).toBe(true)
    expect(definitelyAssigned(X, [])).toBe(true)
  })

  it("a read before any write is not", () => {
    expect(definitelyAssigned(X, [run(v("x")), set("x")])).toBe(false)
  })

  it("a write whose value reads the local is a read", () => {
    expect(definitelyAssigned(X, [set("x", v("x"))])).toBe(false)
  })

  it("a write to a field of the local, or to another local, is not a write of it", () => {
    expect(definitelyAssigned(X, [setField("x"), run(v("x"))])).toBe(false)
    expect(definitelyAssigned(X, [set("y"), run(v("x"))])).toBe(false)
  })

  it("a statement that leaves before naming it never reads it", () => {
    expect(definitelyAssigned(X, [ret(), run(v("x"))])).toBe(true)
    expect(definitelyAssigned(X, [when(lit(1), [ret()], [thr()]), run(v("x"))])).toBe(true)
  })

  it("an `if` whose branches both write it (or leave) writes it", () => {
    expect(definitelyAssigned(X, [when(lit(1), [set("x")], [set("x")]), run(v("x"))])).toBe(true)
    expect(definitelyAssigned(X, [when(lit(1), [set("x")], [ret()]), run(v("x"))])).toBe(true)
    expect(definitelyAssigned(X, [when(lit(1), [ret()], [set("x")]), run(v("x"))])).toBe(true)
    expect(definitelyAssigned(X, [when(v("y"), [ret(v("x"))], [thr()]), run(v("x"))])).toBe(false)
  })

  it("a branch that names it only by leaving makes the `if` leave; a later read is then never reached", () => {
    // Both branches name x (in a `return x`), so the `if` is walked: each branch reads it.
    expect(definitelyAssigned(X, [when(lit(1), [ret(v("x"))], [ret()])])).toBe(false)
    // Both branches leave after writing nothing but naming x in a nested `if` that writes it first.
    const writesThenLeaves = [when(lit(1), [set("x")], [set("x")]), ret()]
    expect(definitelyAssigned(X, [when(lit(1), writesThenLeaves, [set("x")]), run(v("x"))])).toBe(true)
  })

  it("an `if` that reads it in a branch, or in its test, is a read", () => {
    expect(definitelyAssigned(X, [when(lit(1), [run(v("x"))], [set("x")])])).toBe(false)
    expect(definitelyAssigned(X, [when(lit(1), [set("x")], [run(v("x"))])])).toBe(false)
    expect(definitelyAssigned(X, [when(v("x"), [set("x")], [set("x")])])).toBe(false)
  })

  it("a branch that completes without writing it leaves it open: the walk goes on", () => {
    expect(definitelyAssigned(X, [when(lit(1), [set("x")], []), set("x"), run(v("x"))])).toBe(true)
    expect(definitelyAssigned(X, [when(lit(1), [set("x")], []), run(v("x"))])).toBe(false)
    expect(definitelyAssigned(X, [when(lit(1), [], [set("x")]), run(v("x"))])).toBe(false)
  })

  it("an `if` that writes it in both branches but leaves in neither writes it (not leaves)", () => {
    expect(definitelyAssigned(X, [when(lit(1), [when(lit(1), [set("x")], [ret()])], [ret()]), run(v("x"))])).toBe(true)
  })

  it("an `if` both of whose branches leave after naming it leaves: a read after it is unreachable", () => {
    const leaveAfterWrite = [set("x"), ret()]
    expect(definitelyAssigned(X, [when(lit(1), [when(v("y"), leaveAfterWrite, [ret()])], [thr()]), run(v("x"))])).toBe(true)
  })

  it("any other statement that names it is a read (a loop, even one that writes it first)", () => {
    expect(definitelyAssigned(X, [loop([set("x")]), run(v("x"))])).toBe(false)
  })

  const choose = (on: TsirExpr, bodies: readonly (readonly TsirStmt[])[], other: readonly TsirStmt[] | null): TsirStmt => s({ k: "switch", scrutinee: on, cases: bodies.map((body, i) => ({ match: { k: "literal", values: [i] }, body, fallsThrough: false })), default: other })
  const attempt = (body: readonly TsirStmt[], handler: readonly TsirStmt[] | null, finalizer: readonly TsirStmt[] | null = null): TsirStmt => s({ k: "try", body, catchBinding: null, handler, finalizer })

  it("a switch whose every clause writes it first or leaves is a write (T-P6-732)", () => {
    expect(definitelyAssigned(X, [choose(lit(1), [[set("x"), brk()], [ret()]], [set("x")]), run(v("x"))])).toBe(true)
    expect(definitelyAssigned(X, [choose(lit(1), [[when(lit(1), [set("x"), brk()]), set("x")]], [set("x")]), run(v("x"))])).toBe(true)
    // every clause leaves: nothing below runs
    expect(definitelyAssigned(X, [choose(lit(1), [[run(lit(1)), ret()], [set("x"), ret()]], [thr()]), run(v("x"))])).toBe(true)
    // a clause that does not write it, then a write
    expect(definitelyAssigned(X, [choose(lit(1), [[set("x")], [brk()]], [set("x")]), set("x"), run(v("x"))])).toBe(true)
  })

  it("a switch that may pass without a write is none: no default, a clause without it, a break before it (T-P6-732)", () => {
    expect(definitelyAssigned(X, [choose(lit(1), [[set("x")]], null), run(v("x"))])).toBe(false)
    expect(definitelyAssigned(X, [choose(lit(1), [[set("x")], [brk()]], [set("x")]), run(v("x"))])).toBe(false)
    expect(definitelyAssigned(X, [choose(lit(1), [[set("x")]], []), run(v("x"))])).toBe(false)
    expect(definitelyAssigned(X, [choose(lit(1), [[when(lit(1), [brk()]), set("x")]], [set("x")]), run(v("x"))])).toBe(false)
    // its scrutinee or a clause reads it
    expect(definitelyAssigned(X, [choose(v("x"), [[set("x")]], [set("x")])])).toBe(false)
    expect(definitelyAssigned(X, [choose(lit(1), [[run(v("x"))]], [set("x")])])).toBe(false)
    // a break inside a try leaves the switch before the write
    expect(definitelyAssigned(X, [choose(lit(1), [[attempt([brk()], null), set("x")]], [set("x")]), run(v("x"))])).toBe(false)
  })

  it("a try is a write when its body and its handler each write it first or leave (T-P6-732)", () => {
    expect(definitelyAssigned(X, [attempt([set("x")], [set("x")]), run(v("x"))])).toBe(true)
    expect(definitelyAssigned(X, [attempt([set("x")], [ret()]), run(v("x"))])).toBe(true)
    expect(definitelyAssigned(X, [attempt([set("x")], null, [run(lit(1))]), run(v("x"))])).toBe(true)
    // the body may throw before its write, and the handler goes on
    expect(definitelyAssigned(X, [attempt([set("x")], []), run(v("x"))])).toBe(false)
    expect(definitelyAssigned(X, [attempt([], [set("x")]), run(v("x"))])).toBe(false)
    expect(definitelyAssigned(X, [attempt([set("x")], [run(v("x")), ret()])])).toBe(false)
    // the finalizer runs whatever the body has done
    expect(definitelyAssigned(X, [attempt([set("x")], [set("x")], [run(v("x"))])])).toBe(false)
  })

  it("a span that spells the id is not a mention", () => {
    const spanned = s({ k: "expr", expr: { k: "lit", value: 1, type: NUM, span: { ...SPAN, file: "l:x" } } })
    expect(definitelyAssigned(X, [spanned, run(v("x"))])).toBe(false)
    expect(definitelyAssigned(X, [spanned, set("x"), run(v("x"))])).toBe(true)
  })

  it("a null field, a number field or a nested array never names it; a deeply nested one does", () => {
    const deep = s({ k: "expr", expr: { k: "call", callee: "v:m#f", args: [{ k: "lit", value: null, type: NUM, span: SPAN }, v("x")], type: NUM, span: SPAN } })
    expect(definitelyAssigned(X, [deep, set("x")])).toBe(false)
  })
})

describe("stripSwitchBreaks", () => {
  const a = run(lit(1))
  const b = run(lit(2))
  const c = run(lit(3))

  it("an unlabeled break drops the rest of its list; a labelled one stays", () => {
    expect(stripSwitchBreaks([a, brk(), b])).toEqual([a])
    expect(stripSwitchBreaks([a, brk("L"), b])).toEqual([a, brk("L"), b])
  })

  it("the statements after an `if` that may break move into both of its branches", () => {
    const stripped = stripSwitchBreaks([a, when(lit(1), [b, brk()], [c]), a])
    expect(stripped).toEqual([a, when(lit(1), [b], [c, a])])
  })

  it("an `if` that cannot break stays as it is, and the rest follows it", () => {
    expect(stripSwitchBreaks([when(lit(1), [b], [c]), a])).toEqual([when(lit(1), [b], [c]), a])
    expect(stripSwitchBreaks([when(lit(1), [brk("L")], []), a])).toEqual([when(lit(1), [brk("L")], []), a])
  })

  it("a break in a nested `if`, a `try` block or a genBlock counts; one in a loop or a nested switch does not", () => {
    const nested = when(lit(1), [when(lit(2), [], [brk()])], [])
    expect(stripSwitchBreaks([nested, a])).toEqual([when(lit(1), [when(lit(2), [a], [])], [a])])
    const inTry = (part: "body" | "handler" | "finalizer"): TsirStmt =>
      s({ k: "try", body: part === "body" ? [brk()] : [], catchBinding: null, handler: part === "handler" ? [brk()] : part === "finalizer" ? null : [], finalizer: part === "finalizer" ? [brk()] : null })
    for (const part of ["body", "handler", "finalizer"] as const) {
      const stripped = stripSwitchBreaks([when(lit(1), [inTry(part)], []), a])
      expect(stripped, part).toEqual([when(lit(1), [inTry(part), a], [a])])
    }
    const gen = s({ k: "genBlock", lib: "effect:Effect.gen", body: [brk()] })
    expect(stripSwitchBreaks([when(lit(1), [gen], []), a])).toEqual([when(lit(1), [gen, a], [a])])
    const inLoop = loop([brk()])
    expect(stripSwitchBreaks([when(lit(1), [inLoop], []), a])).toEqual([when(lit(1), [inLoop], []), a])
    const inSwitch = s({ k: "switch", scrutinee: lit(1), cases: [], default: [brk()] })
    expect(stripSwitchBreaks([when(lit(1), [inSwitch], []), a])).toEqual([when(lit(1), [inSwitch], []), a])
  })

  it("a `try` without a handler or a finalizer has no break there", () => {
    const bare = s({ k: "try", body: [a], catchBinding: null, handler: null, finalizer: null })
    expect(stripSwitchBreaks([when(lit(1), [bare], []), b])).toEqual([when(lit(1), [bare], []), b])
  })
})
