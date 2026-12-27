import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { isDateValueType } from "@ts-lean/tsir/builtins"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-53 (spec 007 §4a, CCR-EL-313, D-17): a `Date` setter on an OWNED, NON-ESCAPING local `Date` is admitted exactly
 * where a write to a local builder is (T-P2-31: declared in its frame by fresh storage, never assigned, aliased, captured
 * or handed out except by `return`), and the translator emits it as the rebinding of the local to the cell of the new time
 * value, `d ← TsLean.JsDate.ofTime =<< TsLean.JsDate.setUTCDate d n`. Each row runs the fixture function in Node (this
 * process imports the fixture; a `Date` argument is `new Date(t)`) and becomes a `#guard` on the emitted Lean, through
 * the real compiler. The alias grid is the other half: every row Node answers differently from a copy model (one object,
 * two names) is refused at extraction, so no row is ever modelled as a copy. */

const DIR = "packages/translate/test/fixtures/date-setters-local"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly (number | readonly number[])[]
  /** A documented model difference (T-P6-52's grid): an intermediate past 2^53 - 1 fails `unsafeNumber` where Node
   * answers NaN. */
  readonly fails?: "unsafeNumber"
}

const MAX = 8.64e15
/** Time values: the epoch, a leap day with every field set, month ends, a negative year, the range's ends, NaN. */
const DATES = [0, 951782400000, 1709164800123, 1706745599999, 1735689599999, -62167219200001, MAX, -MAX, Number.NaN]
const COUNTS = [0, 1, -1, 28, 31, 366, -400, Number.NaN, Number.POSITIVE_INFINITY]
const SMALL = [0, 1, 3, 40]
const FIELDS = [0, 1, -1, 12, 59, 60, 999, Number.NaN]

const ROWS: readonly Row[] = [
  ...DATES.flatMap((d) => COUNTS.map((n) => ({ fn: "addDayUtc", args: [d, n] }))),
  ...DATES.map((d) => ({ fn: "monthEndUtc", args: [d] })),
  ...DATES.flatMap((d) => [0, 5, 31, 32, Number.NaN].map((v) => ({ fn: "copyKeepsInput", args: [d, v] }))),
  ...DATES.flatMap((d) => SMALL.map((n) => ({ fn: "stepDays", args: [d, n] }))),
  ...DATES.flatMap((d) => [[0, 0], [23, 59], [24, 60], [-1, 5], [-1, Number.NaN], [12, Number.NaN]].map((a) => ({ fn: "branchSet", args: [d, ...a] }))),
  ...DATES.flatMap((d) => FIELDS.map((v) => ({ fn: "everySetter", args: [d, v] }))),
  ...DATES.flatMap((d) => [0, MAX, MAX + 1, -0, Number.NaN, Number.NEGATIVE_INFINITY].map((u) => ({ fn: "setTimeLet", args: [d, u] }))),
  { fn: "startsOfDays", args: [DATES] },
  { fn: "startsOfDays", args: [[]] },
  ...DATES.map((d) => ({ fn: "twoCells", args: [d] })),
  // the time range's end reached by days: exactly 8.64e15 is a date, one day more is NaN
  { fn: "addDayUtc", args: [0, 1e8] },
  { fn: "addDayUtc", args: [0, 1e8 + 1] },
  { fn: "addDayUtc", args: [MAX, 1e8], fails: "unsafeNumber" },
]

function num(v: number): string {
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (v === Number.POSITIVE_INFINITY) return "TsLean.JsNum.posInf"
  if (v === Number.NEGATIVE_INFINITY) return "TsLean.JsNum.negInf"
  if (!Number.isInteger(v)) throw new Error(`no row takes a fractional number: ${v}`)
  return `(TsLean.JsNum.int ${v < 0 ? `(${BigInt(v)})` : BigInt(v)})`
}

function term(v: unknown, type: TsirType): string {
  if (isDateValueType(type)) {
    const t = v instanceof Date ? v.getTime() : (v as number)
    return Number.isNaN(t) ? "TsLean.JsDate.nanCell" : `(TsLean.JsDate.cellOfInt ${t < 0 ? `(${BigInt(t)})` : BigInt(t)})`
  }
  if (type.k === "array") return `[${(v as unknown[]).map((e) => term(e, type.elem)).join(", ")}]`
  if (type.k === "num") return num(v as number)
  throw new Error(`no Lean term at ${type.k}`)
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly refused: readonly string[] }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  const refused = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted").map((o) => `${o.decl} ${JSON.stringify(o)}`)
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, refused }
}

type Fn = (...args: unknown[]) => unknown

/** Node's answer for a row: a `Date` parameter is given `new Date(t)`. */
function nodeValue(exports: Record<string, Fn>, mod: TsirModule, row: Row): unknown {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  return exports[row.fn]!(...row.args.map((a, i) => (isDateValueType(fn.params[i]!.type) ? new Date(a as number) : a)))
}

function guardFor(row: Row, node: unknown, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i], p.type)).join(" ")})`
  const shown = node instanceof Date ? `Date(${node.getTime()})` : JSON.stringify(node)
  if (row.fails !== undefined) return `-- ${row.fn}(${JSON.stringify(row.args)}) — Node: ${shown} (Lean fails ${row.fails})\n#guard (match ${call}.run with | some (.error (.model .${row.fails})) => true | _ => false)`
  return `-- ${row.fn}(${JSON.stringify(row.args)}) — Node: ${shown}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result)} | _ => false)`
}

describe("`Date` setters on an owned local receiver in the real Lean compiler against Node (T-P6-53)", () => {
  it("every fixture function extracts; each setter on the local is its rebinding, never an external or a dropped write", async () => {
    const { mod, refused } = await fixture()
    expect(refused).toEqual([])
    const emitted = moduleText(mod).join("\n")
    // the rebinding of the local: the cell of the time value the setter returns
    expect(emitted).toMatch(/let (setUTCDate_\d+) ← TsLean\.JsDate\.ofTime =<< TsLean\.JsDate\.setUTCDate d add_\d+\n\s*d := \1\n/)
    expect(emitted).toMatch(/let mut d := \(TsLean\.JsDate\.copy input\)/)
    // optional arguments: `some` when present, `none` when absent (the date's own field)
    expect(emitted).toMatch(/TsLean\.JsDate\.setUTCHours d h \(some m\) none none/)
    expect(emitted).toMatch(/TsLean\.JsDate\.setUTCFullYear d [^\n]* \(some v\) \(some v\)/)
    expect(emitted).not.toContain("ext_es_Date")
  })

  it("every row agrees with Node", { timeout: 900000 }, async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const { mod } = await fixture()
    // The headline rows are real in Node: tempo's two shapes over UTC, and the copy leaves its source.
    expect((exports.addDayUtc!(new Date(Date.UTC(2024, 1, 28)), 1) as Date).getTime()).toBe(Date.UTC(2024, 1, 29))
    expect((exports.monthEndUtc!(new Date(Date.UTC(2024, 1, 10, 7))) as Date).getTime()).toBe(Date.UTC(2024, 1, 29, 7))
    expect(exports.copyKeepsInput!(new Date(0), 5)).toEqual([0, Date.UTC(1970, 0, 5)])
    // the labelled row is NaN in Node (the model fails instead of answering)
    for (const row of ROWS.filter((r) => r.fails !== undefined)) expect((nodeValue(exports, mod, row) as Date).getTime(), row.fn).toBeNaN()
    const guards = ROWS.map((row) => guardFor(row, nodeValue(exports, mod, row), mod))
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
    const outcome = await lean(text, { name: "DateSettersLocalProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    expect(guards.length).toBe(ROWS.length)
  })

  it("control: a guard claiming the setter left the local unchanged (a dropped write) is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await fixture()
    const dropped = `#guard (match (addDayUtc (ε := Empty) (TsLean.JsDate.cellOfInt 0) (TsLean.JsNum.int 1)).run with | some (.ok v) => v == TsLean.JsDate.cellOfInt 0 | _ => false)`
    const outcome = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${dropped}\n`, { name: "DateSettersLocalControl" })
    expectRejected(outcome, FALSE_GUARD)
  })
})

const ALIAS_DIR = "packages/translate/test/fixtures/date-setters-local/alias"
const ALIAS_REL = `${ALIAS_DIR}/input.ts`

/** The alias grid (D-17: "the alias grid never models a copy"). Each row is a shape where a second name, a closure, a
 * caller or a stored element holds the `Date` a setter writes. Node answers with the shared object's write; a copy model
 * (the setter rebinding only its own name) would answer with the value from before it. Every row is refused at
 * extraction, so the translator never emits a model for it. */
const ALIAS: Readonly<Record<string, { readonly code: string; readonly node: (exports: Record<string, Fn>) => { readonly js: unknown; readonly copy: unknown } }>> = {
  aliasLocal: { code: "TSL-E313", node: (x) => ({ js: x.aliasLocal!(0), copy: 1 }) },
  aliasLocalTwice: { code: "TSL-E313", node: (x) => ({ js: x.aliasLocalTwice!(0), copy: 1 }) },
  onParam: {
    code: "TSL-E313",
    node: (x) => {
      const d = new Date(0)
      x.onParam!(d)
      return { js: d.getUTCDate(), copy: 1 }
    },
  },
  onField: {
    code: "TSL-E313",
    node: (x) => {
      const o = { at: new Date(0) }
      x.onField!(o)
      return { js: o.at.getUTCDate(), copy: 1 }
    },
  },
  onCaptured: { code: "TSL-E313", node: (x) => ({ js: x.onCaptured!(0), copy: 1 }) },
  onCallResult: { code: "TSL-E313", node: (x) => ({ js: x.onCallResult!(0), copy: 1 }) },
  stored: { code: "TSL-E313", node: (x) => ({ js: x.stored!(0), copy: 1 }) },
  setAfterReturnInFinally: { code: "TSL-E313", node: (x) => ({ js: (x.setAfterReturnInFinally!(0) as Date).getUTCDate(), copy: 1 }) },
  resultKept: { code: "TSL-E313", node: (x) => ({ js: x.resultKept!(0), copy: x.resultKept!(0) }) },
}

describe("the alias grid: a setter on a `Date` another name can observe is refused, never a copy (T-P6-53)", () => {
  it("each row is refused at extraction with its code and freshness witness; Node shows why a copy would be wrong", async () => {
    const { program, outcomes } = await recorded(`${ALIAS_DIR}/tsconfig.json`)
    const exports = (await import(pathToFileURL(join(REPO, ALIAS_REL)).href)) as Record<string, Fn>
    for (const [name, row] of Object.entries(ALIAS)) {
      const outcome = outcomes.find((o) => o.decl === `v:${ALIAS_REL}#${name}`)
      expect(outcome, name).toMatchObject({ status: "refused", codes: [row.code] })
      const { js, copy } = row.node(exports)
      // the shared write is visible in Node (except `resultKept`, which is refused for keeping a writer's result)
      if (name !== "resultKept") expect(js, name).not.toEqual(copy)
    }
    // the translator receives no function for any refused row: nothing is modelled
    const mod = program.modules.find((m) => m.path === ALIAS_REL)
    for (const name of Object.keys(ALIAS)) expect(mod?.functions.find((f) => f.name === name), name).toBeUndefined()
  })
})
