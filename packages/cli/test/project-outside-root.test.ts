import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, join, resolve } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"

import { runExtract } from "../src/commands/extract.ts"
import { extractTypeValid } from "../src/pipeline/extract.ts"

/** T-CHK-12 (C09.10, D-09), the CLI half of `packages/front/test/project-outside-root.test.ts`: a project whose
 * sources leave the repository root is a loader refusal (`TSL-E005`, an unopened tsconfig is `TSL-E003`), and the CLI
 * reports it with the project-refused exit code 2 and the located diagnostic, never `ts-lean internal error:` and a
 * stack trace. The fixtures are the front test's (one extraction path, `extractTypeValid`, serves every command). */

const FIXTURES = resolve(import.meta.dirname, "../../front/test/fixtures/project-outside-root")

const SHAPES: ReadonlyArray<{ readonly name: string; readonly directory: string; readonly message: string }> = [
  {
    name: "an include glob '../shared/*.ts'",
    directory: "include-glob",
    message:
      "Project source outside the repository root: shared/a.ts (named by the tsconfig include or files); shared/x.ts (named by the tsconfig include or files)",
  },
  { name: "a relative import '../shared/x.ts'", directory: "relative-import", message: "Project source outside the repository root: shared/x.ts (imported by the project)" },
  { name: "a paths-mapped import '@shared/x.ts'", directory: "paths-import", message: "Project source outside the repository root: shared/x.ts (imported by the project)" },
  { name: "a files entry '../shared/a.ts'", directory: "files-entry", message: "Project source outside the repository root: shared/a.ts (named by the tsconfig include or files)" },
]

const tempDirectories: Array<string> = []
afterEach(() => {
  vi.restoreAllMocks()
  for (const directory of tempDirectories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

function captureConsole(): { readonly out: string[]; readonly err: string[] } {
  const out: string[] = []
  const err: string[] = []
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => void out.push(args.join(" ")))
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => void err.push(args.join(" ")))
  return { out, err }
}

describe("the CLI refuses a project outside the repository root", () => {
  for (const shape of SHAPES) {
    const root = join(FIXTURES, shape.directory)

    describe(shape.name, () => {
      it("extractTypeValid refuses with the located diagnostic", async () => {
        await expect(extractTypeValid("tsconfig.json", root)).rejects.toMatchObject({
          name: "ProjectRefused",
          what: "project refused",
          diagnostics: [{ code: "TSL-E005", message: shape.message, span: { file: "tsconfig.json" } }],
        })
      })

      it("ts-lean extract exits 2 with the located diagnostic, no stack trace, and writes nothing", async () => {
        const { out, err } = captureConsole()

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

      it("ts-lean extract --json carries the refusal as projectErrors", async () => {
        const { out } = captureConsole()

        const code = await runExtract(["--project", join(root, "tsconfig.json"), "--json"])

        expect(code).toBe(2)
        expect(JSON.parse(out.join("\n"))).toMatchObject({ projectErrors: [{ code: "TSL-E005", message: shape.message }] })
      })
    })
  }

  it("a tsconfig TypeScript cannot open is TSL-E003: extractTypeValid refuses and ts-lean extract exits 2", async () => {
    const directory = mkdtempSync(join(tmpdir(), "tsl-cli-outside-root-"))
    tempDirectories.push(directory)
    writeFileSync(join(directory, "keep.txt"), "")
    const message = `Invalid TypeScript project configuration: TypeScript did not open ${basename(directory)}/missing.json`

    await expect(extractTypeValid("missing.json", directory)).rejects.toMatchObject({
      name: "ProjectRefused",
      diagnostics: [{ code: "TSL-E003", message, span: { file: "missing.json" } }],
    })

    const { out, err } = captureConsole()
    const code = await runExtract(["--project", join(directory, "missing.json")])
    expect(code).toBe(2)
    expect(out).toEqual([`missing.json:1:1: TSL-E003 ${message}`])
    expect(err).toEqual(["extract: project refused: 1 error diagnostic(s); nothing written"])
    expect(readdirSync(directory)).toEqual(["keep.txt"])
  })
})
