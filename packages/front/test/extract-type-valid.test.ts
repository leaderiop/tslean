import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"

import { assertTypeValid, extractProgram, extractTypeValid, ProjectErrors } from "../src/index.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-PIPE-07 (C07.11, D-07): `extractProgram` lowers a project whatever its diagnostics are; `extractTypeValid` is the
 * door that refuses an ill-typed project (ADR-EL-006, INV-EL-010: `TSL-E001` for an error-category TypeScript
 * diagnostic, `TSL-E002` without `strict`, `TSL-E005` for a source outside the root) BEFORE anything is lowered, and
 * returns exactly what `extractProgram` returns for a type-valid one. The CLI's `pipeline/extract.ts` wraps it. */

const tempDirectories: string[] = []
afterEach(() => {
  for (const directory of tempDirectories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

const STRICT = { target: "esnext", strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }

function project(source: string, compilerOptions: Record<string, unknown> = STRICT): string {
  const directory = mkdtempSync(join(tmpdir(), "tsl-extract-type-valid-"))
  tempDirectories.push(directory)
  writeFileSync(join(directory, "tsconfig.json"), programConfig({ compilerOptions, include: ["./**/*.ts"] }))
  writeFileSync(join(directory, "index.ts"), source)
  return directory
}

const ILL_TYPED = "export function f(x: number): number { return x + 1 }\nexport function g(): string { return 42 }\n"
const WELL_TYPED = "export function f(x: number): number { return x + 1 }\nexport const answer: number = f(41)\n"

describe("extractTypeValid refuses an ill-typed project before lowering anything", () => {
  it("TSL-E001: the error-category TypeScript diagnostic is a ProjectErrors, located", async () => {
    const dir = project(ILL_TYPED)
    const error = await extractTypeValid("tsconfig.json", { repoRoot: dir }).then(
      () => undefined,
      (e: unknown) => e,
    )
    expect(error).toBeInstanceOf(ProjectErrors)
    const errors = (error as ProjectErrors).errors
    expect(errors).toEqual([expect.objectContaining({ code: "TSL-E001", span: expect.objectContaining({ file: "index.ts", line: 2 }) })])
    expect(errors[0]!.message).toContain("TS2322")
    expect((error as Error).message).toMatch(/^project refused: index\.ts:2:\d+: TSL-E001 /)
  })

  it("control: the untyped door lowers the same project (the refusal is the door's, not the fixture's)", async () => {
    const dir = project(ILL_TYPED)
    const result = await extractProgram("tsconfig.json", { repoRoot: dir })
    expect(result.program.modules.map((m) => m.path)).toEqual(["index.ts"])
    expect(result.outcomes.length).toBeGreaterThan(0)
  })

  it("the caller's onLoaded runs after the check: not at all for an ill-typed project, once for a well-typed one", async () => {
    const seen = vi.fn()
    await expect(extractTypeValid("tsconfig.json", { repoRoot: project(ILL_TYPED), onLoaded: seen })).rejects.toBeInstanceOf(ProjectErrors)
    expect(seen).not.toHaveBeenCalled()
    await extractTypeValid("tsconfig.json", { repoRoot: project(WELL_TYPED), onLoaded: seen })
    expect(seen).toHaveBeenCalledTimes(1)
  })

  it("TSL-E002: a project without strict is refused", async () => {
    const dir = project(WELL_TYPED, { noEmit: true, types: [], target: "esnext", module: "esnext", moduleResolution: "bundler" })
    const error = await extractTypeValid("tsconfig.json", { repoRoot: dir }).then(
      () => undefined,
      (e: unknown) => e,
    )
    expect(error).toBeInstanceOf(ProjectErrors)
    expect((error as ProjectErrors).errors).toEqual([expect.objectContaining({ code: "TSL-E002", span: expect.objectContaining({ file: "tsconfig.json" }) })])
  })

  it("TSL-E005: a source outside the repository root is a ProjectErrors, not a program with no modules", async () => {
    const fixtures = resolve(import.meta.dirname, "fixtures/project-outside-root")
    // control: the untyped door returns the refusal as an empty program with the located diagnostic
    const untyped = await extractProgram("tsconfig.json", { repoRoot: join(fixtures, "include-glob") })
    expect(untyped.program.modules).toEqual([])
    expect(untyped.program.diagnostics.map((d) => d.code)).toContain("TSL-E005")
    const error = await extractTypeValid("tsconfig.json", { repoRoot: join(fixtures, "include-glob") }).then(
      () => undefined,
      (e: unknown) => e,
    )
    expect(error).toBeInstanceOf(ProjectErrors)
    expect((error as ProjectErrors).errors.map((e) => e.code)).toEqual(["TSL-E005"])
  })

  it("TSL-E003: a project the loader could not open is a ProjectErrors, not a program with no modules", async () => {
    const dir = project(WELL_TYPED)
    // control: the untyped door resolves with an empty program and the located refusal
    const untyped = await extractProgram("missing/tsconfig.json", { repoRoot: dir })
    expect(untyped.program.modules).toEqual([])
    expect(untyped.program.diagnostics.map((d) => d.code)).toEqual(["TSL-E003"])
    const error = await extractTypeValid("missing/tsconfig.json", { repoRoot: dir }).then(
      () => undefined,
      (e: unknown) => e,
    )
    expect(error).toBeInstanceOf(ProjectErrors)
    expect((error as ProjectErrors).errors.map((e) => e.code)).toEqual(["TSL-E003"])
  })

  it("assertTypeValid is the same check as an onLoaded observer of the internal door", async () => {
    await expect(extractProgram("tsconfig.json", { repoRoot: project(ILL_TYPED), onLoaded: assertTypeValid })).rejects.toBeInstanceOf(ProjectErrors)
    await expect(extractProgram("tsconfig.json", { repoRoot: project(WELL_TYPED), onLoaded: assertTypeValid })).resolves.toBeDefined()
  })
})

describe("extractTypeValid on a type-valid project is extractProgram", () => {
  it("returns a result deep-equal to extractProgram's", async () => {
    const dir = project(WELL_TYPED)
    const typed = await extractTypeValid("tsconfig.json", { repoRoot: dir })
    const untyped = await extractProgram("tsconfig.json", { repoRoot: dir })
    expect(typed).toEqual(untyped)
    expect(typed.outcomes.map((o) => o.status)).toContain("extracted")
  })

  it("passes the census options through (onlyModule restricts lowering to one module)", async () => {
    const dir = project(WELL_TYPED)
    mkdirSync(join(dir, "other"))
    writeFileSync(join(dir, "other", "g.ts"), "export const g: number = 1\n")
    const only = await extractTypeValid("tsconfig.json", { repoRoot: dir, onlyModule: "other/g.ts" })
    expect(only.program.modules.map((m) => m.path)).toEqual(["other/g.ts"])
  })
})
