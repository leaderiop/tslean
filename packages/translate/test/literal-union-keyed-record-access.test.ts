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

/** T-P6-23: a read `rec[k]` of a `const` object literal whose key type is a union of its own keys lowers to a match on
 * `k` (`k === m₁ ? rec.m₁ : … rec.mₙ`). Each row runs the fixture function in a FRESH Node import and turns the answer
 * into a `#guard` on the emitted Lean, in the real Lean compiler: compare-versions' `operatorResMap[operator]` for
 * every operator, a numeric-keyed table, a local table, a string-enum key (its members' values; the model carries a string
 * enum as its string), arms of different types joined into `number | string`, an optional-chain read, and keys a lying type
 * predicate lets through: Node reads `undefined` there, and the model must fail (the fallback after the guarded arms is
 * a recorded TSL-S4 assumption), never read the last arm's field. */

const REL = "packages/translate/test/fixtures/literal-union-keyed-record-access/input.ts"
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

type Value = string | number | boolean | undefined

interface Row {
  readonly fn: string
  readonly args: readonly Value[]
  /** Node's documented answer (checked against the fresh run). */
  readonly node: Value
  /** The model must fail: a key a lying predicate let through, outside the key type's members (Node reads `undefined`,
   * a field the type does not admit, or a prototype member, shown as "function"). */
  readonly fails?: true
}

const OPS = [">", ">=", "=", "<=", "<", "!="] as const
const HOLDS: Record<(typeof OPS)[number], readonly number[]> = { ">": [1], ">=": [0, 1], "=": [0], "<=": [-1, 0], "<": [-1], "!=": [-1, 1] }

const ROWS: readonly Row[] = [
  ...OPS.flatMap((op) => [-1, 0, 1].map((res): Row => ({ fn: "holds", args: [op, res], node: HOLDS[op].includes(res) }))),
  { fn: "weightOf", args: ["low"], node: 1 },
  { fn: "weightOf", args: ["mid"], node: 5 },
  { fn: "weightOf", args: ["high"], node: 10 },
  { fn: "weightOfSubset", args: ["low"], node: 2 },
  { fn: "weightOfSubset", args: ["high"], node: 20 },
  { fn: "nameOf", args: [1], node: "one" },
  { fn: "nameOf", args: [2], node: "two" },
  { fn: "nameOf", args: [3], node: "three" },
  { fn: "localTable", args: ["yes"], node: 2 },
  { fn: "localTable", args: ["no"], node: 1 },
  { fn: "describe", args: ["count"], node: "n:7" },
  { fn: "describe", args: ["label"], node: "s:seven" },
  { fn: "byMode", args: ["on"], node: 3 },
  { fn: "byMode", args: ["off"], node: 0 },
  { fn: "unionHolder", args: ["kind"], node: "s:circle" },
  { fn: "unionHolder", args: ["size"], node: "n:2" },
  { fn: "chained", args: ["low"], node: 1 },
  { fn: "chained", args: ["high"], node: 10 },
  { fn: "chainedOptional", args: ["low"], node: 1 },
  { fn: "chainedOptional", args: ["high"], node: 10 },
  { fn: "viaPredicate", args: ["a"], node: 1 },
  { fn: "viaPredicate", args: ["b"], node: 2 },
  { fn: "viaPredicate", args: [""], node: 0 },
  // a key outside the members (a lying type predicate): Node reads `undefined`; the model fails, never `2` (the last arm)
  { fn: "viaPredicate", args: ["zzz"], node: undefined, fails: true },
  // an own key of the literal outside the key type: Node reads its field; the model fails (it never trusts more than the type)
  { fn: "viaPredicate", args: ["c"], node: 3, fails: true },
  { fn: "viaPredicate", args: ["toString"], node: "function", fails: true },
  { fn: "viaPredicate1", args: ["a"], node: 1 },
  { fn: "viaPredicate1", args: [""], node: 0 },
  { fn: "viaPredicate1", args: ["b"], node: 2, fails: true },
  { fn: "viaPredicate1", args: ["zzz"], node: undefined, fails: true },
]

/** A JS value as a Lean term of the model (integers only here). */
function term(v: Exclude<Value, undefined>): string {
  if (typeof v === "string") return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  if (typeof v === "boolean") return String(v)
  return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
}

function guardFor(row: Row, generic: ReadonlySet<string>): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map((a) => term(a!)).join(" ")})`
  if (row.fails) return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) — Node: ${JSON.stringify(row.node) ?? "undefined"} (the ASSUMED key membership is violated)\n#guard (match ${call}.run with | some (.ok _) => false | _ => true)`
  const expected = term(row.node!)
  return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) — Node: ${JSON.stringify(row.node)}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${expected}) | _ => false)`
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded("packages/translate/test/fixtures/literal-union-keyed-record-access/tsconfig.json")
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const index = indexProgram([mod])
  const generic = new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name))
  return { mod, generic }
}

describe("a literal-union-keyed read of a `const` object literal in the real Lean compiler against fresh Node runs (T-P6-23)", () => {
  it("every read is a match (a `cond` chain on the key), never an index read", async () => {
    const { mod } = await fixture()
    for (const name of ["holds", "weightOf", "weightOfSubset", "nameOf", "localTable", "describe", "byMode", "chained", "chainedOptional", "viaPredicate", "viaPredicate1"]) {
      const kinds: string[] = []
      walkStmts(mod.functions.find((f) => f.name === name)!.body, { expr: (e: TsirExpr) => { kinds.push(e.k) } })
      expect(kinds, name).toContain("cond")
      expect(kinds, name).not.toContain("index")
    }
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...xs: Value[]) => Value>
    for (const row of ROWS) {
      const answer = exports[row.fn]!(...row.args)
      expect(typeof answer === "function" ? "function" : answer, `${row.fn}(${row.args.join(", ")})`).toBe(row.node)
    }
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${ROWS.map((row) => guardFor(row, generic)).join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a wrong answer (an arm read from the wrong field) is rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    for (const wrong of [
      { fn: "weightOf", args: ["mid"], node: 10 },
      { fn: "holds", args: [">=", -1], node: true },
      { fn: "nameOf", args: [3], node: "two" },
      { fn: "describe", args: ["label"], node: "n:7" },
      // the fail-open model this task first emitted (the last arm unguarded) would answer `2` here
      { fn: "viaPredicate", args: ["zzz"], node: 2 },
    ] satisfies Row[]) {
      const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${guardFor(wrong, generic)}\n`)
      expectRejected(result, FALSE_GUARD, { about: JSON.stringify(wrong) })
    }
  })
})
