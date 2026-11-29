import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { ELABORATION_BUDGET } from "../src/funs.ts"
import { functionOf, translateOne } from "./support/translate-one.ts"

/** T-OUT-25 (C10.22, D-05): pins the clause spec 008 adds to the `TSL-E500` trigger list for the function-body depth
 * refusal of T-OUT-21 against `packages/translate/src/funs.ts`, so the sentence cannot go stale: the clause names the
 * budget constant `ELABORATION_BUDGET` with its value, quotes the refusal's detail exactly as the translator writes it (the
 * estimate written `N`), says that the callers are `TSL-E507`, and says the estimate is a calibrated heuristic whose miss
 * is a loud Lean error, never a silent value. `long-function-body.test.ts` stays the home of the behaviour (real Lean and
 * Node, both directions).
 *
 * Non-spawning: hand-built TSIR, the translator's outcomes and the spec's text only. */

const REPO = resolve(import.meta.dirname, "../../..")
const SPEC = "spec/components/008-tsl-diagnostics.md"

const NUM: TsirType = { k: "num" }
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const expr = (e: Record<string, unknown>): TsirExpr => ({ type: NUM, span: SPAN, ...e }) as unknown as TsirExpr
const stmt = (s: Record<string, unknown>): TsirStmt => s as unknown as TsirStmt
const lit = (value: number): TsirExpr => expr({ k: "lit", value })
const local = (i: number): TsirExpr => expr({ k: "var", ref: `l:a${i}` })

/** `const a0 = 0; const a1 = 1; …; return a(n-1)`: one plain `let` per statement, so the block is about `n` deep. */
function straightLine(n: number): readonly TsirStmt[] {
  const lets = Array.from({ length: n }, (_, i) => stmt({ k: "let", id: `l:a${i}`, name: `a${i}`, type: NUM, mutable: false, init: lit(i) }))
  return [...lets, stmt({ k: "return", value: local(n - 1) })]
}

/** The `TSL-E500` row of spec 008's translator block. */
function e500Row(): string {
  const row = readFileSync(resolve(REPO, SPEC), "utf8")
    .split("\n")
    .find((l) => l.startsWith("| `TSL-E500` |"))
  expect(row, "spec 008 has a `TSL-E500` row").toBeDefined()
  return row!
}

/** A function deep enough to be refused, and a caller of it, translated together. */
function refusedPair() {
  const deep = functionOf("input.ts", "deep", { result: NUM, body: straightLine(ELABORATION_BUDGET + 50) })
  const callDeep = expr({ k: "call", callee: "v:input.ts#deep", args: [] })
  const { outcome, translation } = translateOne({ stmts: [stmt({ k: "return", value: callDeep })] }, { result: NUM, functions: [deep] })
  return { caller: outcome, deep: translation.declarations.get("v:input.ts#deep")! }
}

describe("spec 008 names the function-body depth refusal of T-OUT-21 in the `TSL-E500` trigger list (T-OUT-25)", () => {
  it("the translator refuses the deep function with `TSL-E500` and its caller with `TSL-E507`", () => {
    const { deep, caller } = refusedPair()
    expect(deep).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringContaining("has a body too deep for Lean to elaborate") })
    expect(caller).toMatchObject({ status: "refused", code: "TSL-E507", because: "v:input.ts#deep" })
  })

  it("a straight line under the budget is emitted (the clause's trigger is the budget, not the length alone)", () => {
    const { outcome } = translateOne({ stmts: straightLine(ELABORATION_BUDGET - 50) }, { result: NUM })
    expect(outcome).toMatchObject({ status: "emitted" })
  })

  it("the clause quotes the refusal's detail as `funs.ts` writes it, the estimate written `N`", () => {
    const { deep } = refusedPair()
    const detail = (deep as { readonly detail: string }).detail
    const stem = detail.replace(/nests \d+ elaboration steps deep/, "nests N elaboration steps deep")
    expect(stem).not.toBe(detail)
    expect(stem).toContain(`over the budget of ${ELABORATION_BUDGET} `)
    expect(e500Row()).toContain(`"${stem}"`)
  })

  it("the clause names the budget constant with its value, Lean's limit, the callers' code and the source of the estimate", () => {
    const row = e500Row()
    expect(row).toContain(`\`ELABORATION_BUDGET\` = ${ELABORATION_BUDGET}`)
    expect(row).toContain("`maxRecDepth` of 512")
    expect(row).toContain("`elaborationDepth` in `packages/translate/src/funs.ts`")
    expect(row).toMatch(/split it into smaller functions" \(N the estimate\), and its callers are `TSL-E507`/)
  })

  it("the clause says the estimate is calibrated, not exact: a miss is a loud Lean error, never a silent value", () => {
    const row = e500Row()
    expect(row).toContain("calibrated on real Lean")
    expect(row).toContain("a heuristic, not a proof")
    expect(row).toContain("a function it admits that Lean still rejects is a loud elaboration error at that function, never a silent value")
    expect(row).toContain("(T-OUT-21) (CCR-EL-244)")
  })
})
