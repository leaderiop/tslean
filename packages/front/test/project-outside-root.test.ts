import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, join, resolve } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"

import { runExtract } from "../../cli/src/commands/extract.ts"
import { extractTypeValid } from "../../cli/src/pipeline/extract.ts"
import { CODES } from "../src/diagnostics.ts"
import { extractProgram, loaderRefusals } from "../src/extract.ts"
import { ProjectRefusal, withProject } from "../src/project.ts"
import { relativeToRoot, spanOf } from "../src/span.ts"
import type { Node, SourceFile } from "../src/tsapi.ts"

/** T-CHK-12 (C09.10, D-09): a project whose source graph leaves the repository root is REFUSED at load with the
 * located loader code `TSL-E005`, never a `ts-lean internal error:` stack trace. The T-FLOW-15 reviewer reproduced
 * the throw with `include: ["../shared/*.ts"]` and `repoRoot` = the project directory, which is exactly what the CLI
 * does (`repoRoot` = the tsconfig's directory). Four shapes leave the root (an `include` glob, a relative import,
 * a `paths`-mapped import, a `files` entry); the controls show the refusal is about the precondition, not the code. */

const FIXTURES = resolve(import.meta.dirname, "fixtures/project-outside-root")
const HINT_FRAGMENT = "contains every source file"

const tempDirectories: Array<string> = []
afterEach(() => {
  vi.restoreAllMocks()
  for (const directory of tempDirectories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

function temporaryDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "tsl-outside-root-"))
  tempDirectories.push(directory)
  return directory
}

const COMPILER_OPTIONS = {
  strict: true,
  noUncheckedIndexedAccess: true,
  exactOptionalPropertyTypes: true,
  noEmit: true,
  allowImportingTsExtensions: true,
  module: "nodenext",
  moduleResolution: "nodenext",
  target: "es2022",
  skipLibCheck: true,
  types: [],
} as const

function write(path: string, text: string): void {
  mkdirSync(join(path, ".."), { recursive: true })
  writeFileSync(path, text, "utf8")
}

interface Shape {
  readonly name: string
  readonly directory: string
  /** The exact TSL-E005 message the shape must produce. */
  readonly message: string
}

const SHAPES: ReadonlyArray<Shape> = [
  {
    name: "(a) an include glob '../shared/*.ts'",
    directory: "include-glob",
    message:
      "Project source outside the repository root: shared/a.ts (named by the tsconfig include or files); shared/x.ts (named by the tsconfig include or files)",
  },
  {
    name: "(b) a relative import '../shared/x.ts'",
    directory: "relative-import",
    message: "Project source outside the repository root: shared/x.ts (imported by the project)",
  },
  {
    name: "(c) a paths-mapped import '@shared/x.ts'",
    directory: "paths-import",
    message: "Project source outside the repository root: shared/x.ts (imported by the project)",
  },
  {
    name: "(d) a files entry '../shared/a.ts'",
    directory: "files-entry",
    message: "Project source outside the repository root: shared/a.ts (named by the tsconfig include or files)",
  },
]

describe("a project whose sources leave the repository root is refused, not thrown", () => {
  for (const shape of SHAPES) {
    const root = join(FIXTURES, shape.directory)

    describe(shape.name, () => {
      it("withProject returns TSL-E005 located at the tsconfig and names the offending file", () => {
        const errors = withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, (loaded) => loaded.errors)
        expect(errors).toHaveLength(1)
        expect(errors[0]).toMatchObject({
          code: "TSL-E005",
          category: "error",
          message: shape.message,
          span: { file: "tsconfig.json", start: 0, end: 0, line: 1, column: 1 },
        })
        expect(errors[0]?.hint).toContain(HINT_FRAGMENT)
      })

      it("extractProgram resolves with no modules and the located refusal (it does not throw)", async () => {
        const result = await extractProgram("tsconfig.json", { repoRoot: root })
        expect(result.program.modules).toEqual([])
        expect(result.outcomes).toEqual([])
        expect(result.program.diagnostics).toEqual([
          {
            code: "TSL-E005",
            category: "error",
            message: shape.message,
            span: { file: "tsconfig.json", start: 0, end: 0, line: 1, column: 1 },
            hint: CODES["TSL-E005"].hint,
          },
        ])
        expect(loaderRefusals(result)).toEqual(result.program.diagnostics)
        expect(JSON.stringify(result.program)).not.toContain("internal error")
      })

      it("extractTypeValid (the CLI's one extraction) refuses with the located diagnostic", async () => {
        await expect(extractTypeValid("tsconfig.json", root)).rejects.toMatchObject({
          name: "ProjectRefused",
          what: "project refused",
          diagnostics: [{ code: "TSL-E005", message: shape.message, span: { file: "tsconfig.json" } }],
        })
      })

      it("ts-lean extract exits 2 with the located diagnostic, no stack trace, and writes nothing", async () => {
        const out: string[] = []
        const err: string[] = []
        vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => void out.push(args.join(" ")))
        vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => void err.push(args.join(" ")))

        const code = await runExtract(["--project", join(root, "tsconfig.json")])

        expect(code).toBe(2)
        expect(out).toEqual([`tsconfig.json:1:1: TSL-E005 ${shape.message}`])
        expect(err).toEqual(["extract: project refused: 1 error diagnostic(s); nothing written"])
        for (const line of [...out, ...err]) {
          expect(line).not.toContain("internal error")
          expect(line).not.toMatch(/\n\s+at /)
        }
        expect(readdirSync(root)).not.toContain("tsir")
      })

      it("control: the same tsconfig with repoRoot widened to the common parent extracts", async () => {
        const result = await extractProgram(`${shape.directory}/tsconfig.json`, { repoRoot: FIXTURES })
        expect(loaderRefusals(result)).toEqual([])
        expect(result.program.diagnostics).toEqual([])
        const paths = result.program.modules.map((module) => module.path)
        expect(paths).toContain(`${shape.directory}/input.ts`)
        expect(paths.some((path) => path.startsWith("shared/"))).toBe(true)
        const loaded = withProject({ repoRoot: FIXTURES, tsconfig: `${shape.directory}/tsconfig.json` }, (project) => project.errors)
        expect(loaded).toEqual([])
      })
    })
  }

  it("lists every offender sorted, caps the message at five and counts the rest", () => {
    const directory = temporaryDirectory()
    const names = ["a", "b", "c", "d", "e", "f", "g"]
    for (const name of names) write(join(directory, "shared", `${name}.ts`), `export const ${name} = 1\n`)
    write(join(directory, "proj", "input.ts"), "export const own = 1\n")
    write(join(directory, "proj", "tsconfig.json"), JSON.stringify({ compilerOptions: COMPILER_OPTIONS, include: ["input.ts", "../shared/*.ts"] }))

    const errors = withProject({ repoRoot: join(directory, "proj"), tsconfig: "tsconfig.json" }, (loaded) => loaded.errors)

    const via = "(named by the tsconfig include or files)"
    expect(errors.map((error) => error.message)).toEqual([
      `Project source outside the repository root: ${names.slice(0, 5).map((name) => `shared/${name}.ts ${via}`).join("; ")}; and 2 more`,
    ])
  })

  it("names the offenders in sorted order whatever order the tsconfig lists them in", () => {
    const directory = temporaryDirectory()
    for (const name of ["a", "b", "c"]) write(join(directory, "shared", `${name}.ts`), `export const ${name} = 1\n`)
    write(join(directory, "proj", "input.ts"), "export const own = 1\n")
    write(
      join(directory, "proj", "tsconfig.json"),
      JSON.stringify({ compilerOptions: COMPILER_OPTIONS, files: ["../shared/c.ts", "input.ts", "../shared/a.ts", "../shared/b.ts"] }),
    )

    const errors = withProject({ repoRoot: join(directory, "proj"), tsconfig: "tsconfig.json" }, (loaded) => loaded.errors)

    const via = "(named by the tsconfig include or files)"
    expect(errors.map((error) => error.message)).toEqual([
      `Project source outside the repository root: shared/a.ts ${via}; shared/b.ts ${via}; shared/c.ts ${via}`,
    ])
  })

  it("names an offending file that is not under the root's parent with the path from that parent", () => {
    const directory = temporaryDirectory()
    write(join(directory, "other", "deep", "x.ts"), "export const x = 1\n")
    write(join(directory, "work", "proj", "input.ts"), 'import { x } from "../../other/deep/x.ts"\n\nexport const y = x\n')
    write(join(directory, "work", "proj", "tsconfig.json"), JSON.stringify({ compilerOptions: COMPILER_OPTIONS, files: ["input.ts"] }))

    const errors = withProject({ repoRoot: join(directory, "work", "proj"), tsconfig: "tsconfig.json" }, (loaded) => loaded.errors)

    expect(errors.map((error) => error.message)).toEqual([
      "Project source outside the repository root: ../other/deep/x.ts (imported by the project)",
    ])
  })

  it("an ill-typed file outside the root is reported at the tsconfig (its own offsets would point into another file), not thrown", () => {
    const directory = temporaryDirectory()
    write(join(directory, "shared", "bad.ts"), 'export const bad: number = "wrong"\n')
    write(join(directory, "proj", "input.ts"), "export const own = 1\n")
    write(join(directory, "proj", "tsconfig.json"), JSON.stringify({ compilerOptions: COMPILER_OPTIONS, include: ["input.ts", "../shared/*.ts"] }))

    const errors = withProject({ repoRoot: join(directory, "proj"), tsconfig: "tsconfig.json" }, (loaded) => loaded.errors)

    expect(errors.map((error) => [error.code, error.span])).toEqual([
      ["TSL-E005", { file: "tsconfig.json", start: 0, end: 0, line: 1, column: 1 }],
      ["TSL-E001", { file: "tsconfig.json", start: 0, end: 0, line: 1, column: 1 }],
    ])
    expect(errors[1]?.message).toBe(
      "Ill-typed file: TS2322: Type 'string' is not assignable to type 'number'. (in shared/bad.ts, outside the repository root)",
    )
  })

  it("a tsconfig that is itself outside the root is refused TSL-E005 (withProject throws the typed refusal, extractProgram returns it)", async () => {
    const directory = temporaryDirectory()
    write(join(directory, "proj", "input.ts"), "export const own = 1\n")
    write(join(directory, "proj", "tsconfig.json"), JSON.stringify({ compilerOptions: COMPILER_OPTIONS, files: ["input.ts"] }))
    write(join(directory, "root", "keep.txt"), "")
    const repoRoot = join(directory, "root")
    const tsconfig = join(directory, "proj", "tsconfig.json")

    let thrown: unknown
    try {
      withProject({ repoRoot, tsconfig }, () => "unreachable")
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBeInstanceOf(ProjectRefusal)
    expect((thrown as ProjectRefusal).refusal).toMatchObject({
      code: "TSL-E005",
      message: "Project source outside the repository root: the tsconfig proj/tsconfig.json is not under the root",
      span: { file: "tsconfig.json", line: 1, column: 1 },
    })
    expect((thrown as ProjectRefusal).message).not.toContain("internal error")

    const result = await extractProgram(tsconfig, { repoRoot })
    expect(result.program.modules).toEqual([])
    expect(loaderRefusals(result).map((d) => d.code)).toEqual(["TSL-E005"])
  })

  it("a tsconfig TypeScript cannot open is TSL-E003, not an internal error", async () => {
    const directory = temporaryDirectory()
    write(join(directory, "keep.txt"), "")

    const result = await extractProgram("missing.json", { repoRoot: directory })

    expect(result.program.modules).toEqual([])
    expect(result.program.diagnostics).toEqual([
      {
        code: "TSL-E003",
        category: "error",
        message: `Invalid TypeScript project configuration: TypeScript did not open ${basename(directory)}/missing.json`,
        span: { file: "missing.json", start: 0, end: 0, line: 1, column: 1 },
        hint: "Pass an existing, valid tsconfig.json file.",
      },
    ])
    await expect(extractTypeValid("missing.json", directory)).rejects.toMatchObject({
      name: "ProjectRefused",
      diagnostics: [{ code: "TSL-E003" }],
    })
  })
})

describe("controls: files that are outside the root by construction are not project sources", () => {
  it("(f) library .d.ts files, a node_modules dependency inside the root and a hoisted one above it are unaffected", async () => {
    const directory = temporaryDirectory()
    const root = join(directory, "proj")
    write(join(root, "node_modules", "inner-dep", "package.json"), JSON.stringify({ name: "inner-dep", version: "1.0.0", types: "index.d.ts" }))
    write(join(root, "node_modules", "inner-dep", "index.d.ts"), "export declare function inner(n: number): number\n")
    write(join(directory, "node_modules", "hoisted-dep", "package.json"), JSON.stringify({ name: "hoisted-dep", version: "1.0.0", types: "index.d.ts" }))
    write(join(directory, "node_modules", "hoisted-dep", "index.d.ts"), "export declare function hoisted(n: number): number\n")
    write(
      join(root, "input.ts"),
      'import { inner } from "inner-dep"\nimport { hoisted } from "hoisted-dep"\n\nexport function both(n: number): number {\n  return inner(n) + hoisted(n) + [1, 2].length\n}\n',
    )
    write(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: COMPILER_OPTIONS, files: ["input.ts"] }))

    const facts = withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, (loaded) => ({
      errors: loaded.errors,
      sources: loaded.sourceFiles.map((file) => file.fileName),
    }))
    expect(facts.errors).toEqual([])
    expect(facts.sources).toEqual([join(root, "input.ts")])

    const result = await extractProgram("tsconfig.json", { repoRoot: root })
    expect(loaderRefusals(result)).toEqual([])
    expect(result.program.modules.map((module) => module.path)).toEqual(["input.ts"])
  })

  it("a directory symlinked into the root keeps its in-root name (identity is the lexical path, the root is not widened)", async () => {
    const directory = temporaryDirectory()
    write(join(directory, "real", "linked.ts"), "export function id(n: number): number {\n  return n\n}\n")
    const root = join(directory, "proj")
    write(join(root, "input.ts"), "export const own = 1\n")
    symlinkSync(join(directory, "real"), join(root, "shared"))
    write(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: COMPILER_OPTIONS, include: ["input.ts", "shared/*.ts"] }))

    const result = await extractProgram("tsconfig.json", { repoRoot: root })

    // TypeScript names the linked file by the lexical path under the root (it does not resolve the link outside),
    // so the module id is the in-root path and the root is not widened.
    expect(loaderRefusals(result)).toEqual([])
    expect(result.program.modules.map((module) => module.path)).toEqual(["input.ts", "shared/linked.ts"])
  })
})

describe("invariants the refusal makes unreachable (spans)", () => {
  const sourceFileAt = (fileName: string): SourceFile =>
    ({ fileName, getLineAndCharacterOfPosition: () => ({ line: 0, character: 0 }) }) as unknown as SourceFile
  const nodeAt = { getStart: () => 0, end: 1 } as unknown as Node

  it("spanOf throws the internal-error invariant for a file outside the root (the loader refuses such a project first)", () => {
    expect(() => spanOf(nodeAt, sourceFileAt("/work/shared/a.ts"), "/work/proj")).toThrowError(
      "ts-lean internal error: source file is outside repository root: /work/shared/a.ts",
    )
    // A sibling whose name merely starts with the root's name is outside too.
    expect(() => spanOf(nodeAt, sourceFileAt("/work/proj2/a.ts"), "/work/proj")).toThrowError(
      "ts-lean internal error: source file is outside repository root: /work/proj2/a.ts",
    )
  })

  it("spanOf throws the internal-error invariant for a relative name that climbs out of the root", () => {
    expect(() => spanOf(nodeAt, sourceFileAt("../shared/a.ts"), "/work/proj")).toThrowError(
      "ts-lean internal error: source file is not repository-relative: ../shared/a.ts",
    )
    expect(() => spanOf(nodeAt, sourceFileAt(""), "/work/proj")).toThrowError("ts-lean internal error: source file is not repository-relative: ")
  })

  it("spanOf locates a file under the root repository-relatively", () => {
    expect(spanOf(nodeAt, sourceFileAt("/work/proj/src/a.ts"), "/work/proj/")).toEqual({ file: "src/a.ts", start: 0, end: 1, line: 1, column: 1 })
  })

  it("relativeToRoot is the single inside test: lexical, slash-normalised, case-insensitive for drive-letter paths", () => {
    expect(relativeToRoot("/work/proj/src/a.ts", "/work/proj")).toBe("src/a.ts")
    expect(relativeToRoot("/work/proj/src/a.ts", "/work/proj/")).toBe("src/a.ts")
    expect(relativeToRoot("/work/proj", "/work/proj")).toBeUndefined()
    expect(relativeToRoot("/work/shared/a.ts", "/work/proj")).toBeUndefined()
    expect(relativeToRoot("/work/proj2/a.ts", "/work/proj")).toBeUndefined()
    expect(relativeToRoot("C:\\Repo\\Src\\a.ts", "c:/repo")).toBe("Src/a.ts")
    expect(relativeToRoot("C:/Repo/a.ts", "D:/Repo")).toBeUndefined()
    // A POSIX path is case-sensitive.
    expect(relativeToRoot("/Work/proj/a.ts", "/work/proj")).toBeUndefined()
  })
})
