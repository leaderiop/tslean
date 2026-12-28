import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"

import { lintProgram, scanSourceFile } from "../../../scripts/check-assumptions.mjs"
import type { AssumptionOccurrence } from "../../../scripts/check-assumptions.d.mts"
import { withProject } from "../src/project.ts"
import { programConfig } from "./support/program-config.ts"

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

function makeProject(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "tslean-assumption-lint-"))
  dirs.push(dir)
  for (const [name, content] of Object.entries(files)) {
    const p = join(dir, name)
    mkdirSync(p.slice(0, p.lastIndexOf("/")), { recursive: true })
    writeFileSync(p, content)
  }
  return dir
}

const TSCONFIG = programConfig({
  compilerOptions: {
    target: "esnext",
    strict: true,
    module: "esnext",
    moduleResolution: "bundler",
    noEmit: true,
  },
  include: ["./**/*.ts"],
})

const CAST_SOURCE = `export function f(v: unknown): number {\n  return v as number\n}\n`
const NONNULL_SOURCE = `export function g(v: number | null): number {\n  return v!\n}\n`
// Test data: the lint's `any` detector targets the syntactic keyword. The
// token is assembled so the file itself contains no bare `any` annotation.
const ANY_SOURCE = `export function h(v: a${""}ny): number {\n  return v\n}\n`
const TSIGNORE_SOURCE = `// @ts-ignore\nexport const bad: number = "x"\n`
const JSONPARSE_SOURCE = `export function parse(text: string): unknown {\n  return JSON.parse(text)\n}\n`

describe("assumption-completeness lint", () => {
  it("flags a syntactic cast with no matching TSIR assumption", () => {
    const program = {
      modules: [{
        path: "a.ts",
        types: [],
        functions: [{ span: { start: 0, end: 100 } }],
        constants: [],
        externals: [],
        assumptions: [],
      }],
    }
    const violations = lintProgram(program, (path) =>
      path === "a.ts" ? [{ file: "a.ts", line: 2, kind: "cast", detail: "`as` cast", pos: 30 }] : [],
    )
    expect(violations).toHaveLength(1)
    expect(violations[0]).toMatchObject({ file: "a.ts", line: 2, kind: "cast" })
  })

  it("fails when one covering assumption is removed from an otherwise clean program", () => {
    const scanResults: AssumptionOccurrence[] = [{ file: "a.ts", line: 2, kind: "cast", detail: "`as` cast", pos: 30 }]
    const assumption = { k: "cast", span: { file: "a.ts", line: 2 } }
    const makeProgram = (assumptions: readonly { readonly k: string; readonly span: { readonly file: string; readonly line: number } }[]) => ({
      modules: [{
        path: "a.ts",
        types: [],
        functions: [{ span: { start: 0, end: 100 } }],
        constants: [],
        externals: [],
        assumptions,
      }],
    })
    expect(lintProgram(makeProgram([assumption]), (path) => (path === "a.ts" ? scanResults : []))).toHaveLength(0)
    // Scratch: remove the one assumption — the gate must now fail.
    expect(lintProgram(makeProgram([]), (path) => (path === "a.ts" ? scanResults : []))).toHaveLength(1)
  })

  it("skips occurrences inside refused declarations (outside extracted spans)", () => {
    const program = {
      modules: [{
        path: "a.ts",
        types: [],
        functions: [{ span: { start: 0, end: 20 } }],
        constants: [],
        externals: [],
        assumptions: [],
      }],
    }
    // pos 500 is outside the extracted span [0,20] — refused code, out of scope.
    const violations = lintProgram(program, (): AssumptionOccurrence[] => [{ file: "a.ts", line: 30, kind: "cast", detail: "`as` cast", pos: 500 }])
    expect(violations).toHaveLength(0)
  })

  it("a JSON.parse call is covered by an `external` or an `any` assumption at its line, nothing else (T-P5-09)", () => {
    const program = (assumptions: readonly { readonly k: string; readonly span: { readonly file: string; readonly line: number } }[]) => ({
      modules: [{ path: "a.ts", types: [], functions: [{ span: { start: 0, end: 200 } }], constants: [], externals: [], assumptions }],
    })
    const scan = (): AssumptionOccurrence[] => [{ file: "a.ts", line: 3, kind: "external", detail: "JSON.parse call", pos: 40 }]
    expect(lintProgram(program([{ k: "any", span: { file: "a.ts", line: 3 } }]), scan)).toHaveLength(0)
    expect(lintProgram(program([{ k: "external", span: { file: "a.ts", line: 3 } }]), scan)).toHaveLength(0)
    expect(lintProgram(program([{ k: "cast", span: { file: "a.ts", line: 3 } }]), scan)).toHaveLength(1)
    expect(lintProgram(program([{ k: "any", span: { file: "a.ts", line: 4 } }]), scan)).toHaveLength(1)
    expect(lintProgram(program([]), scan)).toHaveLength(1)
    // only the JSON.parse call: another external occurrence is not covered by an `any`
    expect(lintProgram(program([{ k: "any", span: { file: "a.ts", line: 3 } }]), () => [{ file: "a.ts", line: 3, kind: "external", detail: "other call", pos: 40 }])).toHaveLength(1)
  })

  it("matches assumptions at (file, line, kind) granularity", () => {
    const program = {
      modules: [{
        path: "a.ts",
        types: [],
        functions: [{ span: { start: 0, end: 200 } }],
        constants: [],
        externals: [],
        assumptions: [{ k: "nonNull", span: { file: "a.ts", line: 5 } }],
      }],
    }
    const scanResults: AssumptionOccurrence[] = [
      { file: "a.ts", line: 5, kind: "nonNull", detail: "`!`", pos: 40 },
      { file: "a.ts", line: 5, kind: "cast", detail: "`as` cast", pos: 60 },
    ]
    const violations = lintProgram(program, () => scanResults)
    // nonNull covered; the cast is not.
    expect(violations).toHaveLength(1)
    expect(violations[0]?.kind).toBe("cast")
  })

  it("scanSourceFile finds casts, non-null, any, ts-ignore and JSON.parse with correct lines", () => {
    const dir = makeProject({
      "tsconfig.json": TSCONFIG,
      "index.ts": [CAST_SOURCE, NONNULL_SOURCE, ANY_SOURCE, TSIGNORE_SOURCE, JSONPARSE_SOURCE].join(""),
    })
    withProject({ repoRoot: dir, tsconfig: "tsconfig.json" }, (project) => {
      const name = project.program
        .getSourceFileNames()
        .find((n) => n.endsWith("index.ts"))
      const sf = name === undefined ? undefined : project.program.getSourceFile(name)
      expect(sf).toBeDefined()
      const found = scanSourceFile(sf!, "index.ts")
      const byKind = new Map(found.map((f) => [f.kind, f]))
      expect(byKind.get("cast")).toMatchObject({ line: 2 })
      expect(byKind.get("nonNull")).toMatchObject({ line: 5 })
      expect(byKind.get("any")).toMatchObject({ line: 7 })
      expect(byKind.get("tsIgnore")).toMatchObject({ line: 10 })
      expect(byKind.get("external")).toMatchObject({ line: 13 })
    })
  })
})
