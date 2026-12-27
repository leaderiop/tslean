import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-32: `Date.UTC(…)` is the call form `Date.UTC` (ECMA-262 §21.4.3.4), emitted as `TsLean.JsDate.utc` over the
 * time-value model of `lean/TsLean/Lib/Date.lean`, where it was the opaque external `DateConstructor.UTC`. Each row runs
 * the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the
 * real compiler: UTC dates around month ends, leap and century years, the epoch, the year 0 and negative years (years 0
 * to 99 name 1900 to 1999), both ends of the time range, and NaN dates. The documented differences are labelled rows
 * that assert the model's failure: a non-integral argument (JavaScript truncates it, the model erased it:
 * `nonIntegral`), an intermediate past 2^53 - 1 (`unsafeNumber`) and a year or month outside the engine's `MakeDay` range
 * (`unsupported`); Node answers NaN on every row of the last two kinds, which the test checks. */

const DIR = "packages/translate/test/fixtures/date-intl-model"
const REL = `${DIR}/input.ts`

type Failure = "nonIntegral" | "unsafeNumber" | "unsupported"

interface Row {
  readonly fn: string
  readonly args: readonly number[]
  readonly fails?: Failure
}

const YEARS = [1970, 1969, 2000, 1900, 2100, 2024, 2023, 1600, 0, 99, 100, -1, -4, -100, -400, -271821, 275760, Number.NaN, Number.POSITIVE_INFINITY]
const MONTHS = [0, 1, 2, 11, 12, -1]
const DATES = [1, 0, 28, 29, 31, -1]

const ROWS: readonly Row[] = [
  ...YEARS.map((y) => ({ fn: "utc1", args: [y] })),
  ...YEARS.map((y) => ({ fn: "yearDays", args: [y] })),
  ...[2024, 2023, 2000, 1900, -4, 0].flatMap((y) => MONTHS.flatMap((m) => DATES.map((d) => ({ fn: "utc3", args: [y, m, d] })))),
  ...[2024, 2023, 2000, 1900, 2100, -1].flatMap((y) => [[0, 1], [1, 28], [1, 29], [2, 1], [11, 31], [12, 1]].map(([m, d]) => ({ fn: "dayOfYear", args: [y, m!, d!] }))),
  { fn: "utc7", args: [2024, 1, 29, 13, 14, 15, 16] },
  { fn: "utc7", args: [1970, 0, 1, 0, 0, 0, -1] },
  { fn: "utc7", args: [1970, 0, 1, 24, 60, 60, 1000] },
  { fn: "utc7", args: [275760, 8, 13, 0, 0, 0, 0] },
  { fn: "utc7", args: [275760, 8, 13, 0, 0, 0, 1] },
  { fn: "utc7", args: [-271821, 3, 20, 0, 0, 0, 0] },
  { fn: "utc7", args: [-271821, 3, 20, 0, 0, 0, -1] },
  { fn: "utc7", args: [2024, 0, 1, 0, 0, 0, Number.NaN] },
  { fn: "utc7", args: [2024, 0, 1, Number.NEGATIVE_INFINITY, 0, 0, 0.5] },
  { fn: "epoch", args: [] },
  { fn: "lastOf1999", args: [] },
  { fn: "utc1", args: [2024.5], fails: "nonIntegral" },
  { fn: "utc3", args: [2024, 0, 1.5], fails: "nonIntegral" },
  { fn: "utc7", args: [2024, 0, 1, 0, 0, 0, 0.5], fails: "nonIntegral" },
  { fn: "utc7", args: [1970, 0, 1, 0, 0, 0, 2 ** 53], fails: "unsafeNumber" },
  { fn: "utc3", args: [1970, 0, 1e15], fails: "unsafeNumber" },
  { fn: "utc1", args: [1000001], fails: "unsupported" },
  { fn: "utc3", args: [2000, 10000001, 1], fails: "unsupported" },
]

function term(v: number, type: TsirType): string {
  if (type.k !== "num") throw new Error(`no Lean term at ${type.k}`)
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (v === Number.POSITIVE_INFINITY) return "TsLean.JsNum.posInf"
  if (v === Number.NEGATIVE_INFINITY) return "TsLean.JsNum.negInf"
  if (!Number.isInteger(v)) return "TsLean.JsNum.frac"
  return `(TsLean.JsNum.int ${v < 0 ? `(${BigInt(v)})` : BigInt(v)})`
}

const result = (v: number): string => term(v, { k: "num" })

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

type Fn = (...args: number[]) => number

function guardFor(row: Row, node: number, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i]!, p.type)).join(" ")})`
  const head = `-- ${row.fn}(${row.args.join(", ")}) — Node: ${node}${row.fails === undefined ? "" : ` (Lean fails ${row.fails})`}`
  if (row.fails !== undefined) return `${head}\n#guard (match ${call}.run with | some (.error (.model .${row.fails})) => true | _ => false)`
  return `${head}\n#guard (match ${call}.run with | some (.ok v) => v == ${result(node)} | _ => false)`
}

describe("`Date.UTC(…)` is the `Date.UTC` row, in the real Lean compiler against fresh Node runs (T-P6-32)", () => {
  it("the front end records the form on every call, literal arguments included; nothing stays an external", async () => {
    const mod = await fixture()
    const expected: Record<string, number> = { utc1: 1, utc3: 1, utc7: 1, epoch: 1, lastOf1999: 1, yearDays: 2, dayOfYear: 2 }
    for (const [fn, count] of Object.entries(expected)) {
      expect(callsOf(mod, fn).map((c) => (c.k === "libCall" ? [c.model, c.form] : [c.k])), fn).toEqual(Array(count).fill(["lib:es/DateConstructor#UTC", "Date.UTC"]))
    }
    const emitted = moduleText(mod).join("\n")
    // the absent arguments take their defaults: month 0, date 1, every time field 0
    expect(emitted).toMatch(/← TsLean\.JsDate\.utc y \(TsLean\.JsNum\.int 0\) \(TsLean\.JsNum\.int 1\) \(TsLean\.JsNum\.int 0\) \(TsLean\.JsNum\.int 0\) \(TsLean\.JsNum\.int 0\) \(TsLean\.JsNum\.int 0\)\n/)
    expect(emitted).toMatch(/← TsLean\.JsDate\.utc y m d \(TsLean\.JsNum\.int 0\) \(TsLean\.JsNum\.int 0\) \(TsLean\.JsNum\.int 0\) \(TsLean\.JsNum\.int 0\)\n/)
    expect(emitted).toMatch(/← TsLean\.JsDate\.utc y m d h min s ms\n/)
    expect(emitted).not.toContain("ext_es_DateConstructor_UTC")
    // `Date.UTC` never throws: the error type stays generic
    expect(emitted).toMatch(/def utc1 \{ε : Type\} /)
  })

  it("every row agrees with Node (the labelled rows assert the model's failure)", { timeout: 900000 }, async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    // The headline rows are real in Node: years 0 to 99 name 1900 to 1999, a leap year has 366 days, the range ends.
    expect(exports.utc1!(0)).toBe(Date.UTC(1900, 0))
    expect(exports.yearDays!(2024)).toBe(366)
    expect(exports.yearDays!(1900)).toBe(365)
    expect(exports.dayOfYear!(2024, 11, 31)).toBe(366)
    expect(exports.utc7!(275760, 8, 13, 0, 0, 0, 1)).toBeNaN()
    // The labelled differences are real: Node truncates a fractional argument and answers; it answers NaN on the others.
    expect(exports.utc1!(2024.5)).toBe(Date.UTC(2024))
    for (const row of ROWS.filter((r) => r.fails === "unsafeNumber" || r.fails === "unsupported")) expect(exports[row.fn]!(...row.args), row.fn).toBeNaN()
    const mod = await fixture()
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), mod))
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
    const outcome = await lean(text, { name: "DateUtcProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    expect(guards.length).toBe(ROWS.length)
  })

  it("control: a guard claiming 1900 is a leap year is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const wrong = `#guard (match (yearDays (ε := Empty) (TsLean.JsNum.int 1900)).run with | some (.ok v) => v == (TsLean.JsNum.int 366) | _ => false)`
    const outcome = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${wrong}\n`, { name: "DateUtcControl" })
    expectRejected(outcome, FALSE_GUARD)
  })
})
