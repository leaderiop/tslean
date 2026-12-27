import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { functionOf, moduleOf, translateOne } from "./support/translate-one.ts"
import { generateSweep } from "../../front/test/fixtures/switch-clause-exits/sweep-generator.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-CHK-22: a `switch` with only a `default` arm emits well-formed Lean. The arm loop used to write `else` for the default
 * unconditionally, so a default-only switch began with an `else` and no `if`: a Lean parse error, or, worse, an `else`
 * that bound to the `if` the PREVIOUS statement ended with (`if (c) { r = 1 } switch (x) { default: r += 10 }` ran the
 * default only when `c` was false: elaborates, silently wrong; `afterIf`). The default-only switch is now its default
 * block in place, after the scrutinee's bindings.
 *
 * Three layers: (1) the source shapes run in Node (this process imports the fixture) and as `#guard`s on the emitted Lean
 * in the real compiler; (2) a hand-built TSIR (`cases: []`, as only synthetic TSIR or the front end can produce) in the
 * same compiler; (3) the text of the emitted block: no dangling `else`, the scrutinee bound once and first. */

const DIR = "packages/translate/test/fixtures/switch-default-only"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

type Fn = (...args: unknown[]) => unknown
type Arg = number | boolean | string | undefined
interface Row {
  readonly fn: string
  readonly args: readonly Arg[]
}
/** The functions of the fixture whose number parameter is `number | undefined` (a Lean `Option JsNum`). */
const OPTIONAL_PARAM = new Set(["swOptional", "swOptString", "swNullish"])
/** T-CHK-31: the fixture functions with case arms (the rest are the default-only ones of T-CHK-22). */
const CASED = ["swThrowing", "swPure", "swString", "swNumber", "swNegZero", "swOptional", "swOptString", "swNullish", "swBoolean", "swThenCode", "swRepro", "swDerived"]

const XS = [-1, 0, 1, 2, 5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
const NS = [0, 1, 2, 3, 4, 7]
const over = (fn: string, xs: readonly Arg[]): Row[] => xs.map((x) => ({ fn, args: [x] }))
const withFlag = (fn: string): Row[] => XS.flatMap((x) => [true, false].map((flag) => ({ fn, args: [x, flag] })))

const ROWS: Row[] = [
  ...over("closing", XS), // the closing `break` is dropped
  ...withFlag("earlyBreak"), // an early `break` restructures the default
  ...over("earlyBreakElse", XS),
  ...over("returns", XS), // the default returns
  ...over("returnsConditionally", XS),
  ...over("emptyDefault", XS),
  ...over("shadows", XS), // a binding of the default does not outlive the switch
  ...over("inLoop", NS), // `continue` / `break` inside a loop
  ...over("breaksLoop", NS), // `break outer` from the default
  ...over("effectfulScrutinee", [0, 1, 5, Number.NaN]), // a scrutinee that can throw: the success side ...
  ...over("nested", XS),
  ...withFlag("afterIf"), // the default is NOT the `else` of the `if` before it
  // T-CHK-31: case arms over a scrutinee evaluated once. NaN and the infinities match no integer label.
  ...over("swThrowing", [0, 1, 2, 3, 4, Number.NaN, Number.POSITIVE_INFINITY]), // the call succeeds: first label, last label, the default
  ...over("swPure", [0, 1, 2, 3, 4, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]), // 2x: labels 2, then 4 | 6, then the default
  ...over("swString", ["a", "b", "c", "d", "", "a!"]),
  ...over("swNumber", XS),
  ...over("swNegZero", [0, -1, 1, 2, Number.NaN, Number.POSITIVE_INFINITY]), // `0 * -1` is `-0`, and `-0 === 0`
  ...over("swOptional", [undefined, 0, 1, 2, 3, Number.NaN, Number.POSITIVE_INFINITY]),
  ...over("swOptString", [undefined, "", "q", "x"]),
  ...over("swNullish", [undefined, 0, 1, 4, Number.NaN]),
  ...over("swBoolean", XS),
  ...over("swThenCode", [0, 1, 2, 3, Number.NaN]),
  ...over("swDerived", [-1, 0, 1, 2, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]), // the bound scrutinee reads the call bound before it
  ...withFlag("swRepro").filter((row) => (row.args[0] as number) >= 0 || Number.isNaN(row.args[0])),
]
/** The scrutinee throws for a negative: Node throws, Lean fails with an error (not a value). */
const THROWING: Row[] = [
  ...over("effectfulScrutinee", [-1, -5, Number.NEGATIVE_INFINITY]),
  ...[-1, Number.NEGATIVE_INFINITY].flatMap((x) => [true, false].map((flag) => ({ fn: "swRepro", args: [x, flag] }))),
  ...over("swThrowing", [-1, -5, Number.NEGATIVE_INFINITY]), // T-CHK-31: the scrutinee throws before any label is compared
]

const num = (n: number): string =>
  Number.isNaN(n) ? "TsLean.JsNum.nan" : n === Infinity ? "TsLean.JsNum.posInf" : n === -Infinity ? "TsLean.JsNum.negInf" : `(TsLean.JsNum.int ${n < 0 ? `(${n})` : n})`
const arg = (v: Arg, optional = false): string => {
  if (typeof v === "boolean") return String(v)
  if (typeof v === "string") return optional ? `(some (TsLean.JsString.ofUtf16 ${JSON.stringify(v)}))` : `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  if (v === undefined) return "none"
  return optional ? `(some ${num(v)})` : num(v)
}
const shown = (v: unknown): string => (typeof v === "number" && !Number.isFinite(v) ? String(v) : (JSON.stringify(v) ?? "undefined"))

function guardOf(row: Row, call: string, outcome: { readonly returned: number } | { readonly threw: true }): string {
  if ("threw" in outcome) return `-- ${row.fn}(${row.args.map(shown).join(", ")}) — Node: throws\n#guard (match ${call}.run with | some (.error _) => true | _ => false)`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) — Node: ${shown(outcome.returned)}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${num(outcome.returned)}) | _ => false)`
}

function guardsFor(mod: TsirModule, rows: readonly Row[], run: (row: Row) => { readonly returned: number } | { readonly threw: true }): string[] {
  const translation = translate([mod])
  const generic = new Set(mod.functions.filter((f) => {
    const o = translation.declarations.get(f.id as string)
    return o?.status === "emitted" && o.errorType === "generic"
  }).map((f) => f.name))
  return rows.map((row) => guardOf(row, `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map((a) => arg(a, OPTIONAL_PARAM.has(row.fn))).join(" ")})`, run(row)))
}

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

const run = (mod: TsirModule, rel: string, extra: string) => lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(rel)}\n${extra}\n`)

/** An `else` (or `else if`) must continue an `if` chain: the nearest earlier line at its indentation or less is an `if` / `else if`. */
function danglingElses(text: string): string[] {
  const lines = text.split("\n").filter((l) => l.trim() !== "")
  const indent = (l: string): number => l.length - l.trimStart().length
  const found: string[] = []
  lines.forEach((l, i) => {
    if (!/^(else$|else if )/.test(l.trim())) return
    let j = i - 1
    while (j >= 0 && indent(lines[j]!) > indent(l)) j -= 1
    if (j < 0 || indent(lines[j]!) !== indent(l) || !/^(if |else if )/.test(lines[j]!.trim())) found.push(`${l.trim()} (line ${i + 1})`)
  })
  return found
}

describe("the dangling-else detector (the test's own oracle)", () => {
  it("flags an `else` that continues nothing, accepts a chain", () => {
    expect(danglingElses("do\n  let mut r := 0\n  else\n    r := 1")).toHaveLength(1)
    expect(danglingElses("do\n  if c then\n    a\n  else if d then\n    b\n  else\n    e")).toEqual([])
    expect(danglingElses("do\n  if c then\n    a\n  x\n  else\n    e")).toHaveLength(1)
  })
})

describe("a default-only switch from source (T-CHK-22)", () => {
  it("the Node facts the rows rely on are real", async () => {
    const f = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    expect(f.afterIf!(0, true)).toBe(11) // the default runs although `c` is true
    expect(f.afterIf!(0, false)).toBe(10)
    expect(f.earlyBreak!(3, true)).toBe(103)
    expect(f.earlyBreak!(3, false)).toBe(203)
    expect(f.shadows!(1)).toBe(106) // the inner `y` is gone after the switch
    expect(f.inLoop!(4)).toBe(304) // 0+100, 1+100, i=2 continues (no `+= i`, no `+= 100`), 3+100
    expect(f.breaksLoop!(7)).toBe(0 + 1 + 2)
    expect(() => f.effectfulScrutinee!(-1)).toThrow()
    // T-CHK-31: the facts the case-ful rows rely on
    expect(() => f.swThrowing!(-1)).toThrow()
    expect(f.swNegZero!(0)).toBe(1) // `0 * -1` is `-0`, and `-0 === 0` selects the `case 0` arm
    expect(f.swNumber!(Number.NaN)).toBe(4) // NaN matches no label
    expect(f.swPure!(Number.POSITIVE_INFINITY)).toBe(3)
    expect(f.swPure!(3)).toBe(2) // 6 is the second label of its arm
    expect(f.swOptional!(undefined)).toBe(3)
    expect(f.swString!("c")).toBe(2)
    expect(f.swNullish!(undefined)).toBe(2)
  })

  it("the front end lowers it to a `switch` with no case and a default: the shapes are reachable, not only synthetic", async () => {
    const mod = await fixture()
    const shapesOf = (cased: boolean): string[] => {
      const shapes: string[] = []
      const walk = (node: unknown): void => {
        if (Array.isArray(node)) return void node.forEach(walk)
        if (typeof node !== "object" || node === null) return
        const n = node as { k?: unknown; cases?: unknown[]; default?: unknown }
        if (n.k === "switch") shapes.push(`${n.cases!.length === 0 ? 0 : "n"}/${n.default === null ? "null" : "default"}`)
        Object.values(node).forEach(walk)
      }
      mod.functions.filter((f) => CASED.includes(f.name) === cased).forEach((f) => walk(f.body))
      return shapes
    }
    const defaultOnly = shapesOf(false)
    expect(defaultOnly.length).toBeGreaterThanOrEqual(12)
    expect(new Set(defaultOnly)).toEqual(new Set(["0/default"]))
    // T-CHK-31: the case-ful functions really lower to arms (with and without a default)
    expect(new Set(shapesOf(true))).toEqual(new Set(["n/default", "n/null"]))
  })

  it("no emitted function holds a dangling `else`, and the default's text is in place", async () => {
    const mod = await fixture()
    const text = moduleText(mod).join("\n")
    expect(danglingElses(text)).toEqual([])
    // the scrutinee's call is bound exactly once, before the default's statements
    const body = text.slice(text.indexOf("def effectfulScrutinee"), text.indexOf("def emptyDefault"))
    expect(body.match(/← [^\n]*Input\.check x/g)).toHaveLength(1)
    expect(body).toMatch(/Input\.check x\n\s+r := \(TsLean\.JsNum\.int 7\)/)
  })

  it("every row agrees with Node in the real Lean compiler: break (closing, early, in `else`), return, empty default, shadowing, loops, nesting, after an `if`, a throwing scrutinee", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const f = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const nodeRow = (row: Row) => ({ returned: f[row.fn]!(...row.args) as number })
    const guards = [
      ...guardsFor(mod, ROWS, nodeRow),
      ...guardsFor(mod, THROWING, (row) => {
        expect(() => f[row.fn]!(...row.args), row.fn).toThrow()
        return { threw: true }
      }),
    ]
    expect(guards.length).toBe(ROWS.length + THROWING.length)
    const result = await run(mod, REL, guards.join("\n"))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// Hand-built TSIR
// ---------------------------------------------------------------------------

const NUM: TsirType = { k: "num" }
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const expr = (e: Record<string, unknown>): TsirExpr => ({ type: NUM, span: SPAN, ...e }) as unknown as TsirExpr
const stmt = (s: Record<string, unknown>): TsirStmt => s as unknown as TsirStmt
const X = expr({ k: "var", ref: "l:x" })
const lit = (value: number): TsirExpr => expr({ k: "lit", value })
const op = (name: string, ...args: readonly TsirExpr[]): TsirExpr => expr({ k: "num", op: name, args, ...(name === "gt" ? { type: { k: "bool" } } : {}) })
const R = expr({ k: "var", ref: "l:r" })
const declareR = stmt({ k: "let", id: "l:r", name: "r", type: NUM, mutable: true, init: lit(0) })
const setR = (value: TsirExpr): TsirStmt => stmt({ k: "assign", target: { k: "local", local: "l:r" }, value })
const sw = (cases: readonly unknown[], dflt: readonly TsirStmt[] | null, scrutinee: TsirExpr = X): TsirStmt => stmt({ k: "switch", scrutinee, cases, default: dflt })
const BREAK = stmt({ k: "break", label: null })
const ret = (value: TsirExpr): TsirStmt => stmt({ k: "return", value })
const CALL_F = expr({ k: "call", callee: "v:input.ts#f", args: [X] })
const F = functionOf("input.ts", "f", { params: { x: NUM }, result: NUM, body: [ret(X)] })

/** `x > 0 ? return 1 : …; r = x + 1; break` inside a default-only switch, then `return r + 10`. */
const SYNTHETIC_DEFAULT = [stmt({ k: "if", cond: op("gt", X, lit(0)), then: [stmt({ k: "if", cond: op("gt", X, lit(5)), then: [BREAK], else: [] }), setR(lit(100))], else: [] }), setR(op("add", R, X)), BREAK]
const syntheticJs = (x: number): number => {
  let r = 0
  if (x > 0) {
    if (x > 5) return r + 10
    r = 100
  }
  r = r + x
  return r + 10
}
const withReturn = [declareR, sw([], SYNTHETIC_DEFAULT), ret(op("add", R, lit(10)))]
const returnsInDefault = [declareR, sw([], [stmt({ k: "if", cond: op("gt", X, lit(0)), then: [ret(op("mul", X, lit(2)))], else: [] }), setR(lit(3))]), ret(op("add", R, lit(1000)))]

describe("a default-only switch from hand-built TSIR (T-CHK-22)", () => {
  const body = (stmts: readonly TsirStmt[], functions = [F]): readonly string[] => translateOne({ stmts }, { params: { x: NUM }, result: NUM, functions }).bodyLines

  it("emits the default's statements in place: no dangling `else`, no `break`, whatever the break's position", () => {
    for (const stmts of [withReturn, returnsInDefault]) {
      const lines = body(stmts)
      expect(danglingElses(lines.join("\n"))).toEqual([])
      expect(lines.some((l) => l.trim() === "break")).toBe(false)
    }
    // the closing `break` leaves no trace: `r := x + 0`, then the code after the switch
    expect(body([declareR, sw([], [setR(X), BREAK]), ret(R)]).join("\n")).not.toMatch(/else|break/)
  })

  it("a zero-case switch with no default emits only the scrutinee's bindings, once", () => {
    const lines = body([sw([], null, CALL_F), ret(lit(1))])
    expect(danglingElses(lines.join("\n"))).toEqual([])
    expect(lines.filter((l) => /← .*Input\.f x/.test(l))).toHaveLength(1)
    expect(lines.some((l) => l.includes("else") || l.includes("if "))).toBe(false)
  })

  it("an effectful scrutinee is bound exactly once, before the default's statements", () => {
    const lines = body([declareR, sw([], [setR(lit(7)), BREAK], CALL_F), ret(R)])
    const bound = lines.findIndex((l) => /← .*Input\.f x/.test(l))
    expect(lines.filter((l) => /Input\.f x/.test(l))).toHaveLength(1)
    expect(lines[bound + 1]).toBe("r := (TsLean.JsNum.int 7)")
  })

  it("control: with a case arm the chain is unchanged (`if` … `else` default)", () => {
    const lines = body([declareR, sw([{ match: { k: "literal", values: [1] }, body: [setR(lit(1)), BREAK], fallsThrough: false }], [setR(lit(2))]), ret(R)])
    expect(danglingElses(lines.join("\n"))).toEqual([])
    expect(lines.filter((l) => l.trim() === "else")).toHaveLength(1)
    expect(lines.filter((l) => l.startsWith("if "))).toHaveLength(1)
  })

  it("a `break` the default cannot shed (inside a `try`) is refused TSL-E506 and never becomes the enclosing loop's `break` (reviewer: mutant `flow` for `inner` survived)", () => {
    const inTry = stmt({ k: "try", body: [BREAK], catchBinding: null, handler: [], finalizer: null })
    const loop = (inner: TsirStmt): TsirStmt => stmt({
      k: "forOf", binding: "l:i", iterable: expr({ k: "var", ref: "l:xs", type: { k: "array", elem: NUM, readonly: true } }), label: null,
      body: [sw([], [inner, BREAK])],
    })
    for (const stmts of [[loop(inTry)], [loop(stmt({ k: "if", cond: op("gt", X, lit(0)), then: [inTry], else: [] }))]]) {
      const { outcome, bodyLines } = translateOne({ stmts: [...stmts, ret(lit(0))] }, { params: { x: NUM, xs: { k: "array", elem: NUM, readonly: true } }, result: NUM, functions: [F] })
      expect(outcome.status === "refused" ? outcome.code : bodyLines.join("\n")).toBe("TSL-E506")
    }
  })

  it("an `if` without `else` before the switch keeps its meaning (the default is not its `else`)", () => {
    const lines = body([declareR, stmt({ k: "if", cond: op("gt", X, lit(0)), then: [setR(lit(1))], else: [] }), sw([], [setR(op("add", R, lit(10)))]), ret(R)])
    expect(lines.some((l) => l.trim() === "else")).toBe(false)
  })

  it("elaborates in the real Lean compiler and agrees with the JavaScript of the same program (a conditional `return`/`break` default, and a `return` default)", { timeout: 900000 }, async () => {
    const mod = moduleOf("input.ts", {
      functions: [
        functionOf("input.ts", "syn", { params: { x: NUM }, result: NUM, body: withReturn }),
        functionOf("input.ts", "synReturn", { params: { x: NUM }, result: NUM, body: returnsInDefault }),
      ],
    })
    const synReturnJs = (x: number): number => {
      let r = 0
      if (x > 0) return x * 2
      r = 3
      return r + 1000
    }
    const f: Record<string, (x: number) => number> = { syn: syntheticJs, synReturn: synReturnJs }
    const rows: Row[] = [...over("syn", [-1, 0, 1, 5, 6, 9]), ...over("synReturn", [-1, 0, 1, 7])]
    expect(danglingElses(moduleText(mod).join("\n"))).toEqual([])
    const guards = guardsFor(mod, rows, (row) => ({ returned: f[row.fn]!(row.args[0] as number) }))
    const result = await run(mod, "input.ts", guards.join("\n"))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// T-CHK-34: a switch clause whose every path leaves is not a fall-through. The front-end fixtures
// (`packages/front/test/fixtures/switch-clause-exits`) and the sweep generator are pinned in
// packages/front/test/switch-clause-exits.test.ts; this half runs every EXTRACTED function in Node and in the real Lean
// compiler, so a clause the predicate wrongly accepted (a fall-through the model cannot say) shows as a different value.
// ---------------------------------------------------------------------------

const EXITS_DIR = "packages/front/test/fixtures/switch-clause-exits"
const EXITS_REL = `${EXITS_DIR}/input.ts`

type ClauseOutcome = { readonly value: number } | { readonly thrown: string }

/** A hand-written function takes `(x, y)`; a sweep function `(x, p, q, s)`. */
interface ClauseRow {
  readonly fn: string
  readonly args: readonly (number | boolean)[]
}

const clauseTerm = (v: number | boolean): string => (typeof v === "boolean" ? String(v) : `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`)

function clauseNode(exports: Record<string, unknown>, row: ClauseRow): ClauseOutcome {
  try {
    return { value: (exports[row.fn] as (...a: unknown[]) => number)(...row.args) }
  } catch (error) {
    return { thrown: (error as { _tag: string })._tag }
  }
}

function clauseGuard(row: ClauseRow, node: ClauseOutcome, generic: ReadonlySet<string>): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map(clauseTerm).join(" ")})`
  const doc = `-- ${row.fn}(${row.args.join(", ")}) — Node: ${"value" in node ? node.value : `throws ${node.thrown}`}`
  // A `match` rather than `=`: a thrown record type has no `DecidableEq`.
  if ("thrown" in node) return `${doc}\n#guard (match ${call}.run with | some (.error (.thrown r)) => r._tag == TsLean.JsString.ofUtf16 ${JSON.stringify(node.thrown)} | _ => false)`
  return `${doc}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${clauseTerm(node.value)}) | _ => false)`
}

const genericOf = (mod: TsirModule): ReadonlySet<string> => {
  const translation = translate([mod])
  return new Set(mod.functions.filter((f) => {
    const o = translation.declarations.get(f.id as string)
    return o?.status === "emitted" && o.errorType === "generic"
  }).map((f) => f.name))
}

describe("a switch clause whose every path leaves, against fresh Node runs in the real Lean compiler (T-CHK-34)", () => {
  async function exitsFixture(): Promise<{ readonly mod: TsirModule; readonly names: readonly string[] }> {
    const { program, outcomes } = await recorded(`${EXITS_DIR}/tsconfig.json`)
    const mine = outcomes.filter((o) => o.decl.startsWith(`v:${EXITS_REL}#`))
    // the refusals are not in the module: only the extracted functions reach Lean
    expect(mine.filter((o) => o.decl.includes("#refused")).every((o) => o.status === "refused")).toBe(true)
    expect(mine.filter((o) => !o.decl.includes("#refused") && o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
    const mod = program.modules.find((m) => m.path === EXITS_REL) as TsirModule
    expect(mod.functions.some((f) => f.name.startsWith("refused"))).toBe(false)
    return { mod, names: mod.functions.map((f) => f.name).filter((n) => n !== "guard" && n !== "items") }
  }

  const EXITS_ROWS = (names: readonly string[]): ClauseRow[] =>
    names.flatMap((fn) => [1, 2, 3].flatMap((x) => [0, 1, 2].map((y) => ({ fn, args: [x, y] }))))

  it("the Node facts the refusals protect: a clause that can reach its end runs the next clause in JavaScript", async () => {
    const f = (await import(pathToFileURL(join(REPO, EXITS_REL)).href)) as Record<string, (...a: unknown[]) => number>
    for (const [name, y] of [["refusedTryCatchFalls", 0], ["refusedTryBodyFalls", 1], ["refusedNestedNoDefault", 2], ["refusedNestedBreakClause", 1], ["refusedNestedLastFalls", 2], ["refusedWhileTrueBreak", 1], ["refusedWhileCond", 1]] as const) {
      expect(f[name]!(1, y), `${name}(1, ${y}) falls into case 2`).toBeGreaterThanOrEqual(777)
    }
    // the conservative refusal is not a fall-through in JavaScript (the predicate does not decide a `do … while (false)`)
    for (const y of [0, 1, 2]) expect(f.refusedDoWhileFalse!(1, y)).toBe(y)
  })

  it("every extracted shape agrees with Node: a try that returns on every path, a finally that returns, a nested switch, a loop only a jump leaves", { timeout: 900000 }, async () => {
    const { mod, names } = await exitsFixture()
    expect(names.length).toBe(29)
    // The translator refuses three of the extracted shapes by name (a `break` out of a `try` inside a switch case, TSL-E506;
    // a `return` inside a `finally`, TSL-E504, twice): they are not in the Lean module, and say so rather than translate wrongly.
    const emittedText = moduleText(mod).join("\n")
    const translatorRefused = [...emittedText.matchAll(/^-- (TSL-E\d+): function (\w+):/gm)].map((m) => `${m[2]}:${m[1]}`).sort()
    expect(translatorRefused).toEqual(["tryBreakBoth:TSL-E506", "tryFinallyReturns:TSL-E504", "whileTrueFinallyOverridesBreak:TSL-E504"])
    const emitted = names.filter((n) => !translatorRefused.some((r) => r.startsWith(`${n}:`)))
    const exports = (await import(pathToFileURL(join(REPO, EXITS_REL)).href)) as Record<string, unknown>
    const generic = genericOf(mod)
    const outcomes = new Set<string>()
    const guards = EXITS_ROWS(emitted).map((row) => {
      const node = clauseNode(exports, row)
      outcomes.add("value" in node ? "value" : "thrown")
      return clauseGuard(row, node, generic)
    })
    expect(guards.length).toBe(26 * 9)
    expect(outcomes).toEqual(new Set(["value", "thrown"])) // a throwing clause is a row, not only a value
    expect(emittedText).not.toMatch(/-- loop:/)
    const result = await lean(`${HEADER([mod])}\n${emittedText}\nopen ${namespacePrefix(EXITS_REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: the answers a clause that fell through would give are rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await exitsFixture()
    const emitted = moduleText(mod).join("\n")
    const guard = (fn: string, x: number, y: number, answer: number): string =>
      `#guard (match (${fn} (ε := Empty) (TsLean.JsNum.int ${x}) (TsLean.JsNum.int ${y})).run with | some (.ok v) => decide (v = TsLean.JsNum.int ${answer}) | _ => false)`
    // nestedAllReturn(1, 1) = 11 (the nested `case 1`) and whileTrueReturn(1, 0) = 4; 7020 and 7004 are `case 2`'s marker after a fall
    const rights = [guard("nestedAllReturn", 1, 1, 11), guard("whileTrueReturn", 1, 0, 4)]
    const wrongs = [guard("nestedAllReturn", 1, 1, 7020), guard("nestedAllReturn", 1, 1, 12), guard("whileTrueReturn", 1, 0, 7004)]
    for (const wrong of wrongs) {
      const bad = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(EXITS_REL)}\n${wrong}\n`)
      expectRejected(bad, FALSE_GUARD, { about: wrong })
    }
    const good = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(EXITS_REL)}\n${rights.join("\n")}\n`)
    expect(good.output).not.toContain("error")
    expect(good.status).toBe(0)
  })

  // --- the generated sweep (packages/front/test/fixtures/switch-clause-exits/sweep-generator.ts) -------------------------------

  const sweepDirs: string[] = []
  afterAll(() => {
    for (const dir of sweepDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
  })

  async function sweepFixture() {
    const { functions, source } = generateSweep()
    const dir = mkdtempSync(join(tmpdir(), "tslean-switch-clause-exits-lean-"))
    sweepDirs.push(dir)
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({
      compilerOptions: { strict: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", skipLibCheck: true, types: [], allowImportingTsExtensions: true },
      files: ["sweep.ts"],
    }))
    writeFileSync(join(dir, "sweep.ts"), source)
    const { program, outcomes } = await recorded(join(dir, "tsconfig.json"), { root: dir })
    const mod = program.modules.find((m) => m.path === "sweep.ts") as TsirModule
    const translation = translate([mod])
    const emitted = new Set(mod.functions.filter((f) => translation.declarations.get(f.id as string)?.status === "emitted").map((f) => f.name))
    const exports = (await import(pathToFileURL(join(dir, "sweep.ts")).href)) as Record<string, (...a: unknown[]) => number>
    return { functions, mod, outcomes, emitted, exports, generic: genericOf(mod) }
  }

  const HELPERS = new Set(["boom", "sel"])
  const slice = (mod: TsirModule, names: ReadonlySet<string>): TsirModule => ({ ...mod, functions: mod.functions.filter((f) => names.has(f.name) || HELPERS.has(f.name)) })
  const SWEEP_OPEN = `open ${namespacePrefix("sweep.ts")}`

  it("every extracted clause the translator emits agrees with Node in the real Lean compiler: all eight flag combinations of the clause's entry, and the two other entries of the switch", { timeout: 1800000 }, async () => {
    const { functions, mod, outcomes, emitted, exports, generic } = await sweepFixture()
    const accepted = functions.filter((f) => outcomes.find((o) => o.decl === `v:sweep.ts#${f.name}`)?.status === "extracted")
    expect(accepted.length).toBeGreaterThanOrEqual(800)
    // The translator refuses some extracted shapes by name and loudly (a `break` out of a `try` in a case, TSL-E506; a jump
    // or `return` out of a `finally`, TSL-E504): they are not in the Lean module. A `try` that assigns an outer variable
    // is carried (T-P2-33), also from inside a `Loop.run` loop (T-P2-61, which removed the last TSL-E505 of this sweep),
    // and is probed below like every other translated clause.
    const text = moduleText(mod).join("\n")
    const refusedCodes = new Set([...text.matchAll(/^-- (TSL-E\d+): function \w+:/gm)].map((m) => m[1]))
    expect(refusedCodes).toEqual(new Set(["TSL-E504", "TSL-E506"]))
    const translated = accepted.filter((f) => emitted.has(f.name))
    expect(translated.length).toBeGreaterThanOrEqual(300)
    // no exclusion: a `try` that leaves only by `break`/`continue` of a loop is probed like every other translated clause (T-CHK-36)
    const probed = translated
    expect(probed.length).toBeGreaterThanOrEqual(300)
    const flags = [false, true]
    const rowsOf = (f: (typeof functions)[number]): (number | boolean)[][] => [
      ...flags.flatMap((p) => flags.flatMap((q) => flags.map((s) => [f.entry, p, q, s]))),
      [2, false, false, false], // `case 2` itself: its marker is reached directly
      [0, false, false, false], // the other clause of the switch
    ]
    const nodes = new Set<string>()
    const guardOf = (f: (typeof functions)[number], args: (number | boolean)[]): string => {
      const row: ClauseRow = { fn: f.name, args }
      const node = clauseNode(exports, row)
      nodes.add("thrown" in node ? "thrown" : node.value >= 7000 ? "marker" : "value")
      return clauseGuard(row, node, generic)
    }
    const CHUNK = 40
    for (let i = 0; i < probed.length; i += CHUNK) {
      const chunk = probed.slice(i, i + CHUNK)
      const sub = slice(mod, new Set(chunk.map((f) => f.name)))
      const guards = chunk.flatMap((f) => rowsOf(f).map((args) => guardOf(f, args)))
      const result = await lean(`${HEADER([sub])}\n${moduleText(sub).join("\n")}\n${SWEEP_OPEN}\n${guards.join("\n")}\n`)
      expect(result.output, `functions ${chunk[0]!.name}..${chunk[chunk.length - 1]!.name}`).not.toContain("error")
      expect(result.status).toBe(0)
    }
    // the rows are not all one outcome: returns, throws, and a row that enters `case 2` directly (its marker)
    expect(nodes).toEqual(new Set(["value", "thrown", "marker"]))
  })

  // --- T-CHK-36: the hand-written shapes of the finding, a `try` whose every path leaves only by a loop jump -------------------

  const LOOP_JUMP_SOURCE = `export interface Zero {
  readonly _tag: "Zero"
}
export const guard = (i: number): number => {
  if (i === 0) {
    throw { _tag: "Zero" } as Zero
  }
  return i
}
export const whileBreakFinally = (x: number, y: number): number => {
  while (true) {
    try {
      guard(y)
      break
    } finally {
      guard(x)
    }
  }
  return 5
}
export const whileBreakFinallyThrows = (x: number, y: number): number => {
  while (true) {
    try {
      guard(y)
      break
    } finally {
      throw { _tag: "Zero" } as Zero
    }
  }
  return x + 5
}
export const forBreakFinally = (x: number, y: number): number => {
  let s = 0
  for (let i = 0; i < 3; i += 1) {
    s += 1
    try {
      guard(y)
      break
    } finally {
      guard(x)
    }
  }
  return s * 10 + x
}
export const forContinueCatchBreak = (x: number, y: number): number => {
  let s = 0
  for (let i = 0; i < 4; i += 1) {
    s += i + 1
    try {
      guard(y - i)
      continue
    } catch {
      break
    }
  }
  return s * 10 + x
}
export const continueBothArms = (x: number, y: number): number => {
  let s = 0
  for (let i = 0; i < 3; i += 1) {
    s += 1
    try {
      guard(y)
      continue
    } catch {
      continue
    }
  }
  return s * 10 + x
}
export const labelledJumps = (x: number, y: number): number => {
  let s = 0
  outer: for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      s += 1
      try {
        guard(y - j)
        continue outer
      } catch {
        break outer
      }
    }
  }
  return s * 10 + x
}
export const labelledContinueCatch = (x: number, y: number): number => {
  let s = 0
  outer: for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      s += 1
      try {
        guard(y - j)
        break
      } catch {
        continue outer
      }
    }
  }
  return s * 10 + x
}
export const nestedTries = (x: number, y: number): number => {
  while (true) {
    try {
      try {
        guard(y)
        break
      } finally {
        guard(x)
      }
    } catch {
      break
    }
  }
  return 3 + x
}
export const nestedInnerCatchOuterFinally = (x: number, y: number): number => {
  let s = 0
  for (let i = 0; i < 3; i += 1) {
    s += 1
    try {
      try {
        guard(y - i)
        continue
      } catch {
        break
      }
    } finally {
      guard(x)
    }
  }
  return s * 10 + x
}
export const switchInLoop = (x: number, y: number): number => {
  let s = 0
  for (let i = 0; i < 3; i += 1) {
    s += 1
    switch (x) {
      case 1:
        try {
          guard(y - i)
          continue
        } catch {
          continue
        }
      default:
        s += 100
    }
    s += 1000
  }
  return s
}
export const switchInLoopLabelled = (x: number, y: number): number => {
  let s = 0
  outer: for (let i = 0; i < 3; i += 1) {
    s += 1
    switch (x) {
      case 1:
        try {
          guard(y - i)
          continue outer
        } catch {
          break outer
        }
      default:
        s += 100
    }
    s += 1000
  }
  return s
}
export const tryInDoWhile = (x: number, y: number): number => {
  let s = 0
  do {
    s += 1
    try {
      guard(y)
      break
    } catch {
      guard(x)
      continue
    }
  } while (s < 3)
  return s * 10 + x
}
export const tryInForOf = (x: number, y: number): number => {
  let s = 0
  for (const k of [1, 2, 3]) {
    s += k
    try {
      guard(y - k + 1)
      continue
    } catch {
      break
    }
  }
  return s * 10 + x
}
`

  it("a `try` that leaves only by `break`/`continue` of a loop elaborates and agrees with Node: finally, catch, labelled, nested, in a switch inside a loop", { timeout: 900000 }, async () => {
    const dir = mkdtempSync(join(tmpdir(), "tslean-try-loop-jump-"))
    sweepDirs.push(dir)
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({
      compilerOptions: { strict: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", skipLibCheck: true, types: [], allowImportingTsExtensions: true },
      files: ["jump.ts"],
    }))
    writeFileSync(join(dir, "jump.ts"), LOOP_JUMP_SOURCE)
    const { program } = await recorded(join(dir, "tsconfig.json"), { root: dir })
    const mod = program.modules.find((m) => m.path === "jump.ts") as TsirModule
    const names = mod.functions.map((f) => f.name).filter((n) => n !== "guard")
    expect(names.length).toBe(13)
    const text = moduleText(mod).join("\n")
    expect(text).not.toMatch(/^-- TSL-E\d+: function/m) // none refused: every shape reaches Lean
    // the `try` term states its result type (the finding): nothing leaves `Loop.Ctl ?ρ` to inference
    expect(text).toMatch(/let try_\d+ : TsLean\.Loop\.Ctl /)
    const exports = (await import(pathToFileURL(join(dir, "jump.ts")).href)) as Record<string, unknown>
    const generic = genericOf(mod)
    const kinds = new Set<string>()
    const guards = names.flatMap((fn) => [0, 1, 2, 3].flatMap((x) => [0, 1, 2, 3].map((y) => {
      const row: ClauseRow = { fn, args: [x, y] }
      const node = clauseNode(exports, row)
      kinds.add("value" in node ? "value" : "thrown")
      return clauseGuard(row, node, generic)
    })))
    expect(kinds).toEqual(new Set(["value", "thrown"]))
    const result = await lean(`${HEADER([mod])}\n${text}\nopen ${namespacePrefix("jump.ts")}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  // The ascribed type is the enclosing function's (or closure's) result type, whatever it is: an option, a tuple, a record,
  // `void`, a string union, a closure whose result differs from its enclosing function's. A wrong ascription would not elaborate.
  const RESULT_TYPES_SOURCE = `export interface Zero {
  readonly _tag: "Zero"
}
export interface Rec {
  readonly a: number
  readonly b: number
}
export const guard = (i: number): number => {
  if (i === 0) {
    throw { _tag: "Zero" } as Zero
  }
  return i
}
export const optRet = (x: number, y: number): number | undefined => {
  for (let i = 0; i < 3; i += 1) {
    try {
      guard(y - i)
      break
    } catch {
      continue
    }
  }
  if (x === 1) return undefined
  return x + y
}
export const optRetIn = (x: number, y: number): number | undefined => {
  while (true) {
    try {
      guard(y)
      return x
    } catch {
      break
    } finally {
      guard(x)
    }
  }
  return undefined
}
export const pairRet = (x: number, y: number): [number, number] => {
  let s = 0
  do {
    s += 1
    try {
      guard(y)
      break
    } finally {
      guard(x)
    }
  } while (s < 3)
  return [s, x]
}
export const recRet = (x: number, y: number): Rec => {
  let s = 0
  for (const k of [1, 2, 3]) {
    s += k
    try {
      guard(y - k + 1)
      continue
    } catch {
      break
    }
  }
  return { a: s, b: x }
}
export const voidRet = (x: number, y: number): void => {
  while (true) {
    try {
      guard(y)
      break
    } finally {
      guard(x)
    }
  }
}
export const strRet = (x: number, y: number): "a" | "b" => {
  while (true) {
    try {
      guard(y)
      break
    } catch {
      guard(x)
      break
    }
  }
  return x > 1 ? "a" : "b"
}
export const closureInside = (x: number, y: number): number => {
  const f = (a: number): number | undefined => {
    while (true) {
      try {
        guard(a)
        break
      } finally {
        guard(x)
      }
    }
    return a
  }
  const r = f(y)
  return r === undefined ? 0 : r + 1
}
export const nestedClosures = (x: number, y: number): number => {
  const outer = (a: number): [number, number] => {
    const inner = (b: number): number | undefined => {
      for (;;) {
        try {
          guard(b)
          break
        } catch {
          break
        }
      }
      return b > 1 ? b : undefined
    }
    for (;;) {
      try {
        guard(a)
        break
      } finally {
        guard(x)
      }
    }
    const r = inner(a)
    return [a, r === undefined ? 0 : r]
  }
  while (true) {
    try {
      guard(y)
      break
    } finally {
      guard(x)
    }
  }
  const p = outer(y)
  return p[0] * 10 + p[1]
}
`

  type Shape = "opt" | "pair" | "rec" | "void" | "str" | "num"
  const SHAPES: Readonly<Record<string, Shape>> = { optRet: "opt", optRetIn: "opt", pairRet: "pair", recRet: "rec", voidRet: "void", strRet: "str", closureInside: "num", nestedClosures: "num" }
  const answer = (shape: Shape, v: unknown): string => {
    switch (shape) {
      case "num": return `decide (v = ${clauseTerm(v as number)})`
      case "opt": return v === undefined ? "decide (v = none)" : `decide (v = some ${clauseTerm(v as number)})`
      case "pair": return `decide (v.1 = ${clauseTerm((v as number[])[0]!)} \u2227 v.2 = ${clauseTerm((v as number[])[1]!)})`
      case "rec": return `decide (v.a = ${clauseTerm((v as Record<string, number>).a!)} \u2227 v.b = ${clauseTerm((v as Record<string, number>).b!)})`
      case "void": return "true"
      case "str": return `decide (v = TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    }
  }

  it("the ascription is the result type of the enclosing function or closure: option, tuple, record, void, a string union, closures of another type", { timeout: 900000 }, async () => {
    const dir = mkdtempSync(join(tmpdir(), "tslean-try-result-types-"))
    sweepDirs.push(dir)
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({
      compilerOptions: { strict: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", skipLibCheck: true, types: [], allowImportingTsExtensions: true },
      files: ["result.ts"],
    }))
    writeFileSync(join(dir, "result.ts"), RESULT_TYPES_SOURCE)
    const { program } = await recorded(join(dir, "tsconfig.json"), { root: dir })
    const mod = program.modules.find((m) => m.path === "result.ts") as TsirModule
    expect(mod.functions.map((f) => f.name).filter((n) => n !== "guard").sort()).toEqual(Object.keys(SHAPES).sort())
    const text = moduleText(mod).join("\n")
    expect(text).not.toMatch(/^-- TSL-E\d+: function/m)
    // every `let try_N` states the result type of ITS function: six distinct spellings
    const ascribed = [...new Set([...text.matchAll(/let try_\d+ : TsLean\.Loop\.Ctl (.*?) \u2190/g)].map((m) => m[1]!))].sort()
    expect(ascribed).toHaveLength(6)
    for (const expected of ["(Option TsLean.JsNum)", "(TsLean.JsNum \u00d7 TsLean.JsNum)", "TsLean.JsNum", "Unit", "Record_Rec", "Enum_EnumAB"]) {
      expect(ascribed.filter((a) => a === expected || (expected.includes("_") && a.endsWith(expected))), expected).toHaveLength(1)
    }
    const exports = (await import(pathToFileURL(join(dir, "result.ts")).href)) as Record<string, (...a: unknown[]) => unknown>
    const generic = genericOf(mod)
    const thrown = new Set<boolean>()
    const guards = Object.entries(SHAPES).flatMap(([fn, shape]) => [0, 1, 2, 3].flatMap((x) => [0, 1, 2, 3].map((y) => {
      const call = `(${fn}${generic.has(fn) ? " (\u03b5 := Empty)" : ""} ${clauseTerm(x)} ${clauseTerm(y)})`
      let value: unknown
      try {
        value = exports[fn]!(x, y)
        thrown.add(false)
      } catch {
        thrown.add(true)
        return `-- ${fn}(${x}, ${y}) \u2014 Node: throws\n#guard (match ${call}.run with | some (.error _) => true | _ => false)`
      }
      return `-- ${fn}(${x}, ${y}) \u2014 Node: ${JSON.stringify(value) ?? "undefined"}\n#guard (match ${call}.run with | some (.ok v) => ${answer(shape, value)} | _ => false)`
    })))
    expect(thrown).toEqual(new Set([true, false]))
    const result = await lean(`${HEADER([mod])}\n${text}\nopen ${namespacePrefix("result.ts")}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})
