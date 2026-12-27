import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { walkExpr, walkStmts } from "@ts-lean/tsir"
import { errorTypeOf } from "../src/funs.ts"
import { indexProgram } from "../src/program.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-24: `Object.keys` / `values` / `entries` of a module-level `const` object literal that no code writes lower to
 * the list they return, computed at extraction from the literal in ECMA-262 OrdinaryOwnPropertyKeys order (array
 * indices ascending, then the other strings in creation order). Each row runs the fixture function in a FRESH Node
 * import and turns the answer into a `#guard` on the emitted Lean, in the real Lean compiler: compare-versions'
 * `operatorResMap` (its keys, values and entries, and the `allowedOperators` constant), the task's
 * `{ b: 1, 2: 0, a: 1, 1: 0 }`, and numeric names spelled `0x10` / `1_0` beside "007" and 2³² − 1 (not indices). */

const REL = "packages/translate/test/fixtures/reflection-on-const-object-literals/input.ts"
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

type Value = string | number | boolean | readonly Value[]

interface Row {
  readonly fn: string
  readonly arg: number | string
  /** Node's documented answer (checked against the fresh run). */
  readonly node: Value
}

const OPS = [">", ">=", "=", "<=", "<", "!="]
const RESULTS = [[1], [0, 1], [0], [-1, 0], [-1], [-1, 1]]

const ROWS: readonly Row[] = [
  { fn: "operators", arg: 1, node: OPS },
  { fn: "operators", arg: 0, node: [] },
  { fn: "operatorResults", arg: 1, node: RESULTS },
  { fn: "operatorEntries", arg: 1, node: OPS.map((op, i) => [op, RESULTS[i]!]) },
  { fn: "mixedKeys", arg: 1, node: ["1", "2", "b", "a"] },
  { fn: "mixedValues", arg: 1, node: [0, 0, 1, 1] },
  { fn: "mixedEntries", arg: 1, node: [["1", 0], ["2", 0], ["b", 1], ["a", 1]] },
  { fn: "spelledKeys", arg: 1, node: ["10", "16", "4294967294", "007", "z", "4294967295"] },
  ...OPS.map((op): Row => ({ fn: "isAllowed", arg: op, node: true })),
  { fn: "isAllowed", arg: "==", node: false },
  { fn: "isAllowed", arg: "toString", node: false },
]

/** A JS value as a Lean term of the model: a list is a `List`, a pair a product, a number an integer `JsNum`. */
function term(v: Value, pair = false): string {
  if (typeof v === "string") return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  if (typeof v === "boolean") return String(v)
  if (typeof v === "number") return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
  if (pair) return `(${v.map((x) => term(x)).join(", ")})`
  return `[${v.map((x) => term(x, Array.isArray(x) && x.length === 2 && typeof x[0] === "string")).join(", ")}]`
}

function guardFor(row: Row, generic: ReadonlySet<string>): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${term(row.arg)})`
  return `-- ${row.fn}(${JSON.stringify(row.arg)}) — Node: ${JSON.stringify(row.node)}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(row.node)}) | _ => false)`
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded("packages/translate/test/fixtures/reflection-on-const-object-literals/tsconfig.json")
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const index = indexProgram([mod])
  const generic = new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name))
  return { mod, generic }
}

describe("reflection on a `const` object literal in the real Lean compiler against fresh Node runs (T-P6-24)", () => {
  it("every reflective read is the literal's list: no opaque `extCall` is left in the module", async () => {
    const { mod } = await fixture()
    const calls: string[] = []
    const visitor = { expr: (e: TsirExpr) => { if (e.k === "extCall") calls.push(e.ext) } }
    for (const fn of mod.functions) walkStmts(fn.body, visitor)
    for (const constant of mod.constants) walkExpr(constant.value, visitor)
    expect(calls).toEqual([])
    expect(mod.externals).toEqual([])
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (x: number | string) => Value>
    for (const row of ROWS) expect(exports[row.fn]!(row.arg), `${row.fn}(${row.arg})`).toEqual(row.node)
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${ROWS.map((row) => guardFor(row, generic)).join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: the keys in declaration order (the checker's), not Node's, are rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    for (const wrong of [
      { fn: "mixedKeys", arg: 1, node: ["b", "2", "a", "1"] },
      { fn: "mixedValues", arg: 1, node: [1, 0, 1, 0] },
      { fn: "spelledKeys", arg: 1, node: ["16", "10", "007", "z", "4294967295", "4294967294"] },
    ] satisfies Row[]) {
      const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${guardFor(wrong, generic)}\n`)
      expectRejected(result, FALSE_GUARD, { about: JSON.stringify(wrong) })
    }
  })
})
