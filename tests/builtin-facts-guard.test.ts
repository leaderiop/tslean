import { readFileSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

/* T-TRK-51 (C03.1, D-03): a fact about a call form lives on its row in `packages/tsir/src/builtins/`, and a consumer reads
 * it through the row. A set of form ids, or a branch on one id, is such a fact kept elsewhere: every new form of its kind
 * would edit the consumer too. This is a text scan of `packages/<pkg>/src`, line by line, comments included. */

const REPO = resolve(import.meta.dirname, "..")

/** The catalogue, the one home of the facts. */
const CATALOGUE = "packages/tsir/src/builtins/"

const PATTERNS = {
  "a set of form ids": /Set<\s*FormId\s*>/,
  "a branch on one form id": /\bform\??\.id\s*[!=]==?(?!=)|[!=]==?\s*(?:\w+\??\.)*form\??\.id\b/,
} as const satisfies Record<string, RegExp>
type Pattern = keyof typeof PATTERNS

/** The sets that are left, each with the task that deletes it. Each entry must still match a line (no stale exemption). */
const PENDING: readonly { readonly file: string; readonly text: string; readonly task: string }[] = [
  { file: "packages/front/src/lower/unknown-uses.ts", text: "const INSPECTING_FORMS:", task: "T-TRK-52" },
  { file: "packages/front/src/lower/unknown-uses.ts", text: "const PASSTHROUGH_FORMS:", task: "T-TRK-52" },
]

interface Hit {
  readonly file: string
  readonly line: number
  readonly pattern: Pattern
  readonly text: string
}

function hitsOf(file: string, source: string): readonly Hit[] {
  if (file.startsWith(CATALOGUE)) return []
  return source.split("\n").flatMap((text, i) =>
    (Object.keys(PATTERNS) as Pattern[]).filter((p) => PATTERNS[p].test(text)).map((pattern) => ({ file, line: i + 1, pattern, text: text.trim() })))
}

const pending = (hit: Hit): boolean => PENDING.some((p) => p.file === hit.file && hit.text.startsWith(p.text))

function sources(): readonly string[] {
  const roots = readdirSync(join(REPO, "packages"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => `packages/${e.name}/src`)
  return roots.flatMap((root) => {
    try {
      return readdirSync(join(REPO, root), { recursive: true, encoding: "utf8" }).filter((f) => /\.[cm]?[jt]sx?$/.test(f)).map((f) => `${root}/${f}`)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return [] // a directory of packages/ without a src/
      throw e
    }
  }).sort()
}

describe("the facts of a call form live on its catalogue row (T-TRK-51)", () => {
  const files = sources()
  const hits = files.flatMap((file) => hitsOf(file, readFileSync(join(REPO, file), "utf8")))

  it("scans every package's src, nested directories included", () => {
    for (const file of ["packages/front/src/lower/expr.ts", "packages/front/src/ownership/exact.ts", "packages/translate/src/facade.ts", "packages/smt/src/encode.ts", "packages/drt/src/run.ts", "packages/cli/src/commands/verify.ts", "packages/tsir/src/schema.ts"]) {
      expect(files).toContain(file)
    }
  })

  it("no source outside the catalogue keeps a set of form ids or branches on one", () => {
    expect(hits.filter((h) => !pending(h)).map((h) => `${h.file}:${h.line}: ${h.pattern}: ${h.text}`)).toEqual([])
  })

  it("every pending exemption still names exactly one line", () => {
    for (const p of PENDING) expect(hits.filter((h) => h.file === p.file && h.text.startsWith(p.text)).length, `${p.file}: ${p.text} (${p.task})`).toBe(1)
  })

  // Planted lines: what this task removed, and the spellings next to them.
  const planted: readonly (readonly [Pattern, string])[] = [
    ["a set of form ids", "const RECORD_OBJECT_FORMS: ReadonlySet<FormId> = RECORDS"],
    ["a set of form ids", 'const RECORD_OBJECT_FORMS = new Set<FormId>(["Object.entries:record"])'],
    ["a branch on one form id", 'if (selected.form.id === "Array.isArray") {'],
    ["a branch on one form id", 'if (selected.form.id !== "Array.isArray") return undefined'],
    ["a branch on one form id", 'if (selected?.form?.id === "Array.isArray") {'],
    ["a branch on one form id", 'if ("Array.isArray" === selected.form.id) {'],
  ]
  it.each(planted)("%s is red: %s", (pattern, line) => {
    const found = hitsOf("packages/front/src/lower/planted.ts", `const before = 1\n${line}\n`)
    expect(found.map((h) => [h.pattern, h.line])).toEqual([[pattern, 2]])
    expect(found.some(pending)).toBe(false)
  })

  it("plants a line for every pattern", () => {
    expect([...new Set(planted.map(([p]) => p))].sort()).toEqual(Object.keys(PATTERNS).sort())
  })

  it("an exemption holds in its own file only, and the catalogue is not scanned", () => {
    const line = "const INSPECTING_FORMS: ReadonlySet<FormId> = new Set<FormId>(["
    expect(hitsOf("packages/front/src/lower/unknown-uses.ts", line).map(pending)).toEqual([true])
    expect(hitsOf("packages/front/src/lower/expr.ts", line).map(pending)).toEqual([false])
    expect(hitsOf("packages/tsir/src/builtins/forms.ts", line)).toEqual([])
  })

  it("leaves a read through the row alone", () => {
    for (const line of ["if (selected.form.typeTest !== undefined) {", "arms.push({ member, form: selected.form.id })", "const position = formById(form.id as FormId).callback?.arg", "const ids = new Set<string>()"]) {
      expect(hitsOf("packages/front/src/lower/planted.ts", line)).toEqual([])
    }
  })
})
