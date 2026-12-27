import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P0-78: `s.includes(t)` and `s.includes(t, position)` are the call form `String.includes` (ECMA-262 §22.1.3.8), emitted
 * as `TsLean.JsString.includes` where the call was the opaque external `String.prototype.includes`. Each row runs the
 * fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the
 * real compiler. The strings hold astral characters, each surrogate half alone, a lone surrogate and the empty string:
 * the search is over UTF-16 code units, so `"😀".includes("\uDE00")` is `true`. The one documented difference is a
 * FRACTIONAL position: JavaScript truncates it, the model erased its value and fails `nonIntegral` (EL-COMP-012 §3);
 * those rows are labelled and assert the failure. */

const DIR = "packages/translate/test/fixtures/string-includes"
const REL = `${DIR}/input.ts`

const STRINGS = ["", "a", "ab", "ba", "\u{1F600}", "\uD83D", "\uDE00", "a\u{1F600}b", "a\uD800b", "\uD800", "\u{1F600}\u{1F600}"]
const POSITIONS = [0, 1, 2, 3, -1, -5, 100, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
const FRACTIONAL = [0.5, 1.5, -0.5]

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  readonly fractional?: true
}

const ROWS: readonly Row[] = [
  ...STRINGS.flatMap((s) => STRINGS.map((t) => ({ fn: "has", args: [s, t] }))),
  ...["", "a\u{1F600}b", "\u{1F600}\u{1F600}"].flatMap((s) => ["", "b", "\uDE00", "\u{1F600}"].flatMap((t) => POSITIONS.map((p) => ({ fn: "hasFrom", args: [s, t, p] })))),
  ...["a\u{1F600}b"].flatMap((s) => ["", "b"].flatMap((t) => FRACTIONAL.map((p) => ({ fn: "hasFrom", args: [s, t, p], fractional: true as const })))),
  ...STRINGS.map((t) => ({ fn: "inLiteral", args: [t] })),
  ...STRINGS.map((s) => ({ fn: "lowHalf", args: [s] })),
]

const units = (s: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: s.length }, (_, k) => s.charCodeAt(k)).join(", ")}])`

function term(v: unknown, type: TsirType): string {
  if (type.k === "str") return units(v as string)
  if (type.k === "num") {
    const n = v as number
    if (Number.isNaN(n)) return "TsLean.JsNum.nan"
    if (n === Number.POSITIVE_INFINITY) return "TsLean.JsNum.posInf"
    if (n === Number.NEGATIVE_INFINITY) return "TsLean.JsNum.negInf"
    if (!Number.isInteger(n)) return "TsLean.JsNum.frac"
    return `(TsLean.JsNum.int ${n < 0 ? `(${n})` : n})`
  }
  throw new Error(`no Lean term at ${type.k}`)
}

const shown = (v: unknown): string => (typeof v === "number" && !Number.isFinite(v) ? String(v) : JSON.stringify(v))

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** Every `libCall` / `extCall` node of a function, in order. */
function callsOf(mod: TsirModule, name: string): TsirExpr[] {
  const found: TsirExpr[] = []
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return void node.forEach(walk)
    if (typeof node !== "object" || node === null) return
    const k = (node as { k?: unknown }).k
    if (k === "libCall" || k === "extCall") found.push(node as TsirExpr)
    Object.values(node).forEach(walk)
  }
  walk(mod.functions.find((f) => f.name === name)!.body)
  return found
}

type Fn = (...args: unknown[]) => unknown

function guardFor(row: Row, node: unknown, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i], p.type)).join(" ")})`
  const head = `-- ${row.fn}(${row.args.map(shown).join(", ")}) — Node: ${shown(node)}${row.fractional === true ? " (fractional position: Lean fails nonIntegral)" : ""}`
  if (row.fractional === true) return `${head}\n#guard (match ${call}.run with | some (.error (.model .nonIntegral)) => true | _ => false)`
  return `${head}\n#guard (match ${call}.run with | some (.ok v) => v == ${String(node as boolean)} | _ => false)`
}

describe("`s.includes(t, position?)` is the `String.includes` row, in the real Lean compiler against fresh Node runs (T-P0-78)", () => {
  it("the front end records the form for a string, a string-literal receiver and a literal needle; nothing stays an external", async () => {
    const mod = await fixture()
    for (const fn of ["has", "hasFrom", "inLiteral", "lowHalf"]) {
      expect(callsOf(mod, fn).map((c) => (c.k === "libCall" ? [c.model, c.form] : [c.k])), fn).toEqual([["lib:es/String#prototype.includes", "String.includes"]])
    }
    const emitted = moduleText(mod).join("\n")
    expect(emitted).toMatch(/let includes_\d+ ← TsLean\.JsString\.includes s t none\n/)
    expect(emitted).toMatch(/let includes_\d+ ← TsLean\.JsString\.includes s t \(some p\)\n/)
    expect(emitted).not.toContain("ext_es_String_prototype_includes")
    // `includes` never throws for an admitted operand: the error type stays generic
    expect(emitted).toMatch(/def has \{ε : Type\} /)
  })

  it("every row agrees with Node (the fractional rows fail nonIntegral, labelled)", { timeout: 900000 }, async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    // The headline rows are real in Node: code units, the empty needle, the clamped position.
    expect(exports.has!("\u{1F600}", "\uDE00")).toBe(true)
    expect(exports.has!("", "")).toBe(true)
    expect(exports.hasFrom!("ab", "", 100)).toBe(true)
    expect(exports.hasFrom!("ab", "a", 1)).toBe(false)
    // The labelled difference is real: Node truncates a fractional position and answers.
    expect(exports.hasFrom!("a\u{1F600}b", "b", 1.5)).toBe(true)
    const mod = await fixture()
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), mod))
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
    const result = await lean(text, { name: "StringIncludesProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBe(ROWS.length)
  })

  it("control: a guard claiming the code-unit search misses a surrogate half is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const wrong = `#guard (match (has (ε := Empty) ${units("\u{1F600}")} ${units("\uDE00")}).run with | some (.ok v) => v == false | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${wrong}\n`, { name: "StringIncludesControl" })
    expectRejected(result, FALSE_GUARD)
  })
})
