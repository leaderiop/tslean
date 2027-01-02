import { spawn } from "node:child_process"
import { cpSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { processToolchain, resolveLake } from "../packages/cli/src/lean/index.ts"
import { compiledModules, TARGETS, makeWhole, notWhole, removeOldCompiled, removeUnderLock } from "../scripts/lib/old-compiled.mjs"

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
    expect(removeOldCompiled(root)).toEqual([])
    expect(compiled()).toEqual(ALL)
  })

  const whole = () => notWhole(root, lean, ["A"])

  it("a module of the tests that a broken build left out, or that is older than its source, is named, and then the build is made whole without it (T-P6-885)", async () => {
    expect(await whole()).toBeNull()
    // Of 2027-01-02: only the settings of the module were there, and what imports it.
    for (const file of globSync(".lake/build/**/A/Tests/One.*", { cwd: root }).filter((name) => !name.endsWith(".setup.json"))) rmSync(path.join(root, file))
    expect(await whole()).toBe("A.Tests.One")
    expect(makeWhole(root, lean, ["A"])).toEqual({ status: 0, removed: ["A.Tests", "A.Tests.One"] })
    expect(await whole()).toBeNull()
    expect(lean.build(root, ["A.Tests"]).exit).toBe(0)
    put("A.Tests.Two", "import A.Base\ndef two := base + 2\n")
    expect(await whole()).toBe("A.Tests.Two")
    expect(makeWhole(root, lean, ["A"])).toEqual({ status: 0, removed: ["A.Tests", "A.Tests.Two"] })
    put("A.Tests.Two", "import A.Base\ndef two := base\n")
    expect(lean.build(root, ["A.Tests"]).exit).toBe(0)
  })

  it("a library that is missing is named and built; one that does not build gives Lake's code and its words, and nothing is removed (T-P6-885)", async () => {
    for (const file of globSync(".lake/build/**/A/Base.*", { cwd: root })) rmSync(path.join(root, file))
    expect(await whole()).toBe("A.Base")
    expect(makeWhole(root, lean, ["A"]).status).toBe(0)
    expect(await whole()).toBeNull()
    expect(compiled()).toEqual(ALL)
    put("A.Base", "def base : Nat := true\n")
    const said = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      const { status, removed } = makeWhole(root, lean, ["A"])
      expect({ failed: status !== 0, removed }).toEqual({ failed: true, removed: [] })
      expect(said.mock.calls.join("\n")).toContain("lean/A/Base.lean")
      expect(said.mock.calls.join("\n")).toContain("lake build A failed")
    } finally {
      said.mockRestore()
      put("A.Base", "def base := 1\n")
    }
    expect(lean.build(root, ["A", "A.Tests"]).exit).toBe(0)
    expect(TARGETS).toContain("TsLean")
  })

  it("a changed module that nobody built again: it goes with what imports it, and the others stay", () => {
    put("A.Tests.One", "import A.Base\ndef one := base + 1\n")
    expect(noBuild(root, ALL)).not.toBe(0)
    expect(removeOldCompiled(root)).toEqual(["A.Tests", "A.Tests.One"])
    expect(compiled()).toEqual(["A", "A.Base", "A.Tests.Gone", "A.Tests.Two"])
    expect(globSync(".lake/build/**/Tests/One.*", { cwd: root })).toEqual([])
    expect(noBuild(root, compiled())).toBe(0)
  })

  it("a module without a source goes, and one below its name stays", () => {
    put("A.Tests", "import A.Tests.One\nimport A.Tests.Two\nimport A.Tests.Gone\n")
    expect(lean.build(root, ["A", "A.Tests"]).exit).toBe(0)
    rmSync(path.join(root, "lean/A/Tests/Gone.lean"))
    rmSync(path.join(root, "lean/A/Tests.lean"))
    expect(removeOldCompiled(root)).toEqual(["A.Tests", "A.Tests.Gone"])
    expect(compiled()).toEqual(["A", "A.Base", "A.Tests.One", "A.Tests.Two"])
  })

  it("a change below what the check builds: the build makes that again, and the tests of the library go", () => {
    put("A.Base", "def base := 2\n")
    expect(lean.build(root, ["A"]).exit).toBe(0)
    expect(removeOldCompiled(root)).toEqual(["A.Tests.One", "A.Tests.Two"])
    expect(compiled()).toEqual(["A", "A.Base"])
  })

  it.each([
    ["a warning", "warning", "theorem open_ : 1 = 2 := sorry\n"],
    ["a note", "info", "#eval 1 + 1\n"],
  ])("Lake repeats %s of a module that is up to date: the old one goes, and that one stays", (_, severity, text) => {
    put("A.Tests.Old", "def old := 1\n")
    put("A.Tests.Says", text)
    expect(lean.build(root, ["+A.Tests.Old", "+A.Tests.Says"]).exit).toBe(0)
    put("A.Tests.Old", "def old := 2\n")
    const answer = lean.build(root, ["--no-build", "+A.Tests.Old", "+A.Tests.Says"])
    expect([answer.exit, answer.diagnostics.map((each) => each.severity)]).toEqual([3, [severity]])
    expect(removeOldCompiled(root)).toEqual(["A.Tests.Old"])
    expect(compiled()).toEqual(["A", "A.Base", "A.Tests.Says"])
    for (const name of ["Old", "Says"]) rmSync(path.join(root, `lean/A/Tests/${name}.lean`))
    expect(removeOldCompiled(root)).toEqual(["A.Tests.Says"])
  })

  /** What Lake says when `A` is out of date, and what it does not say about a compiled file. */
  const OLD = ["✖ [2/3] Building A", "error: target is out-of-date and needs to be rebuilt"]
  it.each([
    ["another exit code", { exit: 1, lines: OLD }],
    ["another error below the name", { exit: 3, lines: ["✖ [1/3] Replayed A", "error: no space left on device"] }],
    ["one module out of date, and one with another error", { exit: 3, lines: [...OLD, "✖ [3/3] Running A.Base", "error: no such file or directory (error code: 2)"] }],
    ["a line about a module in other words", { exit: 3, lines: [...OLD, "✖ A.Base is old"] }],
    ["a module that is not compiled here", { exit: 3, lines: ["✖ [2/3] Building Other", OLD[1]!] }],
    ["an error in a source beside it", { exit: 3, lines: OLD, diagnostics: [{ severity: "error", file: "lean/A/Base.lean", line: 1, column: 0, message: "unknown identifier" }] }],
    ["nothing: it was killed", { exit: null, lines: [] }],
  ])("an answer of Lake that does not say what is out of date is an error, and nothing is removed, not even a module without a source: %s", (_, answer) => {
    writeFileSync(path.join(root, ".lake/build/lib/lean/Sourceless.olean"), "")
    const answers = { build: () => ({ diagnostics: [], ...answer }) }
    expect(() => removeUnderLock(root, answers as unknown as typeof lean)).toThrow(/nothing is removed/i)
    expect(compiled()).toEqual(["A", "A.Base", "Sourceless"])
    rmSync(path.join(root, ".lake/build/lib/lean/Sourceless.olean"))
  })

  it("a lakefile that cannot be read: an error, and nothing is removed", () => {
    const file = path.join(root, "lakefile.toml")
    const text = readFileSync(file, "utf8")
    writeFileSync(file, "name = \n")
    expect(() => removeOldCompiled(root)).toThrow(file)
    writeFileSync(file, text)
    expect(compiled()).toEqual(["A", "A.Base"])
  })

  it("the sources of a library in another folder are found by the lakefile: nothing is removed", () => {
    const other = path.join(root, "../", `${path.basename(root)}-src`)
    cpSync(root, other, { recursive: true, filter: (from) => !from.endsWith("/.lake") })
    renameSync(path.join(other, "lean"), path.join(other, "src"))
    writeFileSync(path.join(other, "lakefile.toml"), readFileSync(path.join(other, "lakefile.toml"), "utf8").replaceAll('"lean"', '"src"'))
    try {
      expect(lean.build(other, ["A"]).exit).toBe(0)
      expect(removeOldCompiled(other)).toEqual([])
      expect(compiledModules(other)).toEqual(["A", "A/Base"])
    } finally {
      rmSync(other, { recursive: true, force: true })
    }
  })

  it.each([".lake", ".lake/build", ".lake/build/lib", ".lake/build/ir", ".lake/build/ir/A"])("a link into another package at %s: an error, and the other package keeps every file", (link) => {
    const other = `${root}-other`
    const mine = `${root}-mine`
    for (const copy of [other, mine]) cpSync(root, copy, { recursive: true, preserveTimestamps: true })
    try {
      rmSync(path.join(mine, link), { recursive: true })
      symlinkSync(path.join(other, link), path.join(mine, link))
      writeFileSync(path.join(mine, "lean/A/Base.lean"), "def base := 3\n")
      const files = (at: string) => globSync("**/*", { cwd: path.join(at, ".lake") }).sort()
      const before = files(other)
      const own = files(mine)
      expect(() => removeOldCompiled(mine)).toThrow("nothing is removed there")
      expect(files(other)).toEqual(before)
      // Lake can leave a note that it did not build (`.nobuild`).
      expect(files(mine), "nor is anything of its own removed").toEqual(expect.arrayContaining(own))
    } finally {
      for (const copy of [other, mine]) rmSync(copy, { recursive: true, force: true })
    }
  })

  it("while a build holds the lock nothing is removed: it waits, and without the lock it is an error", async () => {
    put("A.Base", "def base := 4\n")
    const holder = spawn("flock", ["--no-fork", ".", "/bin/sh", "-c", "echo held; read -r _"], { cwd: root, stdio: ["pipe", "pipe", "ignore"] })
    const ended = new Promise((done) => holder.once("exit", done))
    try {
      await new Promise((done) => holder.stdout.once("data", done))
      expect(() => removeOldCompiled(root, { waitSeconds: 1 })).toThrow("another build has held the lock")
      expect(compiled()).toEqual(["A", "A.Base"])
      // It waits: the holder lets go only when somebody else is seen to wait for the lock.
      const later = spawn("/bin/sh", ["-c", 'while ! grep -q -- "-> FLOCK .*:$0 " /proc/locks; do sleep 0.05; done; echo waits', String(statSync(root).ino)], { stdio: ["ignore", holder.stdin, "ignore"] })
      expect(removeOldCompiled(root, { waitSeconds: 120 })).toEqual(["A", "A.Base"])
      later.kill()
    } finally {
      holder.stdin.end()
      await ended
    }
    expect(compiled()).toEqual([])
  })

  it("nothing is compiled: Lake is not asked", () => {
    rmSync(path.join(root, ".lake"), { recursive: true })
    const never = { build: () => expect.unreachable() }
    expect(removeUnderLock(root, never as unknown as typeof lean)).toEqual([])
    expect(existsSync(path.join(root, ".lake"))).toBe(false)
  })

  it("a worktree where nothing is compiled is not whole: the libraries are asked for too (T-P6-885)", async () => {
    expect(await whole()).toMatch(/^A(?:\.Base)?$/)
    expect(makeWhole(root, lean, ["A"])).toEqual({ status: 0, removed: [] })
    expect(await whole()).toBeNull()
  })
})
