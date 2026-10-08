import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { extractProgram } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { functionOf, moduleOf, translateOne } from "./support/translate-one.ts"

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
  const { program, outcomes } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: REPO })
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
