import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it, vi } from "vitest"
import { validateReport } from "../src/commands/verify.ts"
import { contents, PIN, put } from "./support/shipped-build.ts"
import { removeScratch, REPO, runCli, tempDir, tsProject } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanCorpus", "TsLeanProofs", "TsLeanJudge")

/* See `verify-shipped-build.test.ts`: a new project passes, and passes again. */

removeScratch()

describe("compiled files that came with a project (T-P6-513)", () => {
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
    expect(first.stdout).toMatch(/^verify: build: pass — lake build TsLeanCorpus MyP \(the code of the proofs ran behind a wall\): ok; \d+ declarations of \d+ modules read as plain data, without what \d+ extensions say there for tactics, the compiler and the printer$/m)
    // Neither names a folder of the machine, and the copies are gone.
    expect(text).not.toContain("tsl-lake-root-")
    expect(readdirSync(own).filter((name) => name.startsWith("tsl-lake-root-"))).toEqual([])
  }, 900000)
})
