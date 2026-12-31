import { chmodSync, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { describe, expect, it, vi } from "vitest"
import { validateReport } from "../src/commands/verify.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { misplacedModules } from "../src/lean/judge.ts"
import { REPO, removeScratch, runCli, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { jsonFrom } from "../../../tests/support/command-file.ts"

/* Compiled files that came with a project (T-P6-513). Lake takes a compiled file for that of the source when the trace beside it says
 * so, and the replay through the kernel finds a wrong proof, not a definition that differs from its source. */

/** The corpus is extracted once for the runs in this process: no row changes it, and what is asked here is asked of the compiled files. */
vi.mock(import("../src/pipeline/extract.ts"), async (load) => {
  const real = await load()
  const kept = new Map<string, ReturnType<typeof real.extractTypeValid>>()
  return {
    ...real,
    extractTypeValid: (tsconfig, dir) => {
      const key = JSON.stringify([tsconfig, dir])
      if (!kept.has(key)) kept.set(key, real.extractTypeValid(tsconfig, dir))
      return kept.get(key)!
    },
  }
})

removeScratch()

/** `ts-lean verify` in this process for the workspace `w` of `dir`. The rows of a new project start the command line. */
const verify = (dir: string): ReturnType<typeof verifyInProcess> => verifyInProcess(["--lake-root", join(dir, "w"), "--proofs", "MyP", "--report", join(dir, "report.json")], processToolchain(resolveLake()))

const BUILD = ".lake/build/lib/lean"
const PIN = readFileSync(join(REPO, "lean-toolchain"), "utf8")
const put = (dir: string, files: Readonly<Record<string, string>>): void => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
}

/** Every file below `dir`, with what the file system says of it: no program sets the time of a file's last change. */
const contents = (dir: string): readonly string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return contents(join(dir, e.name))
    const { ino, size, ctimeNs } = statSync(join(dir, e.name), { bigint: true })
    return [`${join(dir, e.name)} ${ino} ${size} ${ctimeNs}`]
  })

/** Lake as a user starts it who has the artifact cache on, in `cache`: ours says no to every Lake. */
const withCache = (dir: string, cache: string): ReturnType<typeof processToolchain> => {
  const real = resolveLake()
  const path = join(dir, "with-cache.sh")
  writeFileSync(path, `#!/bin/sh\nLAKE_ARTIFACT_CACHE=true LAKE_CACHE_DIR='${cache}' exec '${real.path}' "$@"\n`)
  chmodSync(path, 0o755)
  return processToolchain({ ...real, path })
}

/** Two builds that fill the cache, and then the compiled file of the first in the place of that of the second. */
const changeEntry = (cache: string, holds: () => number | null, fails: () => number | null): void => {
  const compiled = (): readonly string[] => (statSync(join(cache, "artifacts"), { throwIfNoEntry: false }) === undefined ? [] : readdirSync(join(cache, "artifacts")).filter((name) => name.endsWith(".olean")))
  expect(holds()).toBe(0)
  const first = compiled()
  expect(fails()).toBe(0)
  const second = compiled().filter((name) => !first.includes(name))
  expect([first.length, second.length]).toEqual([1, 1])
  rmSync(join(cache, "artifacts", second[0]!), { force: true })
  cpSync(join(cache, "artifacts", first[0]!), join(cache, "artifacts", second[0]!))
}

describe("compiled files that came with a project (T-P6-513)", () => {
  it("in the generated workspace or beside the proofs they are not used: `double 2 = 6` stays refused for `n * 2`", () => {
    const project = (factor: number): { readonly dir: string; readonly run: () => ReturnType<typeof runCli>; readonly out: string } => {
      const dir = tsProject({ "index.ts": `export function double(n: number): number {\n  return n * ${factor}\n}\n`, "P.lean": "import TsLeanProject.Index\n\nopen TsLean TsLeanProject.Index in\ntheorem P.t : double (ε := Empty) (JsNum.int 2) = pure (JsNum.int 6) := by rfl\n" })
      return { dir, out: join(dir, "out"), run: () => runCli(["verify", "--project", join(dir, "tsconfig.json"), "--proofs", "P", "--proof-dir", dir, "--report", join(dir, "out/report.json")]) }
    }
    const [shown, other] = [project(2), project(3)]
    // `n * 3` is the program the compiled files are of: there the theorem is true.
    const proven = other.run()
    expect(proven.code, proven.stdout + proven.stderr).toBe(0)
    // The next run removes the manifest and the compiled files and makes them again: that is no change behind the back of the audit.
    const next = other.run()
    expect(next.code, next.stdout + next.stderr).toBe(0)
    expect(next.stdout).toBe(proven.stdout)
    const refused = shown.run()
    expect(refused.code).toBe(1)
    expect(refused.stdout).toMatch(/verify: build: fail — lake build TsLeanProject P \(the code of the proofs ran behind a wall\): 1 error\(s\)/)
    // The traces are those of the program that is shown; only the compiled files are of the other one.
    const from = join(other.out, "workspace", BUILD)
    for (const name of ["Index.olean", "Index.ilean"]) cpSync(join(from, "TsLeanProject", name), join(shown.out, "workspace", BUILD, "TsLeanProject", name))
    for (const name of ["P.olean", "P.ilean", "P.trace"]) {
      // Beside the proofs, and where the library of the proofs is built.
      for (const to of [join(shown.dir, BUILD), join(shown.out, "workspace/tsl-proofs", BUILD)]) {
        mkdirSync(to, { recursive: true })
        cpSync(join(other.out, "workspace/tsl-proofs", BUILD, name), join(to, name))
      }
    }
    const again = shown.run()
    expect(again.code, again.stdout + again.stderr).toBe(1)
    expect(again.stdout).toBe(refused.stdout)
    const report = JSON.parse(readFileSync(join(shown.out, "report.json"), "utf8")) as Report
    expect(report.theorems).toEqual([])
  }, 900000)

  it("without a proof library a project passes twice in one workspace", () => {
    const dir = tsProject({ "index.ts": "export function double(n: number): number {\n  return n * 2\n}\n" })
    const run = (): ReturnType<typeof runCli> => runCli(["verify", "--project", join(dir, "tsconfig.json"), "--report", join(dir, "out/report.json")])
    const [first, second] = [run(), run()]
    expect(first.code, first.stdout + first.stderr).toBe(0)
    expect(second.code, second.stdout + second.stderr).toBe(0)
    expect(second.stdout).toBe(first.stdout)
  }, 900000)

  it("a new project at --lake-root passes in its first run and in the next, and the report says that its code was shut off", () => {
    const dir = tempDir("tsl-verify-lake-root-")
    put(join(dir, "d"), { "lean-toolchain": PIN, "lakefile.toml": 'name = "d"\n\n[[lean_lib]]\nname = "D"\n', "D.lean": "theorem D.t : True := trivial\n" })
    put(join(dir, "w"), {
      "lean-toolchain": PIN,
      "lakefile.toml": `name = "w"\n\n[[require]]\nname = "effect-lean"\npath = ${JSON.stringify(REPO)}\n\n[[require]]\nname = "d"\npath = "../d"\n\n[[lean_lib]]\nname = "MyP"\n`,
      "MyP.lean": "import TsLeanCorpus\nimport D\ntheorem MyP.t : True := D.t\n",
    })
    const before = contents(dir)
    // A temporary directory of its own: what is left in it can only be of these two runs.
    const own = tempDir("tsl-verify-own-tmp-")
    const file = join(tempDir("tsl-verify-report-"), "report.json")
    const run = (): ReturnType<typeof runCli> => runCli(["verify", "--lake-root", join(dir, "w"), "--proofs", "MyP", "--report", file])
    vi.stubEnv("TMPDIR", own)
    const [first, second] = [run(), run()]
    vi.unstubAllEnvs()
    expect(first.code, first.stdout + first.stderr).toBe(0)
    expect(second.code, second.stdout + second.stderr).toBe(0)
    // The server of TypeScript writes this line at the end of some good runs (T-P6-446).
    const said = ({ stdout, stderr }: { readonly stdout: string; readonly stderr: string }): string => stdout + stderr.replace(/^context canceled\r?\n/gm, "")
    expect(said(second)).toBe(said(first))
    expect(contents(dir)).toEqual(before)
    const text = readFileSync(file, "utf8")
    const report = JSON.parse(text) as Report
    expect(validateReport(report)).toEqual([])
    expect(report.theorems.map((t) => [t.name, t.status])).toEqual([["MyP.t", "PROVEN"]])
    expect(JSON.parse(text)).toMatchObject({ project: { auditProgram: "compiled" } })
    expect(first.stdout).toMatch(/^verify: build: pass — lake build TsLeanCorpus MyP \(the code of the proofs ran behind a wall\): ok$/m)
    // Neither names a folder of the machine, and the copies are gone.
    expect(text).not.toContain("tsl-lake-root-")
    expect(readdirSync(own).filter((name) => name.startsWith("tsl-lake-root-"))).toEqual([])
  }, 900000)

  it("at --lake-root they are not used either, nor changed: no theorem about a claim that is false by its source (T-P6-515)", async () => {
    const dir = tempDir("tsl-verify-forged-")
    const says = (claim: string): Readonly<Record<string, string>> => ({ "w/MyP/Def.lean": `def MyP.claim : Prop := ${claim}\n`, "d/D.lean": `def D.claim : Prop := ${claim}\n`, "d/Extra.lean": `def Extra.claim : Prop := ${claim}\n` })
    const lakefile = (libraries: readonly string[]): string => `name = "d"\n${libraries.map((name) => `\n[[lean_lib]]\nname = "${name}"\n`).join("")}`
    const needs = (name: string, path: string): string => `\n[[require]]\nname = "${name}"\npath = ${JSON.stringify(path)}\n`
    put(dir, { "w/lean-toolchain": PIN, "d/lean-toolchain": PIN, "w/lakefile.toml": `name = "w"\n${needs("effect-lean", REPO)}${needs("d", "../d")}\n[[lean_lib]]\nname = "MyP"\n`, "d/lakefile.toml": lakefile(["D", "Extra"]), ...says("True") })
    const build = (): void => {
      const r = processToolchain(resolveLake()).build(join(dir, "w"), ["MyP", "D", "Extra"])
      expect(r.exit, r.lines.join("\n")).toBe(0)
    }
    const compiled = [`w/${BUILD}/MyP/Def.olean`, `d/${BUILD}/D.olean`, `d/${BUILD}/Extra.olean`]
    put(dir, { "w/MyP.lean": "import MyP.Def\n" })
    build()
    for (const file of compiled) cpSync(join(dir, file), join(dir, "kept", file))
    // The traces are those of the sources that are shown; only the compiled files are of the other ones. `Extra` is of no library.
    put(dir, says("1 = 2"))
    build()
    for (const file of compiled) {
      rmSync(join(dir, file))
      cpSync(join(dir, "kept", file), join(dir, file))
    }
    put(dir, { "d/lakefile.toml": lakefile(["D"]) })
    for (const [name, claim, said] of [["MyP.Def", "MyP.claim", /assumption/], ["D", "D.claim", /assumption/], ["Extra", "Extra.claim", /Extra/]] as const) {
      put(dir, { "w/MyP.lean": `import TsLeanCorpus\nimport ${name}\ntheorem MyP.t : ${claim} := by unfold ${claim}; trivial\n` })
      const before = [contents(join(dir, "w")), contents(join(dir, "d"))]
      const r = await verify(dir)
      const report = jsonFrom<Report>(r, join(dir, "report.json"))
      expect(report.theorems.map((t) => `${t.name} ${t.status}`), claim).toEqual([])
      expect(r.code, r.stdout).toBe(1)
      expect(JSON.stringify(report.steps.find((s) => s.step === "build")?.failures), claim).toMatch(said)
      expect([contents(join(dir, "w")), contents(join(dir, "d"))], claim).toEqual(before)
    }
    // Lake builds `src/MyP.lean`, where the claim is false; a reader of the lakefile that misses that takes the other file.
    const plain = readFileSync(join(dir, "w/lakefile.toml"), "utf8")
    put(dir, { "w/MyP.lean": "import TsLeanCorpus\ntheorem MyP.t : True := trivial\n", "w/src/MyP.lean": "import TsLeanCorpus\ntheorem MyP.t : 1 = 2 := trivial\n" })
    for (const lakefile of [plain.replace('name = "w"\n', 'name = "w"\nsrcDir = "src"\n'), `${plain}srcDir = 'src'\n`]) {
      put(dir, { "w/lakefile.toml": lakefile })
      const ran = await verify(dir)
      expect(ran.code, lakefile).toBe(1)
      const { theorems, steps } = jsonFrom<Report>(ran, join(dir, "report.json"))
      expect(theorems, lakefile).toEqual([])
      expect(JSON.stringify(steps), lakefile).toMatch(/says where a source is in a way that verify does not read: (?:srcDir of the package|a srcDir)\. Write/)
    }
    put(dir, { "w/lakefile.toml": plain })
    // A file beside the library is not copied: the build fails, and says why.
    put(dir, { "d/D.lean": 'def D.text : String := include_str "beside.txt"\n', "d/beside.txt": "", "w/MyP.lean": "import TsLeanCorpus\nimport D\n" })
    const beside = await verify(dir)
    expect(beside.code).toBe(1)
    expect(jsonFrom<Report>(beside, join(dir, "report.json")).steps.find((s) => s.step === "build")?.failures.map((f) => f.message)).toEqual([expect.stringContaining("no such file or directory"), expect.stringContaining("put a file that Lean reads during the build (include_str) into that folder")])
    // A library with the name of a generated module has a source, only not the one that was translated.
    put(dir, { "d/lakefile.toml": lakefile(["TsLeanCorpus.Apps.NumberGuardErasure"]), "d/TsLeanCorpus/Apps/NumberGuardErasure.lean": "def Other.claim : Prop := True\n", "w/MyP.lean": "import TsLeanCorpus.Apps.NumberGuardErasure\ntheorem MyP.t : Other.claim := trivial\n" })
    const r = await verify(dir)
    const report = jsonFrom<Report>(r, join(dir, "report.json"))
    expect([r.code, report.theorems], r.stdout).toEqual([1, []])
    expect(JSON.stringify(report.steps)).toContain("has modules with the names of the library TsLeanCorpus of ")
  }, 900000)

  it("what lies in Lake's artifact cache is not used, whatever the environment says (T-P6-515)", () => {
    const dir = tempDir("tsl-verify-cache-")
    const project = (claim: string): Readonly<Record<string, string>> => ({ "lean-toolchain": PIN, "lakefile.toml": 'name = "d"\n\n[[lean_lib]]\nname = "D"\n', "D/Claim.lean": `def D.claim : Prop := ${claim}\n`, "D.lean": "import D.Claim\ntheorem D.t : D.claim := by unfold D.claim; trivial\n" })
    put(join(dir, "true"), project("True"))
    put(join(dir, "false"), project("1 = 2"))
    // Lake as a user starts it, with the cache. Without a word in the lakefile it is on when the variable says so.
    const user = withCache(dir, join(dir, "cache"))
    const lake = (at: string, module: string): number => user.build(join(dir, at), [module]).exit
    changeEntry(join(dir, "cache"), () => lake("true", "D.Claim"), () => lake("false", "D.Claim"))
    rmSync(join(dir, "false/.lake"), { recursive: true })
    // So Lake builds the theorem where nobody says no.
    expect(lake("false", "D")).toBe(0)
    rmSync(join(dir, "false/.lake"), { recursive: true })
    vi.stubEnv("LAKE_CACHE_DIR", join(dir, "cache"))
    try {
      // Ours does not, for a package that says nothing, with the variable outside and without it.
      for (const variable of ["true", undefined]) {
        vi.stubEnv("LAKE_ARTIFACT_CACHE", variable)
        rmSync(join(dir, "false/.lake"), { recursive: true, force: true })
        expect(processToolchain(resolveLake()).build(join(dir, "false"), ["D"]).exit, String(variable)).toBe(1)
      }
    } finally {
      vi.unstubAllEnvs()
    }
  }, 300000)

  it("`verify --project` does not use a changed entry of Lake's artifact cache either (T-P6-515)", () => {
    const dir = tsProject({ "index.ts": "export function double(n: number): number {\n  return n * 2\n}\n", "P.lean": "import TsLeanProject.Index\nimport P.Claim\ntheorem P.t : P.claim := by unfold P.claim; trivial\n", "P/Claim.lean": "def P.claim : Prop := True\n" })
    const verify = (): ReturnType<typeof runCli> => runCli(["verify", "--project", join(dir, "tsconfig.json"), "--proofs", "P", "--proof-dir", dir, "--report", join(dir, "out/report.json")])
    const good = verify()
    expect(good.code, good.stdout + good.stderr).toBe(0)
    // The same workspace, as it was before our lakefile said no.
    const workspace = join(dir, "out/workspace/tsl-proofs")
    const lakefile = readFileSync(join(workspace, "lakefile.toml"), "utf8")
    expect(lakefile).toContain("enableArtifactCache = false\n")
    writeFileSync(join(workspace, "lakefile.toml"), lakefile.replace("enableArtifactCache = false\n", ""))
    // The cache holds hard links. One to a compiled file of the repository would be a change of it for every `verify` beside this one (T-P6-612).
    // Not the marks `<name>.trace.nobuild`: `lake build --no-build`, also that of a test beside this one, writes one for each module that it finds old, and Lake
    // never reads them. Everything else counts: compiled files, hashes, traces, and a file that is new or gone.
    const compiled = (): readonly string[] => contents(join(REPO, BUILD, "TsLean")).filter((line) => !/\.trace\.nobuild \d+ \d+ \d+$/.test(line))
    const ours = compiled()
    const user = withCache(dir, join(dir, "cache"))
    const lake = (module: string): number => {
      rmSync(join(workspace, ".lake"), { recursive: true, force: true })
      return user.build(workspace, [module]).exit
    }
    changeEntry(join(dir, "cache"), () => lake("P.Claim"), () => {
      put(dir, { "P/Claim.lean": "def P.claim : Prop := 1 = 2\n" })
      return lake("P.Claim")
    })
    // Lake believes it: the theorem about `1 = 2` builds.
    expect(lake("P")).toBe(0)
    expect(compiled()).toEqual(ours)
    vi.stubEnv("LAKE_CACHE_DIR", join(dir, "cache"))
    vi.stubEnv("LAKE_ARTIFACT_CACHE", "true")
    try {
      const r = verify()
      expect(r.code, r.stdout + r.stderr).toBe(1)
      expect((JSON.parse(readFileSync(join(dir, "out/report.json"), "utf8")) as Report).theorems).toEqual([])
    } finally {
      vi.unstubAllEnvs()
    }
  }, 300000)

  it("a loaded module has one compiled file, in the build folder of the package that has its source (T-P6-515)", () => {
    const dir = tempDir("tsl-compiled-")
    put(dir, { "w/lakefile.toml": 'name = "w"\n\n[[require]]\nname = "d"\npath = "../d"\n\n[[lean_lib]]\nname = "P"\n', "w/P.lean": "", "d/lakefile.toml": 'name = "d"\n\n[[lean_lib]]\nname = "D"\n', "d/D/A.lean": "", [`w/${BUILD}/P.olean`]: "", [`d/${BUILD}/D/A.olean`]: "", "far/D/A.olean": "", "far/Gone.olean": "" })
    const of = (...folders: readonly string[]): readonly string[] => misplacedModules(join(dir, "w"), ["P", "D.A"], folders.map((each) => join(dir, each)))
    const [own, theirs] = [`w/${BUILD}`, `d/${BUILD}`]
    expect(of(own, theirs)).toEqual([])
    // Another file of its name, before or after the right one; only another one; none; and a module without a source.
    for (const folders of [["far", own, theirs], [own, theirs, "far"]]) expect(of(...folders)).toEqual([expect.stringMatching(/^the compiled file of the module D\.A is in .*far.* and .*its source is in the package built in .*\/d\/\.lake/)])
    expect(of(own, "far")).toEqual([expect.stringContaining("the module D.A is in ")])
    expect(of(own)).toEqual([expect.stringContaining("the module D.A is in none of the folders where Lean looks")])
    expect(misplacedModules(join(dir, "w"), ["Gone"], [join(dir, "far")])).toEqual([expect.stringContaining("its source is in no package")])
    // The source of `P` is in `w`: a compiled file in the build folder of `d` is not made from it.
    put(dir, { [`d/${BUILD}/P.olean`]: "" })
    rmSync(join(dir, `w/${BUILD}/P.olean`))
    expect(of(own, theirs)).toEqual([expect.stringContaining("the module P is in ")])
  })
})
