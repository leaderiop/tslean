import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { afterEach, describe, expect, it, vi } from "vitest"

import { STRICT_FAMILY_FLAGS, partitionDiagnostics, withProject } from "../src/project.ts"
import { API } from "typescript/unstable/sync"
import {
  DiagnosticCategory,
  SyntaxKind,
  type Node,
  type SourceFile,
  type TypeScriptDiagnostic,
} from "../src/tsapi.ts"
import { programConfig } from "./support/program-config.ts"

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
    `${programConfig({ compilerOptions, files: ["src/input.ts"] })}\n`,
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
      loadedKeys: Object.keys(loaded).sort(),
      timings: loaded.timings,
    }))
    const baselinePairs = baseline.map(({ file, code }) => `${file}:${code}`).sort()

    expect(summary.actualPairs).toEqual(baselinePairs)
    expect(summary.errorCount).toBe(0)
    expect(summary.errorCodes).toEqual([])
    expect(summary.sourceFileNames.length).toBeGreaterThan(0)
    expect(summary.sourceFileNames.every((fileName) => fileName.includes("/fixtures/apps/"))).toBe(true)
    expect(summary.strict).toBe(true)
    // ADR-EL-006 clause (e), T-P6-27: the fixtures run with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`
    // off, and the loader records no assumption for it (the constructs those flags weaken are lowered or refused per site).
    expect(summary.loadedKeys).not.toContain("assumptions")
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

  it("refuses a project without strict, and records no compiler-option assumption", () => {
    const project = temporaryProject("export const value = 1\n", { noEmit: true, types: [] })
    const summary = withProject(project, (loaded) => ({ errors: loaded.errors, keys: Object.keys(loaded) }))

    expect(summary.errors).toEqual([
      expect.objectContaining({ code: "TSL-E002", span: expect.objectContaining({ file: "tsconfig.json" }) }),
    ])
    // ADR-EL-006 clause (e), T-P6-27: `noUncheckedIndexedAccess` / `exactOptionalPropertyTypes` off is not an assumption.
    expect(summary.keys).not.toContain("assumptions")
  })

  // ADR-EL-006 clause (a), T-P6-26: `strict: true` is not enough; every flag `strict` turns on must stay on.
  // The membership pin is the one place the family is restated: dropping a flag from the gate's constant fails here.
  it("lists the TypeScript strict family, sorted", () => {
    expect([...STRICT_FAMILY_FLAGS]).toEqual([
      "alwaysStrict",
      "noImplicitAny",
      "noImplicitThis",
      "strictBindCallApply",
      "strictBuiltinIteratorReturn",
      "strictFunctionTypes",
      "strictNullChecks",
      "strictPropertyInitialization",
      "useUnknownInCatchVariables",
    ])
  })

  it.each([...STRICT_FAMILY_FLAGS])("refuses %s turned off under strict: true with TSL-E002 naming it", (flag) => {
    const project = temporaryProject("export const value = 1\n", { strict: true, [flag]: false, noEmit: true, types: [] })
    const errors = withProject(project, ({ errors }) => errors)

    const strictErrors = errors.filter(({ code }) => code === "TSL-E002")
    expect(strictErrors).toEqual([
      expect.objectContaining({
        code: "TSL-E002",
        category: "error",
        message: `Required compiler option disabled: ${flag} is turned off, but ts-lean requires every option strict enables.`,
        span: expect.objectContaining({ file: "tsconfig.json", line: 1, column: 1 }),
        hint: `Remove "${flag}": false from tsconfig.json (strict enables it).`,
      }),
    ])
    // TypeScript 7 itself rejects `alwaysStrict: false` (TS5108); the gate names it anyway.
    expect(errors.filter(({ code }) => code !== "TSL-E002").map(({ typescriptCode }) => typescriptCode))
      .toEqual(flag === "alwaysStrict" ? [5108] : [])
  })

  it("accepts strict: true with every strict-family flag unset or explicitly on", () => {
    const unset = temporaryProject("export const value = 1\n", { strict: true, noEmit: true, types: [] })
    const on = temporaryProject("export const value = 1\n", {
      strict: true,
      ...Object.fromEntries(STRICT_FAMILY_FLAGS.filter((flag) => flag !== "alwaysStrict").map((flag) => [flag, true])),
      noEmit: true,
      types: [],
    })

    expect(withProject(unset, ({ errors }) => errors)).toEqual([])
    expect(withProject(on, ({ errors }) => errors)).toEqual([])
  })

  it("names every strict-family flag turned off, one TSL-E002 each, in the family's sorted order", () => {
    const project = temporaryProject("export const value = 1\n", {
      strict: true,
      useUnknownInCatchVariables: false,
      noImplicitAny: false,
      noEmit: true,
      types: [],
    })
    const errors = withProject(project, ({ errors }) => errors)

    expect(errors.map(({ code, message }) => [code, message.split(":")[1]?.trim().split(" ")[0]])).toEqual([
      ["TSL-E002", "noImplicitAny"],
      ["TSL-E002", "useUnknownInCatchVariables"],
    ])
  })

  it("keeps the single strict message when strict itself is off, whatever the family flags say", () => {
    const project = temporaryProject("export const value = 1\n", {
      strict: false,
      strictNullChecks: true,
      noImplicitAny: false,
      noEmit: true,
      types: [],
    })
    const errors = withProject(project, ({ errors }) => errors)

    expect(errors).toEqual([
      expect.objectContaining({ code: "TSL-E002", message: "Required compiler option missing: strict must be enabled." }),
    ])
  })

  // The P6 judge-panel probe (.tmp/p6dec/sncexp): before T-P6-26 this project extracted ("1 declarations,
  // 1 extracted", a `null` branch under a `num` result) and only the translator's TSL-E512 caught it.
  it("refuses the strictNullChecks: false repro at the project gate", () => {
    const repoRoot = repositoryRoot()
    const errors = withProject(
      { tsconfig: "packages/front/test/fixtures/strict-family/repro/tsconfig.json", repoRoot },
      ({ errors }) => errors,
    )

    expect(errors).toEqual([
      expect.objectContaining({
        code: "TSL-E002",
        message: expect.stringContaining("strictNullChecks"),
        span: expect.objectContaining({ file: "packages/front/test/fixtures/strict-family/repro/tsconfig.json" }),
      }),
    ])
  })

  // ADR-EL-006 clause (b), T-P6-04: `allowJs` without `checkJs` is refused like a strict-family flag that is off.
  it.each([
    ["allowJs on, checkJs unset", { allowJs: true }, ["TSL-E007"]],
    ["allowJs on, checkJs off", { allowJs: true, checkJs: false }, ["TSL-E007"]],
    ["allowJs on, checkJs on", { allowJs: true, checkJs: true }, []],
    ["allowJs off, checkJs off", { allowJs: false, checkJs: false }, []],
    ["allowJs unset", {}, []],
  ] as const)("refuses JavaScript sources the checker does not check (TSL-E007): %s", (_label, javaScript, codes) => {
    const project = temporaryProject("export const value = 1\n", { strict: true, noEmit: true, types: [], ...javaScript })
    const errors = withProject(project, ({ errors }) => errors)

    expect(errors.map(({ code }) => code)).toEqual(codes)
    for (const error of errors) expect(error.span).toEqual(expect.objectContaining({ file: "tsconfig.json", line: 1, column: 1 }))
  })

  it("reports TSL-E007 after the strict-family refusals, each on its own", () => {
    const project = temporaryProject("export const value = 1\n", { strict: true, noImplicitAny: false, allowJs: true, noEmit: true, types: [] })
    const errors = withProject(project, ({ errors }) => errors)

    expect(errors.map(({ code }) => code)).toEqual(["TSL-E002", "TSL-E007"])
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

    const facts = withProject(project, ({ adapter, sourceFiles }) => {
      const value = findIdentifier(sourceFiles[0]!, "value")
      const type = adapter.typeAt(value)
      return type === undefined ? undefined : adapter.typeFacts(type)
    })

    expect(facts?.has("numberLike")).toBe(true)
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
