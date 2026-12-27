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

/** T-P6-75 (spec 007 §1 *Fresh result*, §4a, CCR-EL-345): a local initialised by a call of a user function whose every
 * return is fresh and unshared is an owned local of the caller, and its builder updates (a `Date` setter, `push`,
 * `unshift`, `Map#set`) are emitted as rebindings of that local, exactly as for `const d = new Date(x)`. Each row runs the
 * fixture function in Node (a `Date` argument is `new Date(t)`) and becomes a `#guard` on the emitted Lean, through the
 * real compiler. The alias grid is the other half: a callee that may hand back an object another name holds keeps its
 * caller refused, so no row is ever modelled as a copy. */

const DIR = "packages/translate/test/fixtures/call-result-provenance"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly (number | readonly number[])[]
}

const MAX = 8.64e15
/** Time values: the epoch, a leap day, month ends, a negative year, the range's ends, NaN. */
const DATES = [0, 951782400000, 1709164800123, 1706745599999, -62167219200001, MAX, -MAX, Number.NaN]
const COUNTS = [0, 1, -1, 28, 31, 366, Number.NaN]

const ROWS: readonly Row[] = [
  ...DATES.flatMap((d) => COUNTS.map((n) => ({ fn: "addDayUtc", args: [d, n] }))),
  ...DATES.map((d) => ({ fn: "monthEndUtc", args: [d] })),
  ...DATES.flatMap((d) => [0, 2, 40].map((n) => ({ fn: "stepDays", args: [d, n] }))),
  ...DATES.flatMap((d) => [0, 5, 31, 32, Number.NaN].map((v) => ({ fn: "copyKeepsInput", args: [d, v] }))),
  ...[0, 951782400000, -86400000, MAX].flatMap((t) => [0, 3600, -19800].flatMap((o) => [0, 1, -1].map((n) => ({ fn: "addDayOffset", args: [t, o, n] })))),
  ...[0, 1, 2, 5].map((n) => ({ fn: "rangeAndMore", args: [n] })),
  ...[0, 1, 2, 5, 6].map((n) => ({ fn: "mutualRows", args: [n] })),
  { fn: "tally", args: [[]] },
  { fn: "tally", args: [[1, 2, 1, 3, 2, 1]] },
  { fn: "tally", args: [[Number.NaN, Number.NaN, 0, -0]] },
  { fn: "eachDay", args: [DATES, 3] },
  { fn: "eachDay", args: [[], 3] },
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

function nodeValue(exports: Record<string, Fn>, mod: TsirModule, row: Row): unknown {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  return exports[row.fn]!(...row.args.map((a, i) => (isDateValueType(fn.params[i]!.type) ? new Date(a as number) : a)))
}

/** A function the emission makes generic in its error type (`{ε : Type}`) is called at `Empty`; a recursive one (and its
 * callers) is fixed at `TslValue` and takes no such argument. */
function guardFor(row: Row, node: unknown, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  const generic = moduleText(mod).join("\n").includes(`def ${row.fn} {ε : Type}`)
  const call = `(${row.fn}${generic ? " (ε := Empty)" : ""} ${fn.params.map((p, i) => term(row.args[i], p.type)).join(" ")})`
  const shown = node instanceof Date ? `Date(${node.getTime()})` : JSON.stringify(node)
  return `-- ${row.fn}(${JSON.stringify(row.args)}) — Node: ${shown}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result)} | _ => false)`
}

describe("the result of a user call as an owned local, in the real Lean compiler against Node (T-P6-75)", () => {
  it("every fixture function extracts; each update of a call-result local is its rebinding", async () => {
    const { mod, refused } = await fixture()
    expect(refused).toEqual([])
    const emitted = moduleText(mod).join("\n")
    // the caller's local is `let mut`, initialised by the call, and rebound by the setter
    expect(emitted).toMatch(/let (date_\d+) ← [\w.]*\.date inputDate \(TsLean\.JsNum\.int 0\)\n\s*let mut d := \1\n/)
    expect(emitted).toMatch(/let (setUTCDate_\d+) ← TsLean\.JsDate\.ofTime =<< TsLean\.JsDate\.setUTCDate d add_\d+\n\s*d := \1\n/)
    expect(emitted).toMatch(/let (range_\d+) ← [\w.]*\.range [^\n]*\n\s*let mut xs := \1\n\s*xs := \(TsLean\.Array\.concat xs /)
    expect(emitted).not.toContain("ext_es_Date")
  })

  it("every row agrees with Node", { timeout: 900000 }, async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const { mod } = await fixture()
    // the headline rows are real in Node: tempo's shapes over the fresh `date()`, and its copy leaves the input alone
    expect((exports.addDayUtc!(new Date(Date.UTC(2024, 1, 28)), 1) as Date).getTime()).toBe(Date.UTC(2024, 1, 29))
    expect((exports.monthEndUtc!(new Date(Date.UTC(2024, 1, 10, 7))) as Date).getTime()).toBe(Date.UTC(2024, 1, 29, 7))
    expect(exports.copyKeepsInput!(new Date(0), 5)).toEqual([0, Date.UTC(1970, 0, 5)])
    expect(exports.rangeAndMore!(3)).toEqual([-1, 1, 2, 3, 99])
    const guards = ROWS.map((row) => guardFor(row, nodeValue(exports, mod, row), mod))
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
    const outcome = await lean(text, { name: "CallResultProvenanceProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    expect(guards.length).toBe(ROWS.length)
  })

  it("control: a guard claiming the setter left the call's result unchanged (a dropped write) is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await fixture()
    const dropped = `#guard (match (addDayUtc (ε := Empty) (TsLean.JsDate.cellOfInt 0) (TsLean.JsNum.int 1)).run with | some (.ok v) => v == TsLean.JsDate.cellOfInt 0 | _ => false)`
    const outcome = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${dropped}\n`, { name: "CallResultProvenanceControl" })
    expectRejected(outcome, FALSE_GUARD)
  })
})

const ALIAS_DIR = `${DIR}/alias`
const ALIAS_REL = `${ALIAS_DIR}/input.ts`

/** The alias grid: a callee that may hand back an object another name holds. Node answers with the shared object's
 * write; a copy model (the caller's rebinding only) would answer with the value from before it. */
const ALIAS: Readonly<Record<string, { readonly code: string; readonly js: (exports: Record<string, Fn>) => unknown; readonly copy: unknown }>> = {
  onPick: { code: "TSL-E313", js: (x) => x.onPick!(0), copy: 1 },
  onPickSome: { code: "TSL-E313", js: (x) => x.onPickSome!(0), copy: 1 },
  // the callee itself is refused (`box.at = d`, TSL-E314): its caller with it
  onStash: { code: "TSL-E217", js: (x) => x.onStash!(0), copy: 1 },
  onWrap: { code: "TSL-E313", js: (x) => x.onWrap!(0), copy: 1 },
}

describe("the alias grid: a call result another name can observe keeps its caller refused, never a copy (T-P6-75)", () => {
  it("each row is refused at extraction with its code; Node shows why a copy would be wrong; nothing reaches the translator", async () => {
    const { program, outcomes } = await recorded(`${ALIAS_DIR}/tsconfig.json`)
    const exports = (await import(pathToFileURL(join(REPO, ALIAS_REL)).href)) as Record<string, Fn>
    const mod = program.modules.find((m) => m.path === ALIAS_REL)
    for (const [name, row] of Object.entries(ALIAS)) {
      expect(outcomes.find((o) => o.decl === `v:${ALIAS_REL}#${name}`), name).toMatchObject({ status: "refused", codes: [row.code] })
      expect(row.js(exports), name).toBe(5)
      expect(row.js(exports), name).not.toEqual(row.copy)
      expect(mod?.functions.find((f) => f.name === name), name).toBeUndefined()
    }
  })
})
