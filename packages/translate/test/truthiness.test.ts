import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { translateOne } from "./support/translate-one.ts"

/** T-P2-41: `&&`/`||`/`!` and the tests of `if`, `? :` and `while` on
 * numbers, strings and optional numbers use JavaScript `ToBoolean` (a number
 * is falsy exactly at `0`, `-0` and `NaN`; the value-erased `frac` is a finite
 * non-integer, so truthy), keep `a || b` / `a && b` value-returning, and
 * evaluate the right operand only on the path that reaches it; a string
 * concatenation converts a number (literal or not), a boolean and `undefined`
 * by `ToString` — a number exactly only where the model can render it (an
 * integer, `NaN`, the infinities), a model failure on `frac`, never a guessed
 * string. Before, each of these emitted Lean that did not elaborate (`(a ||
 * b)` over `JsNum`, `JsString.append s (JsNum.int 1)`). Real Lean against
 * FRESH Node runs. */

const DIR = "packages/translate/test/fixtures/truthiness"
const REL = `${DIR}/input.ts`

/** Slots: `n` number, `o` number | undefined, `s` string, `b` boolean. */
type Slot = "n" | "o" | "s" | "b"

/** The model's image of a JS number (EL-COMP-006: a finite non-integer is the
 * value-erased `frac`, `-0` is `int 0`). */
function num(v: number): string {
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (v === Infinity) return "TsLean.JsNum.posInf"
  if (v === -Infinity) return "TsLean.JsNum.negInf"
  if (!Number.isInteger(v)) return "TsLean.JsNum.frac"
  return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : Object.is(v, -0) ? 0 : v})`
}

function term(v: unknown, slot: Slot): string {
  switch (slot) {
    case "n": return num(v as number)
    case "o": return v === undefined ? "(none : Option TsLean.JsNum)" : `(some ${num(v as number)})`
    case "s": return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "b": return v ? "true" : "false"
  }
}

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  readonly slots: string
  readonly result: Slot
  /** The model fails (`nonIntegral`) where JavaScript prints a fraction. */
  readonly modelFailure?: true
}

const n2 = (fn: string, a: number, b: number): Row => ({ fn, args: [a, b], slots: "nn", result: "n" })
const ROWS: readonly Row[] = [
  n2("orNum", 0, 5), n2("orNum", NaN, 5), n2("orNum", 3, 5), n2("orNum", -0, 5), n2("orNum", 0.5, 5), n2("orNum", Infinity, 5), n2("orNum", 0, 0),
  n2("andNum", 0, 5), n2("andNum", 3, 5), n2("andNum", NaN, 5), n2("andNum", 0.5, 5),
  n2("orCall", 0, 4), n2("orCall", 3, 4), n2("andCall", 0, 4), n2("andCall", 3, 4),
  ...[0, NaN, 2, -0, 0.5, Infinity].map((a): Row => ({ fn: "notNum", args: [a], slots: "n", result: "b" })),
  { fn: "orStr", args: ["", "b"], slots: "ss", result: "s" }, { fn: "orStr", args: ["a", "b"], slots: "ss", result: "s" },
  { fn: "andStr", args: ["", "b"], slots: "ss", result: "s" }, { fn: "andStr", args: ["a", "b"], slots: "ss", result: "s" },
  { fn: "notStr", args: [""], slots: "s", result: "b" }, { fn: "notStr", args: ["0"], slots: "s", result: "b" },
  { fn: "orOpt", args: [undefined, 7], slots: "on", result: "n" }, { fn: "orOpt", args: [0, 7], slots: "on", result: "n" }, { fn: "orOpt", args: [4, 7], slots: "on", result: "n" }, { fn: "orOpt", args: [NaN, 7], slots: "on", result: "n" },
  { fn: "notOpt", args: [undefined], slots: "o", result: "b" }, { fn: "notOpt", args: [0], slots: "o", result: "b" }, { fn: "notOpt", args: [3], slots: "o", result: "b" },
  { fn: "strPlusLit", args: [], slots: "", result: "s" },
  { fn: "litConcat", args: [], slots: "", result: "s" },
  ...[12, -5, 0, NaN, Infinity, -Infinity].map((n): Row => ({ fn: "strPlusNum", args: [n], slots: "n", result: "s" })),
  { fn: "strPlusNum", args: [0.5], slots: "n", result: "s", modelFailure: true },
  { fn: "strPlusNum", args: [2 ** 60], slots: "n", result: "s", modelFailure: true },
  { fn: "boolConcat", args: [true], slots: "b", result: "s" }, { fn: "boolConcat", args: [false], slots: "b", result: "s" },
  { fn: "undefConcat", args: [undefined], slots: "o", result: "s" }, { fn: "undefConcat", args: [7], slots: "o", result: "s" },
  ...[0, NaN, 3, -0].map((n): Row => ({ fn: "ifNum", args: [n], slots: "n", result: "n" })),
  { fn: "condStr", args: [""], slots: "s", result: "n" }, { fn: "condStr", args: ["x"], slots: "s", result: "n" },
  { fn: "whileNum", args: [3], slots: "n", result: "n" }, { fn: "whileNum", args: [0], slots: "n", result: "n" },
]

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const translation = translate([mod])
  const generic = new Set(mod.functions.filter((f) => {
    const o = translation.declarations.get(f.id as string)
    return o?.status === "emitted" && o.errorType === "generic"
  }).map((f) => f.name))
  return { mod, generic }
}

describe("ToBoolean and ToString on non-boolean, non-string values (T-P2-41)", () => {
  it("every operator, test and concatenation agrees with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...xs: unknown[]) => unknown>
    const guards = ROWS.map((row) => {
      const node = exports[row.fn]!(...row.args)
      const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map((a, i) => term(a, row.slots[i] as Slot)).join(" ")})`
      const outcome = row.modelFailure === true ? "| some (.error (.model _)) => true" : `| some (.ok v) => decide (v = ${term(node, row.result)})`
      if (row.modelFailure === true) expect(typeof node, `${row.fn}: Node renders ${String(node)}`).toBe("string")
      return `-- ${row.fn}(${row.args.map((a) => (a === undefined ? "undefined" : Object.is(a, -0) ? "-0" : String(a))).join(", ")}) — Node: ${JSON.stringify(node)}${row.modelFailure === true ? " (the model fails: a fraction or an unsafe integer has no exact digits)" : ""}\n#guard (match ${call}.run with ${outcome} | _ => false)`
    })
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E5/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${translate([mod]).modules.get(mod.path)!.lean}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("`||` over values with no single carrier is refused TSL-E500, never emitted", () => {
    const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
    const v = (ref: string, type: unknown): unknown => ({ k: "var", ref, type, span: SPAN })
    const mixed = { k: "logic", op: "or", l: v("l:a", { k: "num" }), r: v("l:b", { k: "str" }), type: { k: "opaque" }, span: SPAN }
    const { outcome } = translateOne({ expr: mixed as never }, { params: { a: { k: "num" }, b: { k: "str" } } })
    expect(outcome.status === "refused" ? `${outcome.code}: ${outcome.detail}` : "emitted").toMatch(/TSL-E500/)
  })
})
