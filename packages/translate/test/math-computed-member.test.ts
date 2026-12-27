import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { walkStmts } from "@ts-lean/tsir"
import { errorTypeOf } from "../src/funs.ts"
import { indexProgram } from "../src/program.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-58: `Math[k](a…)` with `k` a union of string literals naming modelled `Math` functions lowers to a match on `k`
 * whose arms call the `Math` rows (`k === "ceil" ? Math.ceil(v) : … : (undefined as number)`). Each row runs the fixture
 * function in a FRESH Node import and turns the answer into a `#guard` on the emitted Lean, in the real Lean compiler:
 * tempo's `diffRound` (spelled `===`) and the bare call for every rounding key over negative, half-way, NaN, ±0 and
 * ±Infinity values, a two-argument row (`Math.max` / `Math.min`), `Math.abs` / `Math.sign`, and keys a lying type predicate lets through (Node calls
 * another `Math` function there; the model must fail, never call the last arm).
 *
 * The model's number domain (EL-COMP-006 §2, §3.1): integers, NaN and the infinities are exact; `-0` folds to `0`; a
 * non-integral value is the opaque `frac`, on which every rounding row is a model FAILURE (`nonIntegral`), never a
 * value. The half-way rows are therefore failure rows: Node's answer (`Math.round(-2.5) === -2`, half toward +∞) is
 * recorded, and the model must not answer anything. */

const REL = "packages/translate/test/fixtures/math-computed-member/input.ts"
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

type Value = string | number

interface Row {
  readonly fn: string
  readonly args: readonly Value[]
  /** Node's documented answer (checked against the fresh run with `Object.is`). */
  readonly node: number
  /** The model must fail: a non-integral argument (`frac`), or a key outside the key type's members. */
  readonly fails?: true
}

const KEYS = ["trunc", "round", "floor", "ceil"] as const
type Key = (typeof KEYS)[number]

/** Exact (model-representable) inputs, the same answer under every rounding key. */
const EXACT: readonly number[] = [3, -3, 0, -0, NaN, Infinity, -Infinity]
/** Half-way and other non-integral inputs: Node's answer per key; the model fails. */
const HALF: readonly (readonly [number, Record<Key, number>])[] = [
  [2.5, { trunc: 2, round: 3, floor: 2, ceil: 3 }],
  [-2.5, { trunc: -2, round: -2, floor: -3, ceil: -2 }],
  [0.5, { trunc: 0, round: 1, floor: 0, ceil: 1 }],
  [-0.5, { trunc: -0, round: -0, floor: -1, ceil: -0 }],
  [-2.7, { trunc: -2, round: -3, floor: -3, ceil: -2 }],
]

const ROWS: readonly Row[] = [
  ...KEYS.flatMap((key) => EXACT.flatMap((v): Row[] => [
    { fn: "rounded", args: [v, key], node: v },
    // `r === 0 ? 0 : r`: `-0 === 0`, so diffRound answers `+0` for `-0`
    { fn: "diffRound", args: [v, key], node: Object.is(v, -0) ? 0 : v },
  ])),
  ...KEYS.flatMap((key) => HALF.flatMap(([v, answers]): Row[] => [
    { fn: "rounded", args: [v, key], node: answers[key], fails: true },
    { fn: "diffRound", args: [v, key], node: answers[key] === 0 ? 0 : answers[key], fails: true },
  ])),
  { fn: "extreme", args: [-3, 2, "max"], node: 2 },
  { fn: "extreme", args: [-3, 2, "min"], node: -3 },
  { fn: "extreme", args: [NaN, 1, "max"], node: NaN },
  { fn: "extreme", args: [1, NaN, "min"], node: NaN },
  { fn: "extreme", args: [-0, 0, "max"], node: 0 },
  { fn: "extreme", args: [-0, 0, "min"], node: -0 },
  { fn: "extreme", args: [Infinity, -Infinity, "max"], node: Infinity },
  { fn: "extreme", args: [Infinity, -Infinity, "min"], node: -Infinity },
  { fn: "signOrAbs", args: [-3, "abs"], node: 3 },
  { fn: "signOrAbs", args: [-3, "sign"], node: -1 },
  { fn: "signOrAbs", args: [NaN, "abs"], node: NaN },
  { fn: "signOrAbs", args: [-Infinity, "abs"], node: Infinity },
  { fn: "signOrAbs", args: [-0, "sign"], node: -0 },
  { fn: "viaPredicate", args: [-3, "floor"], node: -3 },
  { fn: "viaPredicate", args: [7, ""], node: -1 },
  // a key outside the members (a lying type predicate): Node calls `Math.abs` / `Math.sign`; the model fails, never `ceil`
  { fn: "viaPredicate", args: [-3, "abs"], node: 3, fails: true },
  { fn: "viaPredicate", args: [-3, "sign"], node: -1, fails: true },
]

/** A JS value as a Lean term of the model: `-0` folds to `int 0` (§2), a non-integral number is the opaque `frac`. */
function term(v: Value): string {
  if (typeof v === "string") return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (v === Infinity) return "TsLean.JsNum.posInf"
  if (v === -Infinity) return "TsLean.JsNum.negInf"
  if (!Number.isInteger(v)) return "TsLean.JsNum.frac"
  const i = BigInt(v)
  return `(TsLean.JsNum.int ${i < 0n ? `(${i})` : i})`
}

function guardFor(row: Row, generic: ReadonlySet<string>): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map(term).join(" ")})`
  const shown = `${row.fn}(${row.args.map((a) => (Object.is(a, -0) ? "-0" : JSON.stringify(a) ?? String(a))).join(", ")}) — Node: ${Object.is(row.node, -0) ? "-0" : String(row.node)}`
  if (row.fails) return `-- ${shown} (outside the model's domain, or the ASSUMED key membership is violated)\n#guard (match ${call}.run with | some (.ok _) => false | _ => true)`
  return `-- ${shown}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(row.node)}) | _ => false)`
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded("packages/translate/test/fixtures/math-computed-member/tsconfig.json")
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const index = indexProgram([mod])
  const generic = new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name))
  return { mod, generic }
}

describe("a computed `Math` member call over a literal-union key in the real Lean compiler against fresh Node runs (T-P6-58)", () => {
  it("every call is a match whose arms call the `Math` rows by model id, never an opaque external", async () => {
    const { mod } = await fixture()
    for (const [name, members] of [["diffRound", ["ceil", "floor", "round", "trunc"]], ["rounded", ["ceil", "floor", "round", "trunc"]], ["extreme", ["max", "min"]], ["signOrAbs", ["abs", "sign"]], ["viaPredicate", ["ceil", "floor", "round", "trunc"]]] as const) {
      const models: string[] = []
      const kinds: string[] = []
      walkStmts(mod.functions.find((f) => f.name === name)!.body, {
        expr: (e: TsirExpr) => {
          kinds.push(e.k)
          if (e.k === "libCall") models.push(e.model)
        },
      })
      expect(kinds, name).toContain("cond")
      expect(kinds, name).toContain("assumeCast")
      expect(kinds, name).not.toContain("extCall")
      expect([...new Set(models)].sort(), name).toEqual(members.map((m) => `lib:es/Math#${m}`))
    }
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...xs: Value[]) => number>
    for (const row of ROWS) {
      const answer = exports[row.fn]!(...row.args)
      expect(Object.is(answer, row.node), `${row.fn}(${row.args.join(", ")}) = ${answer}, documented ${row.node}`).toBe(true)
    }
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${ROWS.map((row) => guardFor(row, generic)).join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a wrong answer (another arm's function, the last arm unguarded) is rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    for (const wrong of [
      { fn: "rounded", args: [3, "floor"], node: 4 },
      { fn: "extreme", args: [-3, 2, "min"], node: 2 },
      { fn: "extreme", args: [-3, 2, "max"], node: -3 },
      { fn: "diffRound", args: [NaN, "ceil"], node: 0 },
      // a fail-open match (the last arm unguarded) would answer `Math.trunc(-3)` here
      { fn: "viaPredicate", args: [-3, "abs"], node: -3 },
      // a frac must fail, never answer
      { fn: "rounded", args: [2.5, "round"], node: 3 },
    ] satisfies Row[]) {
      const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${guardFor(wrong, generic)}\n`)
      expectRejected(result, FALSE_GUARD, { about: JSON.stringify(wrong) })
    }
  })
})
