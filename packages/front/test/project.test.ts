import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ProjectRefusal, STRICT_FAMILY_FLAGS, partitionDiagnostics, withProject } from "../src/project.ts"
import { API } from "typescript/unstable/sync"
import {
  CheckerEndedError,
  DiagnosticCategory,
  SyntaxKind,
  probeNativeReads,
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

/** `extended`: the options of the files that the tsconfig extends, each by the one before it. */
function temporaryProject(source: string, compilerOptions: Readonly<Record<string, unknown>>, extended: ReadonlyArray<Readonly<Record<string, unknown>>> = []): {
  readonly repoRoot: string
  readonly tsconfig: string
} {
  const repoRoot = mkdtempSync("/tmp/tsl-project-")
  tempDirectories.push(repoRoot)
  mkdirSync(`${repoRoot}/src`)
  writeFileSync(`${repoRoot}/src/input.ts`, source, "utf8")
  const above = (i: number) => (i < extended.length ? { extends: `./base${i}.json` } : {})
  extended.forEach((options, i) => writeFileSync(`${repoRoot}/base${i}.json`, programConfig({ ...above(i + 1), compilerOptions: options })))
  const tsconfig = `${repoRoot}/tsconfig.json`
  writeFileSync(
    tsconfig,
    `${programConfig({ ...above(0), compilerOptions, files: ["src/input.ts"] })}\n`,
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

  describe("a listed file without an ending (T-P6-553)", () => {
    const SOURCE = "export const b = 1\n"
    /** What the project is refused for as it is opened, else its files and the codes of its errors. */
    const opened = (files: Readonly<Record<string, string>>, config: Readonly<Record<string, unknown>> = { files: ["src/input.ts", "b"] }, options: Readonly<Record<string, unknown>> = {}) => {
      const { repoRoot, tsconfig } = temporaryProject("export const a = 1\n", {})
      const compilerOptions = { strict: true, noEmit: true, types: [], module: "esnext", moduleResolution: "bundler", ...options }
      writeFileSync(tsconfig, programConfig({ compilerOptions, ...config }))
      for (const [name, text] of Object.entries(files)) name.endsWith("/") ? mkdirSync(`${repoRoot}/${name}`) : writeFileSync(`${repoRoot}/${name}`, text)
      const short = (name: string) => name.slice(repoRoot.length + 1)
      try {
        return withProject({ repoRoot, tsconfig: "tsconfig.json" }, (loaded) => ({
          files: loaded.sourceFiles.map((file) => short(file.fileName)).sort(),
          errors: loaded.errors.map((error) => `${error.code}${error.typescriptCode === undefined ? "" : ` TS${error.typescriptCode}`}`),
        }))
      } catch (error) {
        if (!(error instanceof ProjectRefusal)) throw error
        const { code, message, span } = error.refusal
        return `${code} ${span.file}: ${/it lists (\S+), a file whose name has no ending/.exec(message)?.[1]}`
      }
    }

    it("is refused by its name, before TypeScript reads it", () => {
      const refusal = "TSL-E003 tsconfig.json: b"
      expect(opened({ b: SOURCE })).toBe(refusal)
      expect(opened({ b: SOURCE, "base.json": JSON.stringify({ files: ["src/input.ts", "b"] }) }, { extends: "./base.json" })).toBe(refusal)
      expect(opened({ b: SOURCE }, undefined, { allowJs: true })).toBe(refusal)
      // Files beside it that TypeScript does not take for it.
      expect(opened({ b: SOURCE, "b.mts": SOURCE, "b.js": SOURCE, "b.json": "{}" })).toBe(refusal)
      expect(opened({ b: SOURCE, "b.ts/": "", "b.d.ts/": "" })).toBe(refusal)
      expect(opened({ b: SOURCE, "src/b": SOURCE }, { files: ["src/input.ts", "src/b"] })).toBe("TSL-E003 tsconfig.json: src/b")
    })

    it("is refused in a project with references, and does no harm in the list of a referenced one, which TypeScript does not read", () => {
      const library = { "lib/": "", "lib/tsconfig.json": programConfig({ compilerOptions: { strict: true, composite: true, types: [], module: "esnext", moduleResolution: "bundler" }, files: ["x.ts", "b"] }), "lib/x.ts": "export const x = 1\n", "lib/b": SOURCE }
      const references = [{ path: "./lib" }]
      expect(opened({ ...library, b: SOURCE }, { files: ["src/input.ts", "b"], references })).toBe("TSL-E003 tsconfig.json: b")
      expect(opened({ ...library, "a.ts": 'import { x } from "./lib/x"\nexport const a: number = x\n' }, { files: ["a.ts"], references })).toEqual({ files: ["a.ts", "lib/x.ts"], errors: [] })
    })

    it("is never accepted where TypeScript panics on the question, and any other project opens as without it", () => {
      const lost = (files: Readonly<Record<string, string>>, config?: Readonly<Record<string, unknown>>) => {
        let reads = 0
        probeNativeReads(() => {
          if (reads++ === 0) throw new Error("injected checker panic")
        })
        try {
          return opened(files, config)
        } finally {
          probeNativeReads(undefined)
          expect(reads).toBeGreaterThan(0)
        }
      }
      // TypeScript is then asked to open it, and its process ends (microsoft/typescript-go#4609): no program comes back (T-P6-578).
      expect(() => lost({ b: SOURCE })).toThrow(CheckerEndedError)
      expect(lost({ "b.ts": SOURCE })).toEqual({ files: ["b.ts", "src/input.ts"], errors: [] })
      expect(lost({ b: SOURCE }, { files: ["src/input.ts"] })).toEqual({ files: ["src/input.ts"], errors: [] })
    })

    it("stands for the file with an ending beside it", () => {
      for (const ending of [".ts", ".tsx"]) expect(opened({ b: SOURCE, [`b${ending}`]: SOURCE }, undefined, { jsx: "preserve" })).toEqual({ files: [`b${ending}`, "src/input.ts"], errors: [] })
      expect(opened({ b: SOURCE, "b.d.ts": "export declare const b: number\n" })).toEqual({ files: ["b.d.ts", "src/input.ts"], errors: [] })
      for (const ending of [".js", ".jsx"]) expect(opened({ b: SOURCE, [`b${ending}`]: SOURCE }, undefined, { checkJs: true, jsx: "preserve" })).toEqual({ files: [`b${ending}`, "src/input.ts"], errors: [] })
      expect(opened({ "b.ts": SOURCE })).toEqual({ files: ["b.ts", "src/input.ts"], errors: [] })
    })

    it("keeps the refusal of TypeScript where there is no such file, or a folder, and is not read where nothing lists it", () => {
      const missing = opened({})
      expect(missing).toMatchObject({ errors: expect.arrayContaining(["TSL-E001 TS6231"]) })
      mkdirSync(`${tempDirectories.at(-1)}/b`)
      const root = tempDirectories.at(-1)!
      expect(withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, (loaded) => loaded.errors.map((error) => error.typescriptCode))).toContain(6231)
      expect(opened({ b: SOURCE }, { include: ["**/*"] })).toEqual({ files: ["src/input.ts"], errors: [] })
    })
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

  // T-P6-541: the checker is off for every file, so `const n: number = "x" as string` was extracted as a number.
  it.each([
    ["in the tsconfig", { noCheck: true }, []],
    ["through extends", {}, [{ noCheck: true }]],
    ["through two extends", {}, [{}, { noCheck: true }]],
  ])("refuses noCheck %s with TSL-E002", (_title, own, files) => {
    const project = temporaryProject('export const n: number = "x" as string\n', { strict: true, noEmit: true, types: [], ...own }, files)
    expect(withProject(project, ({ errors }) => errors)).toEqual([{
      code: "TSL-E002",
      category: "error",
      message: "Required compiler option disabled: noCheck is on, so the checker reports no type error in any file and its types are not evidence.",
      span: { file: "tsconfig.json", start: 0, end: 0, line: 1, column: 1 },
      hint: 'Remove "noCheck": true from tsconfig.json, and from what it extends, and fix what the checker reports.',
    }])
  })

  it("admits noCheck that is off, also over an extended one that is on, and names it after the strict family", () => {
    const base = [{ noCheck: true }]
    const codes = (source: string, options: Readonly<Record<string, unknown>>, files: ReadonlyArray<Readonly<Record<string, unknown>>> = []) =>
      withProject(temporaryProject(source, { strict: true, noEmit: true, types: [], ...options }, files), ({ errors }) => errors.map(({ code, message }) => `${code} ${/noCheck|noImplicitAny|TS\d+/.exec(message)?.[0]}`))
    expect(codes("export const n = 1\n", { noCheck: false })).toEqual([])
    expect(codes('export const n: number = "x" as string\n', { noCheck: false }, base)).toEqual(["TSL-E001 TS2322"])
    expect(codes("export const n = 1\n", { noImplicitAny: false }, base)).toEqual(["TSL-E002 noImplicitAny", "TSL-E002 noCheck"])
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
