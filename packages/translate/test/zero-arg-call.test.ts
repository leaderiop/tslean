import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { errorTypeOf } from "../src/funs.ts"
import { indexProgram } from "../src/program.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm } from "./support/scalar-terms.ts"
import { ENDS, thrownTest } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P2-38: a function of no parameter is a function of `Unit` wherever it
 * appears — the lambda `fun () => do …`, the type of a parameter or element
 * (`Unit → TsLean.JsResult ε R`), a module function passed as a value
 * (`fun () => five`) — and a call of a local one applies it to `()`. Before,
 * the call was emitted `let f_7 ← f` (Lean: `f` is a function, not a
 * `JsResult`), and a parameter `g: () => number` was typed as a bare
 * `JsResult`, which a lambda argument could not fill. Real Lean against FRESH
 * Node runs. */

const DIR = "packages/translate/test/fixtures/zero-arg-call"
const REL = `${DIR}/input.ts`


interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** Lean text of the arguments. */
  readonly lean: string
  /** Projection applied to the result before the comparison (`.k`). */
  readonly field?: string
  readonly node: number | "throws"
}

const ROWS: readonly Row[] = [
  { fn: "shorthand", args: [3], lean: numberTerm(3), field: "k", node: 3 },
  { fn: "thunkParam", args: [4], lean: numberTerm(4), node: 9 },
  { fn: "lazyThrow", args: [0], lean: numberTerm(0), node: 0 },
  { fn: "lazyThrow", args: [2], lean: numberTerm(2), node: "throws" },
  { fn: "passModuleFn", args: [1], lean: numberTerm(1), node: 6 },
  { fn: "callTwice", args: [2], lean: numberTerm(2), node: 6 },
  { fn: "aliasLater", args: [1], lean: numberTerm(1), node: 8 },
  { fn: "thunks", args: [[1, 2]], lean: `[${numberTerm(1)}, ${numberTerm(2)}]`, node: 9 },
  { fn: "thunks", args: [[]], lean: "[]", node: 0 },
]

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const index = indexProgram([mod])
  return { mod, generic: new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name)) }
}

function nodeAnswer(exports: Record<string, (...xs: unknown[]) => unknown>, row: Row): { readonly value: unknown } | { readonly thrown: unknown } {
  try {
    const value = exports[row.fn]!(...row.args)
    return { value: row.field === undefined ? value : (value as Record<string, unknown>)[row.field] }
  } catch (thrown) {
    return { thrown }
  }
}

describe("calls of functions of no parameter (T-P2-38)", () => {
  it("every shape agrees with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...xs: unknown[]) => unknown>
    const guards: string[] = []
    for (const row of ROWS) {
      const node = nodeAnswer(exports, row)
      expect("thrown" in node ? "throws" : node.value, `${row.fn}(${JSON.stringify(row.args)})`).toBe(row.node)
      const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.lean})`
      const ok = "thrown" in node ? `| ${ENDS.throws(thrownTest(node.thrown, mod.functions.find((f) => f.name === row.fn)!.throws, mod))}` : `| some (.ok v) => decide (v${row.field === undefined ? "" : `.${row.field}`} = ${numberTerm(node.value)})`
      guards.push(`-- ${row.fn}(${JSON.stringify(row.args)}) — Node: ${JSON.stringify(row.node)}\n#guard (match ${call}.run with ${ok} | _ => false)`)
    }
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E5/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(emitted).toMatch(/let f_\d+ ← f \(\)/)
    expect(emitted).toContain("(g : (Unit → TsLean.JsResult ε TsLean.JsNum))")
    expect(emitted).toContain(`run (fun () => ${namespacePrefix(REL)}.five)`)
  })
})
