import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it, vi } from "vitest"
import { BUILD, changeEntry, contents, put, withCache } from "./support/shipped-build.ts"
import { removeScratch, REPO, runCli, tsProject } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanCorpus", "TsLeanProofs", "TsLeanJudge")

/* See `verify-shipped-build.test.ts`: the rows of `ts-lean verify --project`, on the command line. */

removeScratch()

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
})
