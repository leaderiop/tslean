import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { errorTypeOf } from "../src/funs.ts"
import { indexProgram } from "../src/program.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P2-37: the translator's declared-type table of locals (`ctx.locals`,
 * read by `narrow`) is keyed by the emitted binding id and scoped to the
 * block that declares the binding. It was one function-wide map keyed by
 * NAME: a block-local option named like a module constant made the later read
 * of the constant unwrap it (`LIMIT.getDM` on a `JsNum`: `staleConst` did not
 * elaborate). A module constant is looked up in the constants' declared
 * types instead, so an optional constant read at its narrowed type is
 * unwrapped (`capPlus` did not elaborate either). Real Lean against FRESH
 * Node runs. */

const DIR = "packages/translate/test/fixtures/local-types-scope"
const REL = `${DIR}/input.ts`

type Slot = "n" | "o" | "l"

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
const term = (v: unknown, slot: Slot): string =>
  slot === "n" ? num(v as number) : slot === "l" ? `[${(v as number[]).map(num).join(", ")}]` : v === undefined ? "(none : Option TsLean.JsNum)" : `(some ${num(v as number)})`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  readonly slots: string
  readonly node: number
}

const ROWS: readonly Row[] = [
  { fn: "shadowNarrow", args: [undefined], slots: "o", node: 0 },
  { fn: "shadowNarrow", args: [3], slots: "o", node: 4 },
  { fn: "shadowNarrow", args: [200], slots: "o", node: 5 },
  { fn: "shadowOpt", args: [3, undefined], slots: "no", node: 4 },
  { fn: "shadowOpt", args: [200, undefined], slots: "no", node: 1 },
  { fn: "shadowOpt", args: [200, 7], slots: "no", node: 7 },
  { fn: "staleConst", args: [3], slots: "n", node: -1 },
  { fn: "staleConst", args: [8], slots: "n", node: 8 },
  { fn: "staleConst", args: [-2], slots: "n", node: 8 },
  { fn: "siblingTypes", args: [2, 5], slots: "no", node: 5 },
  { fn: "siblingTypes", args: [2, undefined], slots: "no", node: 1 },
  { fn: "siblingTypes", args: [-3, undefined], slots: "no", node: -5 },
  { fn: "loopThenOuter", args: [[1, 2, 3], 4], slots: "lo", node: 34 },
  { fn: "loopThenOuter", args: [[], undefined], slots: "lo", node: 0 },
  { fn: "capPlus", args: [2], slots: "n", node: 7 },
]

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const index = indexProgram([mod])
  return { mod, generic: new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name)) }
}

describe("the declared-type table of locals is scoped (T-P2-37)", () => {
  it("every shadowing and sibling shape agrees with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...xs: unknown[]) => unknown>
    const guards = ROWS.map((row) => {
      const node = exports[row.fn]!(...row.args)
      expect(node, `${row.fn}(${JSON.stringify(row.args)})`).toBe(row.node)
      const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map((a, i) => term(a, row.slots[i] as Slot)).join(" ")})`
      return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a) ?? "undefined").join(", ")}) — Node: ${node}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${num(node as number)}) | _ => false)`
    })
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E5/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // The constant is read as the constant after the block: only the
    // block's own `LIMIT` (the option) is unwrapped.
    expect(emitted.match(/LIMIT\.getDM/g)?.length).toBe(1)
  })
})
