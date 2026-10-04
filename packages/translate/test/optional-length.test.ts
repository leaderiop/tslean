import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractProgram } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-BLT-10: `.length` under `?.` and across an optional chain goes through the
 * built-in length rows (`TsLean.Array.length`, `TsLean.JsString.length`, both
 * `JsNum`), exactly as on a plain receiver. Each row runs the fixture function in
 * Node (this process imports the fixture) and becomes a `#guard` on the emitted
 * Lean, through the real compiler. The array rows failed before the fix with
 * `Type mismatch o.length : Nat, expected JsNum` (`List.length`), the chain
 * continuation with `Invalid field length` on `Option`; the string rows are the
 * regression guard (`JsString.length` happened to elaborate already). */

const REL = "packages/translate/test/fixtures/optional-length/input.ts"

/** The record each function's `{ … } | undefined` parameter wraps (the shape alias spelling). */
const RECORD: Readonly<Record<string, { readonly alias: string; readonly field: string }>> = {
  optLen: { alias: "Record_RecordA", field: "a" },
  optStrLen: { alias: "Record_RecordS", field: "s" },
  midLen: { alias: "Record_RecordItems", field: "items" },
}
/** Functions whose parameter is `T | undefined` (an `Option` in Lean). */
const OPTIONAL = new Set(["optLen", "optStrLen", "maybeLen", "maybeIsUndefined", "midLen"])

interface Row {
  readonly fn: string
  readonly arg: unknown
}

const ROWS: readonly Row[] = [
  { fn: "firstLen", arg: [[1, 2], [3]] },
  { fn: "firstLen", arg: [] },
  { fn: "firstLen", arg: [[]] },
  { fn: "firstStrLen", arg: ["abc"] },
  { fn: "firstStrLen", arg: [""] },
  { fn: "firstStrLen", arg: [] },
  { fn: "optLen", arg: { a: [1, 2, 3] } },
  { fn: "optLen", arg: { a: [] } },
  { fn: "optLen", arg: undefined },
  { fn: "optStrLen", arg: { s: "hello" } },
  { fn: "optStrLen", arg: { s: "" } },
  { fn: "optStrLen", arg: undefined },
  { fn: "maybeLen", arg: [4, 5] },
  { fn: "maybeLen", arg: [] },
  { fn: "maybeLen", arg: undefined },
  { fn: "maybeIsUndefined", arg: [] },
  { fn: "maybeIsUndefined", arg: undefined },
  // present / absent in the middle of `o?.a[0]?.length`.
  { fn: "midLen", arg: { items: ["xyz", "q"] } },
  { fn: "midLen", arg: { items: [""] } },
  { fn: "midLen", arg: { items: [] } },
  { fn: "midLen", arg: undefined },
]

function term(v: unknown): string {
  if (v === undefined) return "none"
  if (typeof v === "boolean") return v ? "true" : "false"
  if (typeof v === "number") return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
  if (typeof v === "string") return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  throw new Error(`no Lean term for ${String(v)}`)
}

/** The Lean argument: the value, wrapped in `some` when the parameter is optional. */
function argTerm(row: Row): string {
  if (row.arg === undefined) return "none"
  const rec = RECORD[row.fn]
  const inner = rec === undefined ? term(row.arg) : `({ ${rec.field} := ${term((row.arg as Record<string, unknown>)[rec.field])} } : ${rec.alias})`
  return OPTIONAL.has(row.fn) ? `(some ${inner})` : inner
}

/** The result as an `Option`-typed Lean term for `maybeLen`, a plain term otherwise. */
function resultTerm(fn: string, v: unknown): string {
  if (fn === "maybeLen") return v === undefined ? "none" : `(some ${term(v)})`
  return term(v)
}

function guardFor(row: Row, node: unknown): string {
  const call = `(${row.fn} (ε := Empty) ${argTerm(row)})`
  return `-- ${row.fn}(${JSON.stringify(row.arg)}) — Node: ${JSON.stringify(node) ?? "undefined"}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${resultTerm(row.fn, node)}) | _ => false)`
}

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await extractProgram("packages/translate/test/fixtures/optional-length/tsconfig.json", { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

describe("`.length` under an optional chain, in the real Lean compiler against fresh Node runs (T-BLT-10)", () => {
  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const mod = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (x: unknown) => unknown>
    const guards = ROWS.map((row) => guardFor(row, (exports[row.fn] as (x: unknown) => unknown)(row.arg)))
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // The built-in rows, never a generic `o.length` projection.
    expect(emitted).toContain("TsLean.Array.length")
    expect(emitted).toContain("TsLean.JsString.length")
    expect(emitted).not.toMatch(/fun o => o\.length/)
  })

  it("control: a guard that contradicts Node is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await fixture()
    const wrong = "#guard (match (optLen (ε := Empty) (some ({ a := [] } : Record_RecordA))).run with | some (.ok v) => decide (v = TsLean.JsNum.int 1) | _ => false)"
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`)
    expect(result.status).not.toBe(0)
  })

  it("a method call on a chain receiver (`o?.a.map(f)`) is refused TSL-E500, never emitted as ill-typed Lean", async () => {
    const calls = "packages/translate/test/fixtures/optional-length/calls/input.ts"
    const { program, outcomes } = await extractProgram("packages/translate/test/fixtures/optional-length/calls/tsconfig.json", { repoRoot: REPO })
    expect(outcomes.filter((o) => o.status !== "extracted")).toEqual([])
    const mod = program.modules.find((m) => m.path === calls) as TsirModule
    const declarations = translate([mod]).declarations
    const refused = (name: string) => declarations.get(`v:${calls}#${name}`)
    expect(refused("mapped")).toMatchObject({ status: "refused", code: "TSL-E500" })
    expect(refused("upper")).toMatchObject({ status: "refused", code: "TSL-E500" })
    expect(refused("plain")).toMatchObject({ status: "emitted" })
  })
})
