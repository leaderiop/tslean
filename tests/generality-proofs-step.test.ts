// T-P6-51: check-step 89 re-runs `ts-lean verify --project --proofs` for each generality proof library and fails,
// naming the theorem, when one stops checking. The last test runs the real verify (lake included) on a broken proof, so
// the file is a SPAWNING_TESTS entry. The committed libraries are verified by the step itself, in every check (T-P6-403).
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import { judge, LIBRARIES, plan, PROOF_ROOT, run, title, verifyArgv } from "../scripts/check-steps/89-generality-proofs.mjs"
import { skipsStep } from "../scripts/lib/check-profile.mjs"
import { sharedLean } from "./support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")
const scratch: string[] = []
const tempDir = (prefix: string): string => {
  const d = mkdtempSync(join(tmpdir(), prefix))
  scratch.push(d)
  return d
}
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

const passingReport = () => ({
  verdict: "pass",
  steps: [
    { step: "build", status: "pass", failures: [] },
    { step: "theorems", status: "pass", failures: [] },
  ],
  theorems: [{ name: "P.a", status: "PROVEN" }, { name: "P.b", status: "PROVEN" }],
})

/** A proof root with the given files (paths relative to it). */
function proofTree(files: Record<string, string>): string {
  const root = tempDir("tsl-p651-tree-")
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true })
    writeFileSync(join(root, rel), body)
  }
  return root
}

const TABLE = { A: { lib: "PA", tsconfig: "fixtures/a/tsconfig.json" } }

describe("check-step 89 (generality proof libraries, T-P6-51)", () => {
  it("its title names the generality proof libraries", () => {
    expect(title).toMatch(/generality proof libraries/)
  })

  it("maps library A to SemverProofs over std-semver and B to TempoProofs over tempo, and the committed tree plans exactly those", () => {
    expect(LIBRARIES).toEqual({
      A: { lib: "SemverProofs", tsconfig: "fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json" },
      B: { lib: "TempoProofs", tsconfig: "fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json" },
    })
    const { jobs, problems } = plan(join(REPO, PROOF_ROOT))
    expect(problems).toEqual([])
    expect(jobs.map((j: { name: string; lib: string }) => [j.name, j.lib])).toEqual([["A", "SemverProofs"], ["B", "TempoProofs"]])
  })

  describe("plan fails closed", () => {
    it("a directory with a library but no table row is a problem", () => {
      const { jobs, problems } = plan(proofTree({ "A/PA.lean": "", "B/PB.lean": "" }), TABLE)
      expect(jobs.map((j: { name: string }) => j.name)).toEqual(["A"])
      expect(problems).toEqual([expect.stringMatching(/^B: holds PB\.lean but has no row in LIBRARIES/)])
    })

    it("a row whose library file is missing is a problem", () => {
      const { jobs, problems } = plan(proofTree({ "A/Other.lean": "" }), TABLE)
      expect(jobs).toEqual([])
      expect(problems).toEqual([expect.stringMatching(/^A: LIBRARIES names PA, but PA\.lean is not in the directory/)])
    })

    it("a stray top-level .lean beside the library is a problem", () => {
      const { problems } = plan(proofTree({ "A/PA.lean": "", "A/Stray.lean": "", "A/PA/Sub.lean": "" }), TABLE)
      expect(problems).toEqual([expect.stringMatching(/^A: Stray\.lean beside PA\.lean is not part of the library PA/)])
    })

    it("a row whose directory is gone is a problem", () => {
      const { problems } = plan(proofTree({ "README.md": "" }), TABLE)
      expect(problems).toEqual([expect.stringMatching(/^A: LIBRARIES has a row, but A\/ is not under the proof root/)])
    })

    it("a directory without a top-level .lean holds no library and is ignored", () => {
      const { jobs, problems } = plan(proofTree({ "A/PA.lean": "", "C/notes.md": "" }), TABLE)
      expect(problems).toEqual([])
      expect(jobs.map((j: { name: string }) => j.name)).toEqual(["A"])
    })

    it("run returns 1 on a plan problem without spawning anything", () => {
      const lines: string[] = []
      let spawned = 0
      const status = run({ proofDir: proofTree({ "B/PB.lean": "" }), table: TABLE, spawn: () => ((spawned += 1), { status: 0 }), log: (l: string) => lines.push(l) })
      expect(status).toBe(1)
      expect(spawned).toBe(0)
      expect(lines.join("\n")).toMatch(/B: holds PB\.lean/)
    })
  })

  describe("judge", () => {
    it("passes a report with verdict pass, theorems step pass and every theorem PROVEN", () => {
      expect(judge(passingReport())).toEqual([])
    })

    it("fails on a verdict other than pass", () => {
      expect(judge({ ...passingReport(), verdict: "fail" })).toEqual(["verdict fail, expected pass"])
    })

    it("fails when the theorems step did not pass or is missing", () => {
      const skipped = passingReport()
      skipped.steps[1] = { step: "theorems", status: "skipped", failures: [] }
      expect(judge(skipped)).toEqual(["theorems step skipped, expected pass"])
      expect(judge({ ...passingReport(), steps: [{ step: "build", status: "pass", failures: [] }] })).toEqual(["theorems step missing, expected pass"])
    })

    it("fails on an UNPROVEN theorem, naming it", () => {
      const r = passingReport()
      r.theorems[1] = { name: "P.b", status: "UNPROVEN" }
      expect(judge(r)).toEqual(["theorem P.b is UNPROVEN, expected PROVEN"])
    })

    it("fails on a report with no theorem", () => {
      expect(judge({ ...passingReport(), theorems: [] })).toEqual(["no theorem in the report: the library proves nothing the gate can read"])
    })

    it("names each theorem a step failure blames, once", () => {
      const failure = { theorem: "foo_refl", message: "Tactic `rfl` failed" }
      const r = passingReport()
      r.steps[0] = { step: "build", status: "fail", failures: [failure, failure] as never[] }
      expect(judge(r)).toEqual(["build fails in theorem foo_refl: Tactic `rfl` failed"])
    })

    it("rejects a non-object report", () => {
      expect(judge(null)).toEqual(["the report is not a JSON object"])
    })
  })

  describe("run with an injected verify", () => {
    const job = { name: "A", lib: "PA", tsconfig: "fixtures/a/tsconfig.json" }
    const fakeVerify = (status: number, report: unknown) => {
      const calls: string[][] = []
      const spawn = (_cmd: string, args: string[]) => {
        calls.push(args)
        const out = args[args.indexOf("--report") + 1] as string
        if (report !== undefined) writeFileSync(out, JSON.stringify(report))
        return { status }
      }
      return { calls, spawn }
    }

    it("runs one verify per library with --project, --proofs, --proof-dir, --report under the work dir and --gate", () => {
      const tree = proofTree({ "A/PA.lean": "" })
      const work = tempDir("tsl-p651-work-")
      const v = fakeVerify(0, passingReport())
      const lines: string[] = []
      expect(run({ root: REPO, proofDir: tree, table: TABLE, workDir: work, spawn: v.spawn, log: (l: string) => lines.push(l) })).toBe(0)
      expect(v.calls).toEqual([verifyArgv({ ...job, dir: join(tree, "A") }, REPO, join(work, "A"))])
      const args = v.calls[0] as string[]
      expect(args.slice(2, 9)).toEqual(["verify", "--project", "fixtures/a/tsconfig.json", "--proofs", "PA", "--proof-dir", args[8]])
      expect(args.slice(-1)).toEqual(["--gate"])
      expect(lines).toEqual([expect.stringMatching(/A \(PA, fixtures\/a\/tsconfig\.json\): pass, 2 theorems PROVEN/)])
    })

    it("fails on a non-zero verify exit even with a passing report", () => {
      const v = fakeVerify(1, passingReport())
      const lines: string[] = []
      expect(run({ root: REPO, proofDir: proofTree({ "A/PA.lean": "" }), table: TABLE, workDir: tempDir("tsl-p651-work-"), spawn: v.spawn, log: (l: string) => lines.push(l) })).toBe(1)
      expect(lines.join("\n")).toMatch(/verify exited 1/)
    })

    it("fails on exit 0 with a failing report", () => {
      const r = passingReport()
      r.theorems[0] = { name: "P.a", status: "UNPROVEN" }
      const lines: string[] = []
      expect(run({ root: REPO, proofDir: proofTree({ "A/PA.lean": "" }), table: TABLE, workDir: tempDir("tsl-p651-work-"), spawn: fakeVerify(0, r).spawn, log: (l: string) => lines.push(l) })).toBe(1)
      expect(lines.join("\n")).toMatch(/theorem P\.a is UNPROVEN/)
    })

    it("fails on exit 0 with no report", () => {
      const lines: string[] = []
      expect(run({ root: REPO, proofDir: proofTree({ "A/PA.lean": "" }), table: TABLE, workDir: tempDir("tsl-p651-work-"), spawn: fakeVerify(0, undefined).spawn, log: (l: string) => lines.push(l) })).toBe(1)
      expect(lines.join("\n")).toMatch(/verify exited 0 but wrote no report/)
    })

    it("passes with no library at all", () => {
      const lines: string[] = []
      expect(run({ root: REPO, proofDir: proofTree({}), table: {}, spawn: () => { throw new Error("no spawn expected") }, log: (l: string) => lines.push(l) })).toBe(0)
      expect(lines.join("\n")).toMatch(/nothing to verify/)
    })
  })

  describe("the committed libraries (T-P6-03a's SemverProofs, T-P6-03b's TempoProofs) are the step's own work", () => {
    // `scripts/run-check.mjs` calls `run()` with nothing, so what the defaults ask for is what each check verifies.
    const asked = (status: number) => {
      const calls: { readonly command: string; readonly args: string[]; readonly cwd: string }[] = []
      const work = tempDir("tsl-p651-work-")
      const spawn = (command: string, args: string[], options: { readonly cwd: string }) => {
        calls.push({ command, args, cwd: options.cwd })
        writeFileSync(args[args.indexOf("--report") + 1] as string, JSON.stringify(passingReport()))
        return { status }
      }
      return { calls, work, exit: run({ workDir: work, spawn, log: () => {} }) }
    }

    it("by default the step verifies both, with their proofs and as a gate, from the root of the repository", () => {
      const { calls, work, exit } = asked(0)
      expect(exit).toBe(0)
      const verify = (name: string, lib: string, tsconfig: string) => ({
        command: process.execPath,
        cwd: REPO.replace(/\/$/, ""),
        args: ["--experimental-strip-types", "packages/cli/src/main.ts", "verify", "--project", tsconfig, "--proofs", lib, "--proof-dir", `proof/TsLeanProofs/Generality/${name}`, "--report", join(work, name, "report.json"), "--gate"],
      })
      expect(calls).toEqual([
        verify("A", "SemverProofs", "fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json"),
        verify("B", "TempoProofs", "fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json"),
      ])
      expect(asked(1).exit, "a verify that fails fails the step").toBe(1)
    })

    it("no profile of the check skips the step, and the check calls it with nothing", () => {
      for (const profile of ["ci", "deferred", "local"]) expect(skipsStep(profile, "89-generality-proofs"), profile).toBe(false)
      expect(readFileSync(join(REPO, "scripts/run-check.mjs"), "utf8")).toContain("await step.run())")
    })
  })

  describe("the real verify", () => {
    it("fails, naming the theorem, on a probe copy where one proof is broken", () => {
      const probeRoot = tempDir("tsl-p651-probe-")
      cpSync(join(REPO, PROOF_ROOT, "A"), join(probeRoot, "A"), { recursive: true })
      const file = join(probeRoot, "A", "SemverProofs.lean")
      const source = readFileSync(file, "utf8")
      const statement = "compareNumber a a = pure (JsNum.int 0) := by"
      expect(source, "the probe edits compareNumber_refl's statement; update the probe if the proof moved").toContain(statement)
      writeFileSync(file, source.replace(statement, "compareNumber a a = pure (JsNum.int 1) := by"))
      const lines: string[] = []
      const status = run({ proofDir: probeRoot, table: { A: LIBRARIES.A }, workDir: tempDir("tsl-p651-real-"), log: (l: string) => lines.push(l) })
      expect(status).not.toBe(0)
      expect(lines.join("\n")).toMatch(/build fails in theorem compareNumber_refl/)
      expect(lines.join("\n")).toMatch(/verdict fail, expected pass/)
    }, 600_000)
  })
})
