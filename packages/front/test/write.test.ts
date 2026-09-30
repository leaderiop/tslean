import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { SCHEMA_VERSION, decodeTsirProgram, toCanonicalJson } from "@ts-lean/tsir"
import { moduleFileName, validateProgram, writeProgram } from "../src/write.ts"
import { withProject } from "../src/project.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

function buildMinimalProgram(): ReturnType<typeof decodeTsirProgram> {
  return withProject(
    { repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/types/tsconfig.json" },
    ({ checker, sourceFiles }) => {
      void checker
      void sourceFiles
      // Build a minimal program shape by hand — the point is to test the
      // serializer's canonical output, not the extractor.
      return decodeTsirProgram({
        schemaVersion: SCHEMA_VERSION,
        project: {
          tsconfig: "packages/front/test/fixtures/types/tsconfig.json",
          compilerOptions: { strict: true },
          typescriptVersion: "7.0.2",
        },
        dependencies: {},
        modules: [
          {
            path: "fixtures/types/input.ts",
            types: [],
            functions: [],
            constants: [],
            externals: [],
            assumptions: [],
          },
        ],
        diagnostics: [],
        contentHash: "0".repeat(64),
      })
    },
  )
}

describe("writeProgram", () => {
  it("writes one module file plus a program index, canonical and valid", () => {
    const outDir = mkdtempSync(path.join(tmpdir(), "tsl-write-"))
    try {
      const program = buildMinimalProgram()
      writeProgram(program, outDir)
      const files = readdirSync(outDir).sort()
      expect(files).toContain("program.tsir.json")
      expect(files).toContain("fixtures__types__input.tsir.json")
      // The index file is valid canonical JSON that decodes back.
      const indexText = readFileSync(path.join(outDir, "program.tsir.json"), "utf8")
      const decoded = decodeTsirProgram(JSON.parse(indexText))
      expect(decoded.modules).toHaveLength(1)
      // Byte-identical: re-serializing the decoded program produces the same text.
      expect(toCanonicalJson(JSON.parse(indexText))).toBe(indexText)
    } finally {
      rmSync(outDir, { recursive: true, force: true })
    }
  })

  it("produces byte-identical output for the same program", () => {
    const dir1 = mkdtempSync(path.join(tmpdir(), "tsl-write-a-"))
    const dir2 = mkdtempSync(path.join(tmpdir(), "tsl-write-b-"))
    try {
      const program = buildMinimalProgram()
      writeProgram(program, dir1)
      writeProgram(program, dir2)
      const files1 = readdirSync(dir1).sort()
      const files2 = readdirSync(dir2).sort()
      expect(files1).toEqual(files2)
      for (const file of files1) {
        expect(
          readFileSync(path.join(dir1, file), "utf8"),
          file,
        ).toBe(readFileSync(path.join(dir2, file), "utf8"))
      }
    } finally {
      rmSync(dir1, { recursive: true, force: true })
      rmSync(dir2, { recursive: true, force: true })
    }
  })

  it("throws on a program with an invalid content hash", () => {
    const program = buildMinimalProgram()
    const bad = { ...program, contentHash: "not-a-hash" }
    expect(() => validateProgram(bad as never)).toThrow()
  })

  it("derives module file names with double underscores", () => {
    expect(moduleFileName("apps/ledger-service.ts")).toBe("apps__ledger-service.tsir.json")
    expect(moduleFileName("input.ts")).toBe("input.tsir.json")
  })
})
