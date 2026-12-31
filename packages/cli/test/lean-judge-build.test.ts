import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import type { LeanInspection, LeanLibrary } from "../src/lean/index.ts"
import { sha256 } from "../src/lean/judge-build.ts"
import { JUDGE, auditLibrary, compiledJudge, judgeBuilt } from "../src/lean/judge.ts"

/* T-P6-614: our program is loaded as the repository compiled it as long as the file has the hash that a build of the committed text gave. */

const REPO = resolve(import.meta.dirname, "../../..")
const PIN = readFileSync(join(REPO, "lean-toolchain"), "utf8")
const ENV = (globalThis as unknown as { readonly process: { readonly env: Record<string, string | undefined> } }).process.env
const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

/** The package `name` with one library, whose source is `text`. The name of the package is in what Lean compiles. */
function packageOf(name: string, module: string, text: string): string {
  const repo = realpathSync(mkdtempSync(join(tmpdir(), "tsl-judge-")))
  scratch.push(repo)
  mkdirSync(join(repo, "lean"))
  writeFileSync(join(repo, "lean-toolchain"), PIN)
  writeFileSync(join(repo, "lakefile.toml"), `name = "${name}"\nenableArtifactCache = false\n\n[[lean_lib]]\nname = "${module}"\nsrcDir = "lean"\n`)
  writeFileSync(join(repo, `lean/${module}.lean`), text)
  return repo
}
const lean = processToolchain(resolveLake())

describe("our own program", { timeout: 300_000 }, () => {
  it("lean/TsLeanJudge.lean is its text, and the committed hash is that of what Lean makes of it, in another folder too: node scripts/gen-judge.mjs writes both", () => {
    const repo = packageOf("effect-lean", JUDGE.module, readFileSync(join(REPO, `lean/${JUDGE.module}.lean`), "utf8"))
    expect(readFileSync(join(repo, `lean/${JUDGE.module}.lean`), "utf8") === JUDGE.text).toBe(true)
    expect(lean.build(repo, [JUDGE.module]).exit).toBe(0)
    expect(JUDGE.built).toEqual(judgeBuilt(REPO, readFileSync(join(repo, `.lake/build/lib/lean/${JUDGE.module}.olean`))))
  })

  it("is there in the repository, and is used", async () => {
    expect(sha256((await compiledJudge(lean, REPO))!)).toBe(JUDGE.built.olean)
  })
})

describe("a compiled library of ours", { timeout: 300_000 }, () => {
  /** A program of the size of a line in the place of ours: its report says which text was compiled. */
  const textOf = (said: string): string => `import Lean.Elab.Command
def said : String := "${said}"
def report (line : String) : IO Unit := do
  let some path ← IO.getEnv "TSL_INSPECT_REPORT" | return
  let some key ← IO.getEnv "TSL_INSPECT_KEY" | return
  IO.FS.writeFile path s!"BEGIN {key}\\n{line}\\nEND {key} 1\\n"
`
  let ONE: LeanLibrary
  let TWO: LeanLibrary
  let repo = ""
  let olean = ""
  let whole: Uint8Array
  const write = (text: string): void => writeFileSync(join(repo, "lean/Small.lean"), text)
  const compiled = (of: LeanLibrary) => lean.compiled!(repo, of)
  const ask = (bytes: Uint8Array | null, of = ONE): LeanInspection => lean.inspect(repo, { name: "small", file: "Ask.lean", text: "#eval report said\n", library: of }, { folders: [], compiled: bytes })
  const change = (bytes: Uint8Array): void => {
    rmSync(olean)
    writeFileSync(olean, bytes)
  }
  /** `whole` with another commit of Lean in its header. */
  const ofAnotherLean = (): Uint8Array => {
    const at = String.fromCharCode(...whole.slice(0, 128)).search(/[0-9a-f]{40}/)
    expect(at).toBeGreaterThan(0)
    return whole.map((b, i) => (i === at ? (b === 48 ? 49 : 48) : b))
  }
  /** The library of `text`, with the hash of a build of it. */
  const built = (text: string): LeanLibrary => {
    write(text)
    expect(lean.build(repo, ["Small"]).exit).toBe(0)
    return { module: "Small", text, built: { lean: PIN.trim(), text: sha256(text), olean: sha256(readFileSync(olean)) } }
  }

  beforeAll(() => {
    repo = packageOf("small", "Small", "")
    olean = join(repo, ".lake/build/lib/lean/Small.olean")
    TWO = built(textOf("two"))
  })
  beforeEach(async () => {
    rmSync(join(repo, ".lake/build"), { recursive: true, force: true })
    ONE = built(textOf("one"))
    whole = (await compiled(ONE))!
    expect(whole).not.toBeNull()
  })

  it("says what its text says, and is loaded, not read", () => {
    expect(ask(whole)).toEqual({ ...ask(null), loaded: true })
    expect(ask(null).loaded).toBeUndefined()
    expect(ask(whole).report).toEqual(["one"])
    // The text is not looked at, so the bytes are what is run.
    expect(ask(whole, TWO).report).toEqual(["one"])
  })

  describe("an error, by the line of the program itself (T-P6-783)", () => {
    const said = (text: string, bytes: Uint8Array | null, of = ONE) => lean.inspect(repo, { name: "small", file: "Ask.lean", text, library: of }, { folders: [], compiled: bytes })

    it("is the same whether the library was loaded or read: on the first line, and on a later one", () => {
      const text = "#eval report nowhere\n\n#eval report said\n  #eval report elsewhere\n"
      const loaded = said(text, whole)
      expect(loaded).toEqual({ ...said(text, null), loaded: true })
      expect(loaded.diagnostics.map((d) => [d.file, d.line, d.severity])).toEqual([["<small>/Ask.lean", 1, "error"], ["<small>/Ask.lean", 4, "error"]])
    })

    it("in the part before the program it is named by that part, with its line there", () => {
      // The last line of the text and the first of the program lie side by side.
      const text = said("#eval nowhere\n", null, { ...ONE, text: `${ONE.text}#eval before\n` }).diagnostics
      expect(text.map((d) => [d.file, d.line])).toEqual([["<small>/Small.lean", ONE.text.split("\n").length], ["<small>/Ask.lean", 1]])
      const imports = said("#eval nowhere\n", ofAnotherLean()).diagnostics
      expect(imports.length).toBeGreaterThan(0)
      for (const d of imports) {
        expect(d.file).toBe("<small>/Ask.lean (imports)")
        expect([1, 2]).toContain(d.line)
      }
    })

    it("is what the audit prints when it does not complete, in both forms", () => {
      write(ONE.text)
      // `ONE` in the place of our program: it has none of the names that the audit asks for.
      const audit = (bytes: Uint8Array | null) => auditLibrary({ ...lean, inspect: (ws, program) => lean.inspect(ws, { ...program, library: ONE }, { folders: [], compiled: bytes }) }, repo, "Small").findings.map((f) => f.detail)
      expect(audit(whole)).toEqual(audit(null))
      expect(audit(whole).join("\n")).toMatch(/^the kernel audit of Small did not complete \(exit 1\):\n<audit>\/KernelAudit\.lean:1:\d+: error/m)
    })
  })

  it("not there, or older than its text: it is built", async () => {
    write(TWO.text)
    expect(ask(await compiled(TWO)).report).toEqual(["two"])
    rmSync(join(repo, ".lake/build"), { recursive: true })
    expect(ask(await compiled(TWO)).report).toEqual(["two"])
  })

  it.each([
    ["one bit is another", () => whole.map((b, i) => (i === whole.length >> 1 ? b ^ 1 : b))],
    ["half written", () => whole.slice(0, whole.length >> 1)],
    ["empty", () => whole.slice(0, 0)],
  ])("changed after the build, %s: it is not used, though Lake says that all is well", async (_, bytes) => {
    change(bytes())
    expect(lean.build(repo, ["Small"]).exit).toBe(0)
    expect(readFileSync(olean).length).toBe(bytes().length)
    expect(await compiled(ONE)).toBeNull()
  })

  it("changed together with its trace and its hash, as code without a wall can: it is not used", async () => {
    write(TWO.text)
    expect(lean.build(repo, ["Small"]).exit).toBe(0)
    const place = join(repo, ".lake/build/lib/lean")
    const files = [".olean", ".olean.hash", ".trace"].map((ending) => [`${place}/Small${ending}`, readFileSync(`${place}/Small${ending}`)] as const)
    write(ONE.text)
    expect(lean.build(repo, ["Small"]).exit).toBe(0)
    const depHash = (text: string): string => /"depHash": *"([0-9a-f]+)"/.exec(text)![1]!
    const right = depHash(readFileSync(`${place}/Small.trace`, "utf8"))
    for (const [file, bytes] of files) {
      rmSync(file)
      const text = new TextDecoder().decode(bytes)
      if (file.endsWith(".trace")) writeFileSync(file, text.replace(depHash(text), right))
      else writeFileSync(file, bytes)
    }
    // Lake believes it: a program that imports the module would be the other one.
    expect(lean.build(repo, ["Small"]).exit).toBe(0)
    expect(ask(readFileSync(olean)).report).toEqual(["two"])
    expect(await compiled(ONE)).toBeNull()
  })

  it("the source beside it is another than our text: it is not used", async () => {
    write(TWO.text)
    rmSync(join(repo, ".lake/build"), { recursive: true })
    expect(await compiled(ONE)).toBeNull()
  })

  it("the hash was taken of another text, or for another Lean: it is not used", async () => {
    expect(await compiled({ ...ONE, text: TWO.text })).toBeNull()
    expect(await compiled({ ...ONE, built: { ...ONE.built, lean: "leanprover/lean4:v4.33.0" } })).toBeNull()
  })

  it("made by another Lean, and nobody saw it: that Lean does not load it, and nothing is reported", () => {
    expect(ask(ofAnotherLean())).toMatchObject({ exit: 1, report: null })
  })

  it("changed after it was looked at: what runs is what was looked at", async () => {
    const bytes = await compiled(ONE)
    change(whole.slice(0, 100))
    expect(ask(bytes).report).toEqual(["one"])
  })

  it("another file of that name where Lean could look: ours is loaded, with a colon in the folder of the run too, or none", () => {
    write(TWO.text)
    expect(lean.build(repo, ["Small"]).exit).toBe(0)
    const place = join(repo, "c")
    mkdirSync(`${place}:olon`, { recursive: true })
    mkdirSync(place, { recursive: true })
    writeFileSync(join(place, "Small.olean"), readFileSync(olean))
    const was = ENV.TMPDIR
    try {
      ENV.TMPDIR = `${place}:olon`
      expect(ask(whole).report).toEqual(["one"])
      // A copy that Lean does not take is not replaced by the other one.
      expect(ask(ofAnotherLean())).toMatchObject({ exit: 1, report: null })
    } finally {
      if (was === undefined) delete ENV.TMPDIR
      else ENV.TMPDIR = was
    }
  })

  it("no such library: there is none", async () => {
    expect(await lean.compiled!(repo, { ...ONE, module: "Other" })).toBeNull()
  })
})
