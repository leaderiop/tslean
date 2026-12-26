import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { errorTypeOf } from "../src/funs.ts"
import { indexProgram } from "../src/program.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { jsStringTerm } from "../src/print.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P2-51: every synthesized-name collision probe (two enums spelling one `Enum…` name, a user interface named like a
 * synthesized enum or variant record, a named union's case-only tags, two named unions' variant records spelling one
 * name, in either nesting order, and the same in a `Schema.Union` alias) translates, and each row agrees with FRESH Node
 * in the real Lean compiler. Before, the TSIR merged the colliding shapes and Lean rejected the module. */

const DIR = "packages/front/test/fixtures/synthesized-names"

type Slot = "s" | "n"
const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
const term = (v: unknown, slot: Slot): string => (slot === "s" ? jsStringTerm(v as string) : num(v as number))

interface Row { readonly fn: string; readonly result: Slot }

const NS = [0, 1, 2, -3]
const INPUT_ROWS: readonly Row[] = [
  { fn: "p1Row", result: "n" },
  { fn: "p2Row", result: "s" },
  { fn: "rqRow", result: "s" },
  { fn: "shRow", result: "n" },
  { fn: "eRow", result: "s" },
  { fn: "lRow", result: "n" },
  { fn: "nRow", result: "n" },
  { fn: "xyRow", result: "s" },
  { fn: "tgRow", result: "n" },
  { fn: "uRow", result: "s" },
  { fn: "vRow", result: "s" },
  { fn: "wvRow", result: "n" },
  { fn: "rsRow", result: "s" },
  { fn: "enRow", result: "s" },
]
const SCHEMA_ROWS: readonly Row[] = [{ fn: "suRow", result: "n" }, { fn: "klRow", result: "s" }]

const extracted = recorded(`${DIR}/tsconfig.json`)

async function agreesWithNode(file: string, rows: readonly Row[]): Promise<void> {
  const { program, outcomes } = await extracted
  const path = `${DIR}/${file}`
  const mod = program.modules.find((m) => m.path === path) as TsirModule
  const status = new Map(outcomes.map((o) => [o.decl, o.status]))
  expect(rows.map((r) => [r.fn, status.get(`v:${path}#${r.fn}`)])).toEqual(rows.map((r) => [r.fn, "extracted"]))
  const index = indexProgram([mod])
  const generic = new Set(mod.functions.filter((f) => errorTypeOf(f, index.throws(f.id as string)) === "generic").map((f) => f.name))
  const exports = (await import(pathToFileURL(join(REPO, path)).href)) as Record<string, (n: number) => unknown>
  const prefix = prefixUnder(path, DEFAULT_LEAN_ROOT)
  const guards = rows.flatMap((row) =>
    NS.map((n) => {
      const node = exports[row.fn]!(n)
      const c = `(${prefix}.${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${num(n)})`
      return `-- ${row.fn}(${n}) — Node: ${JSON.stringify(node)}\n#guard (match ${c}.run with | some (.ok v) => decide (v = ${term(node, row.result)}) | _ => false)`
    }),
  )
  expect(guards.length).toBe(rows.length * NS.length)
  const emitted = moduleText(mod).join("\n")
  expect(emitted).not.toMatch(/-- TSL-E5/)
  const result = await lean(`${HEADER([mod])}\n${emitted}\n${guards.join("\n")}\n`, { name: `SynthNames${file.replace(/\W/g, "")}` })
  expect(result.output).not.toContain("error")
  expect(result.status).toBe(0)
}

describe("synthesized-name collisions translate and agree with Node in real Lean (T-P2-51)", () => {
  it("the probes of input.ts", { timeout: 600000 }, async () => {
    await agreesWithNode("input.ts", INPUT_ROWS)
  })

  it("a Schema.Union alias whose tags differ only by case", { timeout: 600000 }, async () => {
    await agreesWithNode("schema.ts", SCHEMA_ROWS)
  })
})
