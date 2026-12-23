import { readFileSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

/* T-TRK-48 (C11.3, C11.5; D-09 Verification, D-10): `packages/tsir/src/decls.ts` is the only declaration lens. A second
 * `recordOf`, a second lookup of an id in a `DeclTable` or a second alias walk differs from the lens on an alias chain
 * or an alias cycle, and nothing else in `pnpm check` notices a new copy. This is a text scan of `packages/<pkg>/src`,
 * line by line, comments included. */

const REPO = resolve(import.meta.dirname, "..")
const LENS = "packages/tsir/src/decls.ts"

const PATTERNS = {
  "a lens function defined again": /\b(?:function|const|let)\s+(?:unaliased|recordOf|recordsOf|resolveDecl|resolveAlias|resolveType|fieldValueType)\b/,
  "a hand lookup in a DeclTable": /["'`]resolve["'`]\s+in\b/,
} as const satisfies Record<string, RegExp>
type Pattern = keyof typeof PATTERNS

interface Hit {
  readonly file: string
  readonly line: number
  readonly pattern: Pattern
  readonly text: string
}

function hitsOf(file: string, source: string): readonly Hit[] {
  return source.split("\n").flatMap((text, i) =>
    (Object.keys(PATTERNS) as Pattern[]).filter((p) => PATTERNS[p].test(text)).map((pattern) => ({ file, line: i + 1, pattern, text: text.trim() })))
}

function sources(): readonly string[] {
  return readdirSync(join(REPO, "packages"), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .flatMap((e) => {
      const root = `packages/${e.name}/src`
      try {
        return readdirSync(join(REPO, root), { recursive: true, encoding: "utf8" }).filter((f) => /\.[cm]?[jt]sx?$/.test(f)).map((f) => `${root}/${f}`)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return [] // a directory of packages/ without a src/
        throw error
      }
    })
    .sort()
}

describe("decls.ts is the only declaration lens (T-TRK-48)", () => {
  const files = sources()
  const hits = files.flatMap((file) => hitsOf(file, readFileSync(join(REPO, file), "utf8")))

  it("scans every package's src, nested directories included", () => {
    for (const file of [LENS, "packages/tsir/src/builtins/forms.ts", "packages/translate/src/effect.ts", "packages/front/src/unknown-holders.ts", "packages/front/src/lower/expr.ts", "packages/front/src/lower/unknown-uses.ts", "packages/front/src/ownership/exact.ts", "packages/cli/src/commands/verify.ts", "packages/drt/src/run.ts", "packages/smt/src/index.ts"]) {
      expect(files).toContain(file)
    }
  })

  it("no other source defines a lens function or looks an id up in a DeclTable by hand", () => {
    expect(hits.filter((h) => h.file !== LENS).map((h) => `${h.file}:${h.line}: ${h.pattern}: ${h.text}`)).toEqual([])
  })

  it("the lens itself matches: its five functions and its one lookup", () => {
    const own = hits.filter((h) => h.file === LENS)
    expect(own.filter((h) => h.pattern === "a lens function defined again").map((h) => /(?:function|const)\s+(\w+)/.exec(h.text)?.[1]).sort()).toEqual(["fieldValueType", "recordOf", "recordsOf", "resolveDecl", "unaliased"])
    expect(own.filter((h) => h.pattern === "a hand lookup in a DeclTable")).toHaveLength(1)
  })

  // Planted lines: the copies this task removed, and the spellings next to them.
  const planted: readonly (readonly [Pattern, string])[] = [
    ["a lens function defined again", "function recordOf(type: TsirType, ctx: DeclarationScope): RecordDecl | undefined {"],
    ["a lens function defined again", "const resolveDecl = (decls: DeclTable, id: string): TsirTypeDecl | undefined =>"],
    ["a lens function defined again", "export function unaliased(type: TsirType): TsirType {"],
    ["a lens function defined again", "export const recordsOf = (type: TsirType) => []"],
    ["a lens function defined again", "  const resolveAlias = (type: TsirType): TsirType => type"],
    ["a lens function defined again", "function resolveType(type: TsirType): TsirType {"],
    ["a lens function defined again", "function fieldValueType(field: TsirField): TsirType {"],
    ["a hand lookup in a DeclTable", '  const declOf = (id: string) => ("resolve" in decls ? decls.resolve(id) : decls.get(id))'],
    ["a hand lookup in a DeclTable", "const decl = 'resolve' in w.decls ? w.decls.resolve(id) : w.decls.get(id)"],
  ]
  it.each(planted)("%s is red: %s", (pattern, line) => {
    expect(hitsOf("packages/front/src/planted.ts", `const before = 1\n${line}\n`).map((h) => [h.pattern, h.line])).toEqual([[pattern, 2]])
  })

  it("leaves the callers and the names next to the lens's alone", () => {
    for (const line of ["const record = recordOf(type, decls)", 'import { recordOf, unaliased } from "@ts-lean/tsir"', "export function typeResolverOf(ctx: LowerContext): TypeResolver {", "const decl = typeTable(decls).decl(id)", "const recordOfThis = 1"]) {
      expect(hitsOf("packages/front/src/planted.ts", line)).toEqual([])
    }
  })
})
