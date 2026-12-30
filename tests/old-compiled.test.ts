import { existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { processToolchain, resolveLake } from "../packages/cli/src/lean/index.ts"
import { compiledModules, removeOldCompiled } from "../scripts/lib/old-compiled.mjs"

/** T-P6-713: what an earlier commit left compiled, and no build of the check has made again, is gone before the tests. With the real Lake, in a package of its own. */
const lean = processToolchain(resolveLake())
const noBuild = (root: string, modules: readonly string[]) => lean.build(root, ["--no-build", ...modules.map((module) => `+${module}`)]).exit

describe("removeOldCompiled", { timeout: 300_000 }, () => {
  let root = ""
  const put = (module: string, text: string): void => {
    const file = path.join(root, "lean", `${module.replaceAll(".", "/")}.lean`)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, text)
  }
  const compiled = (): string[] => compiledModules(root).map((module: string) => module.replaceAll("/", "."))
  beforeAll(() => {
    root = mkdtempSync(path.join(tmpdir(), "tsl-old-compiled-"))
    writeFileSync(path.join(root, "lean-toolchain"), readFileSync(path.join(import.meta.dirname, "../lean-toolchain")))
    writeFileSync(path.join(root, "lakefile.toml"), `name = "old"\nenableArtifactCache = false\n${["A", "A.Tests"].map((name) => `[[lean_lib]]\nname = "${name}"\nsrcDir = "lean"\n`).join("\n")}`)
    put("A", "import A.Base\n")
    put("A.Base", "def base := 1\n")
    put("A.Tests", "import A.Tests.One\nimport A.Tests.Two\nimport A.Tests.Gone\n")
    put("A.Tests.One", "import A.Base\ndef one := base\n")
    put("A.Tests.Two", "import A.Base\ndef two := base\n")
    put("A.Tests.Gone", "def gone := 1\n")
    expect(lean.build(root, ["A", "A.Tests"]).exit).toBe(0)
  })
  afterAll(() => rmSync(root, { recursive: true, force: true }))

  const ALL = ["A", "A.Base", "A.Tests", "A.Tests.Gone", "A.Tests.One", "A.Tests.Two"]

  it("everything is of its source: nothing is removed", () => {
    expect(compiled()).toEqual(ALL)
    expect(removeOldCompiled(root, lean)).toEqual([])
    expect(compiled()).toEqual(ALL)
  })

  it("a changed module that nobody built again: it goes with what imports it, and the others stay", () => {
    put("A.Tests.One", "import A.Base\ndef one := base + 1\n")
    expect(noBuild(root, ALL)).not.toBe(0)
    expect(removeOldCompiled(root, lean)).toEqual(["A.Tests", "A.Tests.One"])
    expect(compiled()).toEqual(["A", "A.Base", "A.Tests.Gone", "A.Tests.Two"])
    expect(globSync(".lake/build/**/Tests/One.*", { cwd: root })).toEqual([])
    expect(noBuild(root, compiled())).toBe(0)
  })

  it("a module without a source goes, and one below its name stays", () => {
    expect(lean.build(root, ["A", "A.Tests"]).exit).toBe(0)
    rmSync(path.join(root, "lean/A/Tests/Gone.lean"))
    rmSync(path.join(root, "lean/A/Tests.lean"))
    expect(removeOldCompiled(root, lean)).toEqual(["A.Tests", "A.Tests.Gone"])
    expect(compiled()).toEqual(["A", "A.Base", "A.Tests.One", "A.Tests.Two"])
  })

  it("a change below what the check builds: the build makes that again, and the tests of the library go", () => {
    put("A.Base", "def base := 2\n")
    expect(lean.build(root, ["A"]).exit).toBe(0)
    expect(removeOldCompiled(root, lean)).toEqual(["A.Tests.One", "A.Tests.Two"])
    expect(compiled()).toEqual(["A", "A.Base"])
  })

  it("Lake would build something and names nothing that is there: an error with what it said, and nothing is removed", () => {
    const answers = { build: () => ({ exit: 1, diagnostics: [], lines: ["error: something else"] }) }
    expect(() => removeOldCompiled(root, answers as unknown as typeof lean)).toThrow("error: something else")
    expect(compiled()).toEqual(["A", "A.Base"])
  })

  it("nothing is compiled: Lake is not asked", () => {
    rmSync(path.join(root, ".lake"), { recursive: true })
    const never = { build: () => expect.unreachable() }
    expect(removeOldCompiled(root, never as unknown as typeof lean)).toEqual([])
    expect(existsSync(path.join(root, ".lake"))).toBe(false)
  })
})
