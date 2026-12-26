import { readFileSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

/* T-TRK-54 (C03.1, C03.6, D-03): what the translator knows of a call form is a property of its `FACADE` row, and an emitter
 * reads the row. A test of one form id elsewhere is such a fact kept outside the table: every new form of its kind would
 * edit the emitter too. This is a text scan of `packages/translate/src`, line by line, comments included. */

const SRC = resolve(import.meta.dirname, "../packages/translate/src")

/** The row table. The reference run (T-TRK-53) is a table by form as well and tests none, in any of its modules (T-P6-362). */
const EXEMPT: ReadonlySet<string> = new Set(["facade.ts"])

/** A value named `form` compared with a string literal, in either order. */
const FORM_TEST = /\bform\s*[!=]==?\s*["'`]|["'`]\s*[!=]==?\s*(?:\w+\??\.)*form\b(?!\??\.)/

function hitsOf(file: string, source: string): readonly string[] {
  if (EXEMPT.has(file)) return []
  return source.split("\n").flatMap((text, i) => (FORM_TEST.test(text) ? [`${file}:${i + 1}: ${text.trim()}`] : []))
}

describe("the translator's knowledge of a form is its FACADE row (T-TRK-54)", () => {
  const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) => /\.[cm]?[jt]sx?$/.test(f)).sort()

  it("scans the whole src, nested directories included, and each exempt file exists", () => {
    for (const file of ["expr.ts", "builders.ts", "stmt.ts", "adapters/json.ts", "model-run.ts", "model-run/library/table.ts", "model-run/expr/lib-call.ts", ...EXEMPT]) expect(files).toContain(file)
  })

  it("no source outside the row table tests a form id", () => {
    expect(files.flatMap((file) => hitsOf(file, readFileSync(join(SRC, file), "utf8")))).toEqual([])
  })

  it("exempts that file and no other", () => {
    expect(files.filter((file) => hitsOf(file, 'if (form === "Map.new") {').length === 0)).toEqual([...EXEMPT].sort())
    expect(EXEMPT.size).toBe(1)
  })

  // Planted lines: the six this task removed, and the spellings next to them.
  it.each([
    'return pure(app(form === "Date.now" ? ident("a") : ident("b")))',
    'if (form === "Array.flat" && receiverType !== null) {',
    'if (form === "Array.concat" && expr.args.some(isTuple)) {',
    'const fn = form === "Map.new" ? annotated : rowFn',
    'if (form !== "Array.filter" && form !== "Array.filter:idx") return undefined',
    'const S = [...M].filter(([, row]) => row.form === "Date.setUTC" || row.form === "Date.setLocal")',
    "if (expr.form == 'Map.new') {",
    'if ("Map.new" === expr.form) {',
    'if ("Map.new" !== form) {',
  ])("is red: %s", (line) => {
    expect(hitsOf("expr.ts", `const before = 1\n${line}\n`)).toEqual([`expr.ts:2: ${line}`])
    for (const file of EXEMPT) expect(hitsOf(file, line)).toEqual([])
  })

  it.each(["if (form === null) return refuse(code)", 'if (FACADE[form].tupleElements === "refused") {', 'if (outcome.form.k === "raw") return e', 'if ("raw" === outcome.form.k) return e'])("leaves alone: %s", (line) => {
    expect(hitsOf("expr.ts", line)).toEqual([])
  })
})
