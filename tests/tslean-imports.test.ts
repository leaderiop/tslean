import { existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { importProblems, MODULE_CEILING, wholeLeanImports } from "../scripts/lib/tslean-imports.mjs"

/** T-P6-419: `import TsLean` does not bring the compiler in, and the number of modules it loads only goes down. Check step 50
 * asks Lean for the number; here a run is given. */
const made: string[] = []
const tree = (files: Readonly<Record<string, string>>): string => {
  const root = mkdtempSync(path.join(tmpdir(), "tslean-imports-"))
  made.push(root)
  for (const [name, text] of Object.entries({ "lean/TsLean.lean": "import TsLean.A\n", "lean/TsLean/A.lean": "import Lean.Data.Json\n", ...files })) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    writeFileSync(path.join(root, name), text)
  }
  return root
}
afterEach(() => { for (const root of made.splice(0)) rmSync(root, { recursive: true, force: true }) })
const run = (count: number) => ({ exit: 0, diagnostics: [], lines: [`TSL_MODULES ${count}`] })

describe("wholeLeanImports", () => {
  it.each(["import Lean", "import Lean  ", "import Lean -- for Json", "public import Lean", "meta import Lean", "import all Lean", "public meta import all Lean"])("%s", (line) => {
    expect(wholeLeanImports(tree({ "lean/TsLean/Lib/B.lean": `import Init\n${line}\n` }))).toEqual(["lean/TsLean/Lib/B.lean:2"])
    expect(wholeLeanImports(tree({ "lean/TsLean.lean": `${line}\n` }))).toEqual(["lean/TsLean.lean:1"])
  })
  it("a part of Lean, another module, a comment, and the tests and examples of the library are not meant", () => {
    const other = "import Lean.Data.Json\nimport LeanX\n-- import Lean\nimport Std\n"
    expect(wholeLeanImports(tree({ "lean/TsLean/B.lean": other, "lean/TsLean/Tests/T.lean": "import Lean\n", "lean/TsLean/Examples/E.lean": "import Lean\n", "lean/Other.lean": "import Lean\n" }))).toEqual([])
    expect(wholeLeanImports(tree({ "lean/TsLean/TestsOf.lean": "import Lean\n" }))).toEqual(["lean/TsLean/TestsOf.lean:1"])
  })
  it("`import TsLean` loads every file of the library but its tests and examples, so the count of check step 50 sees each", () => {
    const root = path.resolve(import.meta.dirname, "..")
    const seen = new Set<string>()
    const visit = (module: string): void => {
      const file = path.join(root, "lean", `${module.replaceAll(".", "/")}.lean`)
      if (seen.has(module) || !existsSync(file)) return
      seen.add(module)
      for (const [, next] of readFileSync(file, "utf8").matchAll(/^import (TsLean\b[\w.]*)/gm)) visit(next!)
    }
    visit("TsLean")
    const files = globSync("lean/TsLean/**/*.lean", { cwd: root }).map((file) => file.slice("lean/".length, -".lean".length).replaceAll("/", "."))
    expect(files.filter((module) => !/^TsLean\.(?:Tests|Examples)\b/.test(module) && !seen.has(module))).toEqual([])
  })
  it("the library itself has none", () => {
    expect(wholeLeanImports(path.resolve(import.meta.dirname, ".."))).toEqual([])
  })
})

describe("importProblems", () => {
  it("the count is the ceiling: nothing; above it, below it, not counted: one problem that says what to do", () => {
    const root = tree({})
    expect(importProblems(root, run(MODULE_CEILING))).toEqual([])
    expect(importProblems(root, run(11), 10)).toEqual([expect.stringContaining("loads 11 modules, the ceiling is 10")])
    expect(importProblems(root, run(9), 10)).toEqual([expect.stringContaining("lower the ceiling from 10")])
    expect(importProblems(root, { exit: 1, diagnostics: [], lines: ["TSL_MODULES 10"] }, 10)).toEqual([expect.stringContaining("could not be counted (exit 1)")])
    expect(importProblems(root, { exit: 0, diagnostics: [], lines: [] }, 10)).toEqual([expect.stringContaining("could not be counted (exit 0)")])
  })
  it("a whole import is named also when the count is right", () => {
    expect(importProblems(tree({ "lean/TsLean/B.lean": "import Lean\n" }), run(10), 10)).toEqual([expect.stringMatching(/^lean\/TsLean\/B\.lean:1: imports the whole of Lean/)])
  })
})
