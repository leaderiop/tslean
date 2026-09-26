// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { afterEach, describe, expect, it, vi } from "vitest"

import { partitionDiagnostics, withProject } from "../src/project.ts"
import {
  API,
  DiagnosticCategory,
  SyntaxKind,
  type Node,
  type SourceFile,
  type TypeScriptDiagnostic,
} from "../src/tsapi.ts"

const tempDirectories: Array<string> = []

afterEach(() => {
  vi.restoreAllMocks()
  for (const directory of tempDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

function temporaryProject(source: string, compilerOptions: Readonly<Record<string, unknown>>): {
  readonly repoRoot: string
  readonly tsconfig: string
} {
  const repoRoot = mkdtempSync("/tmp/tsl-project-")
  tempDirectories.push(repoRoot)
  mkdirSync(`${repoRoot}/src`)
  writeFileSync(`${repoRoot}/src/input.ts`, source, "utf8")
  const tsconfig = `${repoRoot}/tsconfig.json`
  writeFileSync(
    tsconfig,
    `${JSON.stringify({ compilerOptions, files: ["src/input.ts"] }, null, 2)}\n`,
    "utf8",
  )
  return { repoRoot, tsconfig }
}

function findIdentifier(sourceFile: SourceFile, name: string): Node {
  let result: Node | undefined
  sourceFile.forEachChild(function visit(node) {
    if (result !== undefined) return
    if (node.kind === SyntaxKind.Identifier && node.getText(sourceFile) === name) {
      result = node
      return
    }
    node.forEachChild(visit)
  })
  if (result === undefined) throw new Error(`identifier not found: ${name}`)
  return result
}

describe("TypeScript project loader", () => {
  it("matches the fixture error baseline and excludes library files", () => {
    const repoRoot = repositoryRoot()
    const baseline = JSON.parse(readFileSync(new URL("../../../fixtures/type-baseline.json", import.meta.url), "utf8")) as ReadonlyArray<{
      readonly file: string
      readonly code: string
    }>

    const summary = withProject({ tsconfig: "fixtures/tsconfig.json", repoRoot }, (loaded) => ({
      actualPairs: [...new Set(loaded.errors.map((diagnostic) =>
        `${diagnostic.span.file}:TS${diagnostic.typescriptCode ?? ""}`,
      ))].sort(),
      errorCount: loaded.errors.length,
      errorCodes: loaded.errors.map(({ code }) => code),
      sourceFileNames: loaded.sourceFiles.map(({ fileName }) => fileName),
      strict: loaded.options.strict,
      assumptionIds: loaded.assumptions.map(({ id }) => id),
      timings: loaded.timings,
    }))
    const baselinePairs = baseline.map(({ file, code }) => `${file}:${code}`).sort()

    expect(summary.actualPairs).toEqual(baselinePairs)
    expect(summary.errorCount).toBe(12)
    expect(summary.errorCodes.every((code) => code === "TSL-E001")).toBe(true)
    expect(summary.sourceFileNames.length).toBeGreaterThan(0)
    expect(summary.sourceFileNames.every((fileName) => fileName.includes("/fixtures/apps/"))).toBe(true)
    expect(summary.strict).toBe(true)
    expect(summary.assumptionIds).toEqual([
      "a:compilerOption:noUncheckedIndexedAccess",
      "a:compilerOption:exactOptionalPropertyTypes",
    ])
    expect(summary.timings.programOpenMs).toBeGreaterThanOrEqual(0)
    expect(summary.timings.diagnosticsMs).toBeGreaterThanOrEqual(0)
  })

  it("emits one TSL-E001 refusal for the ill-typed project file", () => {
    const project = temporaryProject('export const value: number = "wrong"\n', {
      strict: true,
      noUncheckedIndexedAccess: true,
      exactOptionalPropertyTypes: true,
      noEmit: true,
      types: [],
    })
    const summary = withProject(project, ({ errors, advisory }) => ({ errors, advisory }))

    expect(summary.errors).toHaveLength(1)
    expect(summary.errors[0]).toMatchObject({
      code: "TSL-E001",
      category: "error",
      typescriptCode: 2322,
      span: { file: "src/input.ts", line: 1 },
    })
    expect(summary.advisory).toEqual([])
  })

  it("refuses a project without strict and records recommended-option assumptions", () => {
    const project = temporaryProject("export const value = 1\n", { noEmit: true, types: [] })
    const summary = withProject(project, ({ errors, assumptions }) => ({ errors, assumptions }))

    expect(summary.errors).toEqual([
      expect.objectContaining({ code: "TSL-E002", span: expect.objectContaining({ file: "tsconfig.json" }) }),
    ])
    expect(summary.assumptions.map(({ id }) => id)).toEqual([
      "a:compilerOption:noUncheckedIndexedAccess",
      "a:compilerOption:exactOptionalPropertyTypes",
    ])
  })

  it("classifies non-error diagnostics as advisory without an API process", () => {
    const suggestion: TypeScriptDiagnostic = {
      pos: 0,
      end: 1,
      code: 377098,
      category: DiagnosticCategory.Suggestion,
      text: "Prefer the Effect Schema number API.",
    }

    expect(partitionDiagnostics([suggestion])).toEqual({ errors: [], advisory: [suggestion] })
  })

  it("keeps checker handles live inside the callback and closes after normal return", () => {
    const close = vi.spyOn(API.prototype, "close")
    const project = temporaryProject("export const value = 1\n", {
      strict: true,
      noUncheckedIndexedAccess: true,
      exactOptionalPropertyTypes: true,
      noEmit: true,
      types: [],
    })

    const flags = withProject(project, ({ checker, sourceFiles }) => {
      const value = findIdentifier(sourceFiles[0]!, "value")
      return checker.getTypeAtLocation(value)?.flags
    })

    expect(flags).toBeTypeOf("number")
    expect(close).toHaveBeenCalledOnce()
  })

  it("closes the API process when the callback throws", () => {
    const close = vi.spyOn(API.prototype, "close")
    const project = temporaryProject("export const value = 1\n", {
      strict: true,
      noUncheckedIndexedAccess: true,
      exactOptionalPropertyTypes: true,
      noEmit: true,
      types: [],
    })
    const expected = new Error("callback failed")

    expect(() => withProject(project, () => { throw expected })).toThrow(expected)
    expect(close).toHaveBeenCalledOnce()
  })
})
