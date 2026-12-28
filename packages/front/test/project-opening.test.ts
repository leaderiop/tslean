import { describe, expect, it, vi } from "vitest"
import { withProject } from "../src/project.ts"

/** T-P6-481: a file of the program comes from the checker process with its whole syntax tree, and the trees of the library are megabytes. */

const repoRoot = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const input = { repoRoot, tsconfig: "packages/front/test/fixtures/origin/tsconfig.json" }

describe("the files that opening a project fetches", () => {
  it("are those of the project: none of the library, none of a package", () => {
    const { prototype, own, names } = withProject(input, ({ program, sourceFiles }) => ({
      prototype: Object.getPrototypeOf(program) as typeof program,
      own: sourceFiles.map((file) => file.fileName),
      names: program.getSourceFileNames(),
    }))
    // The project has files of both kinds, so that there is something to leave out.
    expect(own.some((name) => name.endsWith("/origin/input.ts"))).toBe(true)
    expect(names.some((name) => /\/lib\.[^/]+\.d\.ts$/.test(name))).toBe(true)
    expect(names.some((name) => name.includes("/node_modules/effect/"))).toBe(true)

    const fetched = vi.spyOn(prototype, "getSourceFile")
    try {
      withProject(input, () => undefined)
      expect(fetched.mock.calls.map(([name]) => name)).toEqual(own)
    } finally {
      fetched.mockRestore()
    }
  })

  it("and the project has the files that the checker counts to neither the library nor a package, in its order", () => {
    withProject(input, ({ program, sourceFiles }) => {
      const all = program.getSourceFileNames().map((name) => program.getSourceFile(name)!)
      const own = all.filter((file) => !program.isSourceFileDefaultLibrary(file) && !program.isSourceFileFromExternalLibrary(file))
      expect(sourceFiles.map((file) => file.fileName)).toEqual(own.map((file) => file.fileName))
      expect(sourceFiles.every((file, index) => file === own[index])).toBe(true)
    })
  })
})
