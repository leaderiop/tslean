import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { copiedWorkspace, copyPackages, notCopied } from "../src/lean/package-copy.ts"

/* The sources that a run with `--lake-root` builds are copies (T-P6-515). No Lean here: `verify-shipped-build.test.ts` has the runs. */

const scratch: string[] = []
afterAll(() => scratch.forEach((dir) => rmSync(dir, { recursive: true, force: true })))

const put = (dir: string, files: Readonly<Record<string, string>>): void => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
}
const lib = (name: string, more = ""): string => `\n[[lean_lib]]\nname = "${name}"\n${more}`
const needs = (name: string, path?: string): string => `\n[[require]]\nname = "${name}"\n${path === undefined ? "" : `path = ${JSON.stringify(path)}\n`}`

/** A repository, and the user's folder `w` beside a package `d`. */
const setting = (files: Readonly<Record<string, string>>): { readonly dir: string; readonly copy: () => string | null; readonly out: string } => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-package-copy-"))
  scratch.push(dir)
  put(join(dir, "repo"), { "lean-toolchain": "pinned\n", "lakefile.toml": `name = "effect-lean"\n${lib("TsLean")}${lib("TsLeanCorpus")}` })
  put(dir, {
    "w/lakefile.toml": `name = "w"\n${needs("effect-lean", "../repo")}${needs("d", "../d")}${lib("MyP")}`,
    "w/MyP.lean": "import D\n",
    "d/lakefile.toml": `name = "d"\n${lib("D", 'srcDir = "src"\n')}`,
    "d/src/D.lean": "-- D\n",
    "d/src/D/Deep/More.lean": "-- more\n",
    ...files,
  })
  const out = join(dir, "out")
  return { dir, out, copy: () => copyPackages(join(dir, "w"), join(dir, "repo"), out)?.problem ?? null }
}
const tree = (dir: string, from = ""): readonly string[] =>
  readdirSync(join(dir, from)).sort().flatMap((name) => (statSync(join(dir, from, name)).isDirectory() ? tree(dir, join(from, name)) : [join(from, name)])).sort()

describe("copyPackages: the build of --lake-root reads copies of the sources (T-P6-515)", () => {
  it("copies the libraries of the package and of all it requires, and nothing else; the user's folders stay as they are", () => {
    const s = setting({ "w/.lake/build/lib/lean/MyP.olean": "x", "w/notes.txt": "", "w/Other.olean": "x", "w/lake-manifest.json": "{}", "d/.lake/build/lib/lean/D.olean": "x", "d/src/D/data.json": "{}" })
    const before = tree(s.dir)
    expect(s.copy()).toBeNull()
    expect(tree(s.out)).toEqual(["d/lakefile.toml", "d/lean-toolchain", "d/src/D.lean", "d/src/D/Deep/More.lean", "d/src/D/data.json", "workspace/MyP.lean", "workspace/lake-manifest.json", "workspace/lakefile.toml", "workspace/lean-toolchain"])
    expect(tree(s.dir).filter((f) => !f.startsWith("out/"))).toEqual(before)
    expect(copiedWorkspace(s.out)).toBe(join(s.out, "workspace"))
    // The lakefile is ours: it names the copies, and the repository where it is.
    expect(readFileSync(join(s.out, "workspace/lakefile.toml"), "utf8")).toBe(`# Written by \`ts-lean verify --lake-root\` (T-P6-515) for this run.\nname = "w"\nenableArtifactCache = false\n\n[[require]]\nname = "effect-lean"\npath = ${JSON.stringify(join(s.dir, "repo"))}\n\n[[require]]\nname = "d"\npath = ${JSON.stringify(join(s.out, "d"))}\n\n[[lean_lib]]\nname = "MyP"\nsrcDir = "."\n`)
    expect(readFileSync(join(s.out, "workspace/lean-toolchain"), "utf8")).toBe("pinned\n")
  })

  it("a key that is not understood has no effect: `buildDir` can name a folder of compiled files", () => {
    const s = setting({ "d/lakefile.toml": `name = "d"\nbuildDir = "/elsewhere"\n${lib("D", 'srcDir = "src"\n')}` })
    expect(s.copy()).toBeNull()
    expect(readFileSync(join(s.out, "d/lakefile.toml"), "utf8")).not.toContain("elsewhere")
  })

  it("a fetched package lies beside the package that is built, whoever requires it", () => {
    const s = setting({ "d/lakefile.toml": `name = "d"\n${needs("e")}${lib("D", 'srcDir = "src"\n')}`, "w/.lake/packages/e/lakefile.toml": `name = "e"\n${lib("E")}`, "w/.lake/packages/e/E.lean": "" })
    expect(s.copy()).toBeNull()
    expect(tree(s.out)).toContain("e/E.lean")
    // Our manifest has every package, so that Lake adds none; `e` is one that another package asks for.
    const manifest = JSON.parse(readFileSync(join(s.out, "workspace/lake-manifest.json"), "utf8")) as { readonly packages: readonly { readonly name: string; readonly inherited: boolean; readonly dir: string }[] }
    expect(manifest.packages.map((p) => [p.name, p.inherited, p.dir])).toEqual([["«effect-lean»", false, join(s.dir, "repo")], ["d", false, join(s.out, "d")], ["e", true, join(s.out, "e")]])
  })

  it("refuses by name what it cannot copy, and what another source answers for", () => {
    const D = 'name = "d"\n'
    const cases: readonly (readonly [Readonly<Record<string, string>>, RegExp])[] = [
      [{ "d/lakefile.toml": `${D}${needs("e")}${lib("D")}` }, /the package e, which .*\/d\/lakefile\.toml requires, is not at .*\/w\/\.lake\/packages\/e: verify fetches nothing \(run `lake update`/],
      [{ "d/lakefile.lean": "import Lake\n" }, /d\/lakefile\.lean: a Lean lakefile runs arbitrary code/],
      [{ "d/lakefile.toml": `${D}${needs("e")}${lib("D")}`, "w/.lake/packages/e/lakefile.toml": `name = "e"\nmoreLeanArgs = ["-DmaxHeartbeats=0"]\n` }, /e\/lakefile\.toml: moreLeanArgs is not allowed/],
      [{ "d/src/D/Deep/More.olean": "" }, /D\/Deep\/More\.olean is a file that Lake or Lean makes: .* Remove it/],
      [{ "d/src/D/x.so": "" }, /x\.so is a file that Lake or Lean makes/],
      [{ "d/lakefile.toml": `${D}${lib("D", 'srcDir = "../w"\n')}` }, /srcDir "\.\.\/w" of the library D leads out of its package/],
      [{ "d/lakefile.toml": `${D}${lib("D", 'srcDir = "../none"\n')}` }, /srcDir "\.\.\/none" of the library D leads out of its package/],
      [{ "d/lakefile.toml": `${D}${lib("TsLeanCorpus.Apps.X")}` }, /the library TsLeanCorpus\.Apps\.X of .*\/d has modules with the names of the library TsLeanCorpus of /],
      ...([
        [`srcDir = "src"\n${lib("D")}`, "srcDir of the package"],
        [`packagesDir = "far"\n${lib("D")}`, "packagesDir of the package"],
        [lib("D", "srcDir = 'src'\n"), "a srcDir"],
        [lib("D", '"srcDir" = "src"\n'), "a srcDir"],
        [lib("D", 'srcDir = "sr\\u0063"\n'), "a srcDir"],
        ["\n[[lean_lib]]\nname = 'D'\n", "the name of a [[lean_lib]]"],
        ["\n[[lean_lib]]\n\n[[lean_exe]]\nname = \"D\"\n", "the name of a [[lean_lib]]"],
        ['\nlean_lib = [{ name = "D" }]\n', "lean_lib"],
        ['\n[[lean_lib]]\nname = "D"\n\n[lean_lib.more]\nx = 1\n', "lean_lib.more"],
        [`${lib("D")}description = """\nsrcDir = "x"\n"""\n`, "a text over several lines"],
        [`\n[[require]]\nname = "e"\npath = '../e'\n${lib("D")}`, "the path of a [[require]]"],
        [`\n[[require]]\nname = 'e'\npath = "../e"\n${lib("D")}`, "the name of a [[require]]"],
        [`\n[[require]]\nname = "e"\nsource = { type = "path", dir = "../e" }\n${lib("D")}`, "source of a [[require]]"],
        [`\n[[require]]\nname = "e"\ngit = "https://e.invalid"\nsubDir = "x"\n${lib("D")}`, "subDir of a [[require]]"],
      ] as const).map(([text, said]) => [{ "d/lakefile.toml": `${D}${text}` }, new RegExp(`d/lakefile\\.toml says where a source is in a way that verify does not read: ${said.replace(/[[\].]/g, "\\$&")}\\. Write each library`)] as const),
      [{ "w/.lake/package-overrides.json": "{}" }, /package-overrides\.json gives packages other folders .* Remove it/],
      [{ "d/lakefile.toml": `${D}${needs("effect-lean", "../e")}${lib("D")}`, "e/lakefile.toml": 'name = "e"\n' }, /two packages of one name, or one with two names: effect-lean at .*\/repo, effect-lean at .*\/e\./],
      [{ "d/lakefile.toml": `${D}${needs("other", "../repo")}${lib("D")}` }, /two packages of one name, or one with two names: effect-lean at .*\/repo, other at .*\/repo\./],
      [{ "d/lakefile.toml": `${D}${lib("TsLean/Basic")}` }, /the library "TsLean\/Basic" of .* has a name that is no module name/],
      [{ "d/lakefile.toml": `${D}${lib("D..E")}` }, /the library "D\.\.E" of .* has a name that is no module name/],
      [{ "d/lakefile.toml": `${D}${lib("My-D")}` }, /the library "My-D" of .* has a name that is no module name\. Name it with letters/],
      [{ "d/lakefile.toml": `${D}${lib("D.1")}` }, /the library "D\.1" of .* has a name that is no module name/],
      [{ "d/lakefile.toml": `${D}${lib("tslean")}` }, /the library tslean of .* the library TsLean of /],
      [{ "d/lakefile.toml": `${D}${lib("MyP")}`, "d/MyP.lean": "" }, /the module myp has two sources: .*\/w\/MyP\.lean and .*\/d\/MyP\.lean/],
      [{ "d/lakefile.toml": `${D}${needs("w", "../e")}${lib("D")}`, "e/lakefile.toml": 'name = "w"\n' }, /two packages of one name, or one with two names: w at .*\/w, w at .*\/e/],
      [{ "d/lakefile.toml": `${D}${needs("other", "../w")}${lib("D")}` }, /two packages of one name, or one with two names: w at .*\/w, other at .*\/w/],
      [{ "d/lakefile.toml": `${D}${needs("../../x", "../w")}${lib("D")}` }, /a package with the name "\.\.\/\.\.\/x", which can be no folder of this run/],
    ]
    for (const [files, problem] of cases) {
      const s = setting(files)
      expect(s.copy(), String(problem)).toMatch(problem)
      expect(statSync(s.out, { throwIfNoEntry: false }), String(problem)).toBeUndefined()
    }
  })

  it("reads a library whose lines have comments, and only what is in its own table", () => {
    const s = setting({ "d/lakefile.toml": 'name = "d" # the package\n\n[[ lean_lib ]] # one\nname = "D" # its name\nsrcDir = "src" # its sources\n\n[[lean_exe]]\nname = "x"\nsrcDir = "far"\n' })
    expect(s.copy()).toBeNull()
    expect(readFileSync(join(s.out, "d/lakefile.toml"), "utf8")).toContain('[[lean_lib]]\nname = "D"\nsrcDir = "src"\n')
    expect(tree(join(s.out, "d"))).toContain("src/D.lean")
  })

  it("says what is not copied when something is missing in a build, and only then", () => {
    for (const text of ["no such file or directory (error code: 2)", "unknown module prefix 'D'", "error: unknown target `MyP`"]) expect(notCopied(["other", text]), text).toMatch(/only the root file and the folder of each library .*include_str.*into that folder.* other keys have no effect/)
    expect(notCopied(["unsolved goals\n⊢ False"])).toBeNull()
  })

  it("refuses a link in a library, and one on the way to it", () => {
    for (const [name, link] of [["d/src/D/Up", ".."], ["d/src/D/Evil.lean", "../../../w/MyP.lean"]] as const) {
      const s = setting({})
      symlinkSync(link, join(s.dir, name))
      expect(s.copy(), name).toMatch(/is a link or lies behind one.* Put the file or the folder itself there/)
    }
    const s = setting({ "d/lakefile.toml": `name = "d"\n${lib("A.B")}`, "far/B.lean": "" })
    symlinkSync("../far", join(s.dir, "d/A"))
    expect(s.copy()).toMatch(/d\/A\/B\.lean is a link or lies behind one/)
  })
})
