import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { reportDigest, validateReport } from "../src/commands/verify.ts"
import { compiledPackages } from "../src/lean/index.ts"
import { REPO, removeScratch, runCli, tempDir, tsProject } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"

/* Compiled files that came with a project (T-P6-513). Lake takes a compiled file for that of the source when the trace beside it says
 * so, and the replay through the kernel finds a wrong proof, not a definition that differs from its source. */

removeScratch()

const BUILD = ".lake/build/lib/lean"
const PIN = readFileSync(join(REPO, "lean-toolchain"), "utf8")
const put = (dir: string, files: Readonly<Record<string, string>>): void => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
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
    expect(refused.stdout).toMatch(/verify: build: fail — lake build TsLeanProject P: 1 error\(s\)/)
    // The traces are those of the program that is shown; only the compiled files are of the other one.
    const from = join(other.out, "workspace", BUILD)
    for (const name of ["Index.olean", "Index.ilean"]) cpSync(join(from, "TsLeanProject", name), join(shown.out, "workspace", BUILD, "TsLeanProject", name))
    mkdirSync(join(shown.dir, BUILD), { recursive: true })
    for (const name of ["P.olean", "P.ilean", "P.trace"]) cpSync(join(from, name), join(shown.dir, BUILD, name))
    const again = shown.run()
    expect(again.code, again.stdout + again.stderr).toBe(1)
    expect(again.stdout).toBe(refused.stdout)
    const report = JSON.parse(readFileSync(join(shown.out, "report.json"), "utf8")) as Report
    expect(report.theorems).toEqual([])
    expect(report.project).not.toHaveProperty("compiledBefore")
  }, 900000)

  it("without a proof library a project passes twice in one workspace", () => {
    const dir = tsProject({ "index.ts": "export function double(n: number): number {\n  return n * 2\n}\n" })
    const run = (): ReturnType<typeof runCli> => runCli(["verify", "--project", join(dir, "tsconfig.json"), "--report", join(dir, "out/report.json")])
    const [first, second] = [run(), run()]
    expect(first.code, first.stdout + first.stderr).toBe(0)
    expect(second.code, second.stdout + second.stderr).toBe(0)
    expect(second.stdout).toBe(first.stdout)
  }, 900000)

  it("with --lake-root the report and the terminal name the packages that were compiled before the run", () => {
    const dir = tempDir("tsl-verify-lake-root-")
    put(join(dir, "d"), { "lean-toolchain": PIN, "lakefile.toml": 'name = "d"\n\n[[lean_lib]]\nname = "D"\n', "D.lean": "theorem D.t : True := trivial\n" })
    put(join(dir, "w"), {
      "lean-toolchain": PIN,
      "lakefile.toml": `name = "w"\n\n[[require]]\nname = "effect-lean"\npath = ${JSON.stringify(REPO)}\n\n[[require]]\nname = "d"\npath = "../d"\n\n[[lean_lib]]\nname = "MyP"\n`,
      "MyP.lean": "import TsLeanCorpus\nimport D\ntheorem MyP.t : True := D.t\n",
    })
    // Whoever made it, and whatever is in it: Lake decides later whether to take it.
    put(join(dir, "d", BUILD), { "D.olean": "" })
    const file = join(dir, "report.json")
    const r = runCli(["verify", "--lake-root", join(dir, "w"), "--proofs", "MyP", "--report", file])
    expect(r.code, r.stdout + r.stderr).toBe(0)
    const report = JSON.parse(readFileSync(file, "utf8")) as Report
    expect(validateReport(report)).toEqual([])
    expect(report.project).toMatchObject({ compiledBefore: ["../d"] })
    expect(r.stdout).toMatch(/^verify: NOT CHECKED AGAINST THE SOURCES: the packages \.\.\/d \(from --lake-root\) were taken as already compiled\..*every theorem of this report rests on that \(b:compiled-before\)$/m)
    // The theorem is not plain PROVEN: it names what it rests on, on the terminal, in the report and in its digest.
    expect(r.stdout).toMatch(/^ {4}MyP\.t: PROVEN · rests on b:compiled-before$/m)
    expect(r.stdout).toMatch(/1 theorems: 1 PROVEN, each resting on b:compiled-before,/)
    expect(r.stdout).toMatch(/^verify: theorems: pass — 1 theorems in MyP, 1 PROVEN, each resting on b:compiled-before, 0 UNPROVEN/m)
    expect(report.theorems.map((t) => t.assumptions)).toEqual([["b:compiled-before"]])
    expect(report.assumptions.find((a) => a.id === "b:compiled-before")).toMatchObject({ kind: "compiled-before", level: "ASSUMED", statement: expect.stringContaining("the packages ../d (from --lake-root) were taken as already compiled: their content was not checked against their sources") })
    expect(reportDigest(readFileSync(file, "utf8"))).toMatchObject({ theorems: { "MyP.t": "PROVEN" }, onCompiledBefore: ["MyP.t"], register: { "b:compiled-before": "compiled-before" } })
    expect(validateReport({ ...report, theorems: report.theorems.map((t) => ({ ...t, assumptions: [] })) })).toEqual(["report.theorems[0].assumptions: missing b:compiled-before (project.compiledBefore names packages)"])
    // Now this run's own files lie there too: the next one cannot know who made them.
    expect(compiledPackages(join(dir, "w"), REPO, [join(dir, "w", BUILD), join(dir, "d", BUILD), join(REPO, BUILD)])).toEqual([".", "../d"])
    expect(validateReport({ ...report, project: { ...report.project, compiledBefore: "../d" } })).toEqual(["report.project.compiledBefore: not a string array"])
    // The first run found no manifest and passed: the file is there before the files are recorded, so it is no change. The next passes too.
    const again = runCli(["verify", "--lake-root", join(dir, "w"), "--proofs", "MyP", "--report", file])
    expect(again.code, again.stdout + again.stderr).toBe(0)
    expect((JSON.parse(readFileSync(file, "utf8")) as Report).project).toMatchObject({ compiledBefore: [".", "../d"] })
  }, 900000)

  it("a package has compiled files when any file below its build folder is one; the repository is ours", () => {
    const dir = tempDir("tsl-compiled-")
    put(dir, { [`${BUILD}/A/B/C.olean`]: "", [`e/${BUILD}/A.trace`]: "", "f/out/A.olean": "", [`g/${BUILD}/A.olean`]: "" })
    const of = (folders?: readonly string[]): readonly string[] => compiledPackages(dir, join(dir, "g"), folders)
    expect(of()).toEqual(["."])
    // A link is not entered (this one would never end), and what is behind it is not taken for something this run compiled.
    symlinkSync("..", join(dir, `e/${BUILD}/up`))
    expect(of([join(dir, `e/${BUILD}`)])).toEqual(["e"])
    rmSync(join(dir, `e/${BUILD}/up`))
    // A build folder with another name is shown as it is.
    expect(of([BUILD, `e/${BUILD}`, "f/out", `g/${BUILD}`, "missing"].map((each) => join(dir, each)))).toEqual([".", "f/out"])
  })
})
