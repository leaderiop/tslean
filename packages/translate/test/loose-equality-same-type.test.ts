import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { errorTypeOf } from "../src/funs.ts"
import { indexProgram } from "../src/program.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-68: `a == b` / `a != b` over two operands of one primitive type lowers as `a === b` / `a !== b` (ECMA-262
 * §7.2.14 step 1). Each row runs the fixture function in a FRESH Node import and turns the answer into a `#guard` on the
 * emitted Lean, in the real Lean compiler: numbers over NaN (`NaN == NaN` is `false`), `-0 == 0` (`true`) and ±Infinity,
 * strings, booleans (a boolean literal on either side included), a literal union of strings, a string enum, and tempo's `diffRound` as tempo writes it
 * (`const r = Math[method](value); return r == 0 ? 0 : r`) for every rounding key.
 *
 * The model's number domain (EL-COMP-006 §2, §3.1): integers, NaN and the infinities are exact; `-0` folds to `0`; a
 * non-integral value is the opaque `frac`, on which every rounding row is a model FAILURE. The `diffRound` rows use
 * exact values only (the non-integral rows are T-P6-58's, `math-computed-member.test.ts`). */

const REL = "packages/translate/test/fixtures/loose-equality-same-type/input.ts"
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

type Value = string | number | boolean

interface Row {
  readonly fn: string
  readonly args: readonly Value[]
  /** Node's documented answer (checked against the fresh run with `Object.is`). */
  readonly node: number | boolean
}

const KEYS = ["trunc", "round", "floor", "ceil"] as const
const NUMBERS: readonly number[] = [0, -0, 3, -3, NaN, Infinity, -Infinity]
const STRINGS: readonly string[] = ["", "a", "ab", "b"]

/** `Object.is` decides the documented answer of no row: each is the JS operator's own answer, written out. */
const looseEq = (a: Value, b: Value): boolean => !Number.isNaN(a) && !Number.isNaN(b) && (a === b)

const ROWS: readonly Row[] = [
  // tempo's `diffRound`: `-0 == 0`, so it answers `+0` for `-0`; NaN stays NaN
  ...KEYS.flatMap((key) => NUMBERS.map((v): Row => ({ fn: "diffRound", args: [v, key], node: Object.is(v, -0) ? 0 : v }))),
  ...NUMBERS.flatMap((a) => NUMBERS.flatMap((b): Row[] => [
    { fn: "numEq", args: [a, b], node: looseEq(a, b) },
    { fn: "numNe", args: [a, b], node: !looseEq(a, b) },
    { fn: "aliasNum", args: [a, b], node: looseEq(a, b) },
  ])),
  ...NUMBERS.flatMap((a): Row[] => [
    { fn: "isZero", args: [a], node: a === 0 },
    { fn: "notZero", args: [a], node: a !== 0 },
  ]),
  ...[1, 2].flatMap((k) => NUMBERS.map((n): Row => ({ fn: "numberLiterals", args: [k, n], node: k === n }))),
  ...STRINGS.flatMap((a) => STRINGS.flatMap((b): Row[] => [
    { fn: "strEq", args: [a, b], node: a === b },
    { fn: "strNe", args: [a, b], node: a !== b },
  ])),
  ...STRINGS.map((s): Row => ({ fn: "isEmpty", args: [s], node: s === "" })),
  ...[true, false].flatMap((a) => [true, false].flatMap((b): Row[] => [
    { fn: "boolEq", args: [a, b], node: a === b },
    { fn: "boolNe", args: [a, b], node: a !== b },
  ])),
  ...[true, false].flatMap((a): Row[] => [
    { fn: "boolTrue", args: [a], node: a === true },
    { fn: "falseNe", args: [a], node: a !== false },
  ]),
  ...KEYS.flatMap((k) => ["floor", "trunc", "", "Floor"].map((s): Row => ({ fn: "literalUnion", args: [k, s], node: k === s }))),
  ...["a", "b"].flatMap((e) => ["a", "b", "A", ""].map((s): Row => ({ fn: "enumStr", args: [e, s], node: e !== s }))),
]

/** A JS value as a Lean term of the model: `-0` folds to `int 0` (§2). */
function term(v: Value): string {
  if (typeof v === "boolean") return String(v)
  if (typeof v === "string") return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (v === Infinity) return "TsLean.JsNum.posInf"
  if (v === -Infinity) return "TsLean.JsNum.negInf"
  if (!Number.isInteger(v)) throw new Error(`a non-integral row ${v}: outside this test's exact rows`)
  const i = BigInt(v)
  return `(TsLean.JsNum.int ${i < 0n ? `(${i})` : i})`
}

const shownValue = (v: Value | number): string => (Object.is(v, -0) ? "-0" : JSON.stringify(v) ?? String(v))

function guardFor(row: Row, generic: ReadonlySet<string>): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map(term).join(" ")})`
  const shown = `${row.fn}(${row.args.map(shownValue).join(", ")}) — Node: ${shownValue(row.node)}`
  return `-- ${shown}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(row.node)}) | _ => false)`
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded("packages/translate/test/fixtures/loose-equality-same-type/tsconfig.json")
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const index = indexProgram([mod])
  const generic = new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name))
  return { mod, generic }
}

describe("loose equality over one primitive type in the real Lean compiler against fresh Node runs (T-P6-68)", () => {
  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...xs: Value[]) => number | boolean>
    for (const row of ROWS) {
      const answer = exports[row.fn]!(...row.args)
      expect(Object.is(answer, row.node), `${row.fn}(${row.args.map(shownValue).join(", ")}) = ${shownValue(answer)}, documented ${shownValue(row.node)}`).toBe(true)
    }
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${ROWS.map((row) => guardFor(row, generic)).join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a wrong answer (NaN equal to itself, `-0` unequal to `0`, a coercing string) is rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    for (const wrong of [
      { fn: "numEq", args: [NaN, NaN], node: true },
      { fn: "numNe", args: [-0, 0], node: true },
      { fn: "isZero", args: [-0], node: false },
      { fn: "numEq", args: [Infinity, -Infinity], node: true },
      { fn: "diffRound", args: [NaN, "trunc"], node: 0 },
      { fn: "strEq", args: ["a", "ab"], node: true },
      { fn: "literalUnion", args: ["floor", "Floor"], node: true },
      { fn: "boolTrue", args: [false], node: true },
    ] satisfies Row[]) {
      const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${guardFor(wrong, generic)}\n`)
      expectRejected(result, FALSE_GUARD, { about: JSON.stringify(wrong) })
    }
  })
})
