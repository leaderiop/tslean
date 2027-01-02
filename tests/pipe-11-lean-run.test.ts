import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { emitModule } from "../src/emitLean.ts"
import { extractModule } from "../src/extract.ts"
import { formatLeanDiagnostic, leanRunText, reportLeanRun } from "../scripts/lib/lean-run.mjs"
import { TARGETS } from "../scripts/lib/old-compiled.mjs"
import { repositoryOfLinks, withLean } from "../packages/cli/test/support/fake-lake.ts"
import { runCommand } from "./support/run-command.mjs"

/** T-PIPE-11: the scripts and check steps reach Lean through the LeanToolchain port, which captures lake's output; a
 * step that used to stream it with `stdio: "inherit"` prints the run's diagnostics and lines when the build fails, so
 * its failure output keeps lake's text (the task's pitfall: do not swallow it). */

const REPO = resolve(import.meta.dirname, "..")

const run = (exit: number) => ({
  exit,
  diagnostics: [
    { file: "lean/TsLean/A.lean", line: 4, column: 15, severity: "error" as const, message: "Type mismatch\n  x\nhas type Nat" },
    { file: "lean/TsLean/B.lean", line: 1, column: 0, severity: "warning" as const, message: "unused variable" },
  ],
  lines: ["✖ [3/7] Building TsLean.A", "error: build failed"],
})

describe("scripts/lib/lean-run.mjs", () => {
  it("spells a diagnostic as lake prints it, the multi-line message whole", () => {
    expect(formatLeanDiagnostic(run(1).diagnostics[0])).toBe("error: lean/TsLean/A.lean:4:15: Type mismatch\n  x\nhas type Nat")
  })
  it("spells the name that Lean gives an error behind the severity", () => {
    expect(formatLeanDiagnostic({ ...run(1).diagnostics[1]!, severity: "error", name: "lean.invalidField" })).toBe("error(lean.invalidField): lean/TsLean/B.lean:1:0: unused variable")
  })
  it("the run's text is every diagnostic, then every other line", () => {
    expect(leanRunText(run(1))).toBe(
      ["error: lean/TsLean/A.lean:4:15: Type mismatch\n  x\nhas type Nat", "warning: lean/TsLean/B.lean:1:0: unused variable", "✖ [3/7] Building TsLean.A", "error: build failed"].join("\n"),
    )
    expect(leanRunText({ exit: 0, diagnostics: [], lines: [] })).toBe("")
  })
  describe("reportLeanRun", () => {
    afterEach(() => vi.restoreAllMocks())
    it("prints the text and then the heading to stderr when the run failed, and returns its exit code", () => {
      const err = vi.spyOn(console, "error").mockImplementation(() => {})
      expect(reportLeanRun(run(3), "lake build X failed")).toBe(3)
      expect(err.mock.calls).toEqual([[leanRunText(run(3))], ["lake build X failed"]])
    })
    it("prints nothing for a run that passed, even one with warnings", () => {
      const err = vi.spyOn(console, "error").mockImplementation(() => {})
      const log = vi.spyOn(console, "log").mockImplementation(() => {})
      expect(reportLeanRun(run(0), "lake build X failed")).toBe(0)
      expect(err).not.toHaveBeenCalled()
      expect(log).not.toHaveBeenCalled()
    })
    it("a failed run with no output prints the heading alone; no heading prints the text alone", () => {
      const err = vi.spyOn(console, "error").mockImplementation(() => {})
      expect(reportLeanRun({ exit: 1, diagnostics: [], lines: [] }, "h")).toBe(1)
      expect(reportLeanRun(run(2))).toBe(2)
      expect(err.mock.calls).toEqual([["h"], [leanRunText(run(2))]])
    })
  })
})

describe("the lake check steps print lake's failure text (a fake lake through TSL_LAKE)", () => {
  let dir = ""
  const saved = process.env.TSL_LAKE
  const cwd = process.cwd()
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "tsl-pipe-11-"))
    const lake = join(dir, "lake")
    // `lake env lean --version` answers the pinned version (step 50 checks it first); `lake env lean <file>` fails with
    // an error located in the file it was given; a build fails with one located error, one unlocated lake line, and the
    // target it was asked for, unless FAKE_BUILD_OK=1.
    writeFileSync(
      lake,
      [
        "#!/bin/sh",
        'if [ "$1" = env ] && [ "$3" = --version ]; then echo "Lean (version 4.34.0, x86_64-unknown-linux-gnu, commit 0, Release)"; exit 0; fi',
        'if [ "$1" = env ]; then echo "$3:1:0: error: unknown module prefix"; exit 3; fi',
        'if [ "$FAKE_BUILD_OK" = 1 ]; then exit 0; fi',
        'echo "error: lean/TsLean/Probe.lean:4:15: Type mismatch for $2"',
        'echo "error: build failed" >&2',
        "exit 7",
        "",
      ].join("\n"),
    )
    process.env.TSL_LAKE = withLean(lake)
    // The steps build in the working directory.
    process.chdir(repositoryOfLinks(dir))
  })
  afterAll(() => {
    process.chdir(cwd)
    if (saved === undefined) delete process.env.TSL_LAKE
    else process.env.TSL_LAKE = saved
    rmSync(dir, { recursive: true, force: true })
  })
  afterEach(() => vi.restoreAllMocks())

  for (const [step, target, heading] of [
    ["50-lake-tslean", "TsLean", "lake build TsLean failed"],
    ["51-lake-tslean-tests", "TsLean.Tests", "lake build TsLean.Tests failed"],
    ["52-lake-tslean-examples", "TsLean.Examples", "lake build TsLean.Examples failed"],
    ["75-lake-corpus", "TsLeanCorpus", "lake build TsLeanCorpus failed: at least one corpus module does not build"],
    ["76-lake-proofs", "TsLeanProofs", "lake build TsLeanProofs failed"],
    ["80-lake-oracle", "tsl-oracle", "lake build tsl-oracle failed"],
    ["80-old-compiled-files", "TsLean", `lake build ${TARGETS.join(" ")} failed`],
  ] as const) {
    it(`${step}: exits with lake's code and prints its diagnostic, its other lines and the step's heading`, async () => {
      const err = vi.spyOn(console, "error").mockImplementation(() => {})
      const mod = (await import(`../scripts/check-steps/${step}.mjs`)) as { run: () => number }
      expect(mod.run()).toBe(7)
      const printed = err.mock.calls.map((c) => String(c[0])).join("\n")
      expect(printed).toBe(`error: lean/TsLean/Probe.lean:4:15: Type mismatch for ${target}\nerror: build failed\n${heading}`)
    })
  }
})

describe("the scripts print lake's failure text through the port (a fake lake through TSL_LAKE)", () => {
  let dir = ""
  let lake = ""
  let links = ""
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "tsl-pipe-11-scripts-"))
    links = repositoryOfLinks(dir)
    lake = join(dir, "lake")
    // `FAKE_LEAN_SEEN=<file>`: keep a copy of the program `lake env lean <program>` was given.
    writeFileSync(
      lake,
      [
        "#!/bin/sh",
        'if [ "$1" = env ] && [ -n "$FAKE_LEAN_SEEN" ]; then cat "$3" >> "$FAKE_LEAN_SEEN"; fi',
        'if [ "$1" = env ] && [ "$FAKE_LEAN_OK" = 1 ]; then exit 0; fi',
        'if [ "$1" = env ]; then echo "$3:1:0: error: unknown module prefix"; exit 3; fi',
        'if [ "$FAKE_BUILD_OK" = 1 ]; then exit 0; fi',
        'echo "error: lean/TsLean/Probe.lean:4:15: Type mismatch for $2"',
        'echo "error: build failed" >&2',
        "exit 7",
        "",
      ].join("\n"),
    )
    chmodSync(lake, 0o755)
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const script = (file: string, args: readonly string[], env: Readonly<Record<string, string>> = {}, cwd: string = REPO) => {
    return runCommand(process.execPath, [join(REPO, file), ...args], { cwd, env: { ...process.env, TSL_LAKE: lake, ...env } })
  }
  /** A script that builds in the repository that it lies in: it is started as the one of {@link repositoryOfLinks}. */
  const building = (file: string, args: readonly string[], env: Readonly<Record<string, string>> = {}) =>
    runCommand(process.execPath, ["--preserve-symlinks-main", join(links, file), ...args], { cwd: links, env: { ...process.env, TSL_LAKE: lake, ...env } })

  it("gen-lean-tokens: a failed build stops the run with lake's text", () => {
    const r = building("scripts/gen-lean-tokens.mjs", ["--check"])
    expect(r.code).toBe(1)
    expect(r.stderr).toContain("lake build failed:\nerror: lean/TsLean/Probe.lean:4:15: Type mismatch for TsLean\nerror: build failed")
  })
  it("gen-lean-tokens: a failed token dump stops the run with lean's text, the private directory named", () => {
    const r = building("scripts/gen-lean-tokens.mjs", ["--check"], { FAKE_BUILD_OK: "1" })
    expect(r.code).toBe(1)
    expect(r.stderr).toContain("the token dump failed:\nerror: <tokens>/Tokens.lean:1:0: unknown module prefix")
  })
  it("test262-subset: a failed build is a Lean evaluation error (exit 2) with lake's text", () => {
    const r = building("scripts/test262-subset.mjs", [])
    expect(r.code).toBe(2)
    expect(r.stderr).toContain("test262-subset: lake build TsLean failed:\nerror: lean/TsLean/Probe.lean:4:15: Type mismatch for TsLean\nerror: build failed")
  })
  it("test262-subset: a failed driver is a Lean evaluation error (exit 2) with lean's text", () => {
    const r = building("scripts/test262-subset.mjs", [], { FAKE_BUILD_OK: "1" })
    expect(r.code).toBe(2)
    expect(r.stderr).toContain("test262-subset: the Lean driver failed:\nerror: <test262-driver>/T262Driver.lean:1:0: unknown module prefix")
  })

  /** extraction-dashboard on a one-file corpus (it reads the corpus and, with `--write`, writes its report under the working directory). */
  const dashboard = (env: Readonly<Record<string, string>>) => {
    const root = mkdtempSync(join(dir, "dashboard-"))
    const file = "fixtures/corpus/positive/SUB-R-010-spread-concat.ts"
    mkdirSync(dirname(join(root, file)), { recursive: true })
    mkdirSync(join(root, "fixtures/corpus/negative"), { recursive: true })
    cpSync(join(REPO, file), join(root, file))
    symlinkSync(join(REPO, "node_modules"), join(root, "node_modules")) // the extractor reads the effect version there
    const seen = join(root, "seen.lean")
    const r = script("spec/scripts/extraction-dashboard.ts", ["--write"], { ...env, FAKE_LEAN_SEEN: seen }, root)
    return { ...r, root, seen, elaborated: readFileSync(seen, "utf8"), generated: emitModule(extractModule(join(root, file))), report: JSON.parse(readFileSync(join(root, ".reports/data/extraction-dashboard.json"), "utf8")) as { positive: { extracted: number; compiled: number }; misfires: string[] } }
  }
  it("extraction-dashboard: generated Lean that does not compile is a misfire (exit 2) with lean's text", () => {
    const r = dashboard({})
    const misfire = "fixtures/corpus/positive/SUB-R-010-spread-concat.ts: extracted but the generated Lean FAILED TO COMPILE — error: <corpus-lean>/SUB-R-010-spread-concat.lean:1:0: unknown module prefix"
    expect(r.code).toBe(2)
    expect(r.stderr).toContain(`MISFIRE ${misfire}`)
    expect(r.report).toMatchObject({ positive: { extracted: 1, compiled: 0 }, misfires: [misfire] })
  })
  it("extraction-dashboard: the program Lean elaborates is the module generated from the corpus file", () => {
    const r = dashboard({ FAKE_LEAN_OK: "1" })
    expect(r.generated).toContain("def ")
    expect(r.elaborated).toBe(r.generated)
  })
  it("extraction-dashboard: generated Lean that compiles is counted (exit 0)", () => {
    const r = dashboard({ FAKE_LEAN_OK: "1" })
    expect(r.code).toBe(0)
    expect(r.report).toMatchObject({ positive: { extracted: 1, compiled: 1 }, misfires: [] })
  })
  it("extraction-dashboard: as a check it leaves its report untouched, twice, and is red when that is another one (T-P6-758)", () => {
    const { root, seen, code } = dashboard({ FAKE_LEAN_OK: "1" })
    expect(code).toBe(0)
    const recorded = join(root, ".reports/data/extraction-dashboard.json")
    const state = () => {
      const { mtimeNs, ctimeNs, ino } = statSync(recorded, { bigint: true })
      return [mtimeNs, ctimeNs, ino, readFileSync(recorded, "utf8")]
    }
    const check = () => script("spec/scripts/extraction-dashboard.ts", [], { FAKE_LEAN_OK: "1", FAKE_LEAN_SEEN: seen }, root)
    const made = state()
    expect([check().code, check().code]).toEqual([0, 0])
    expect(state()).toEqual(made)
    writeFileSync(recorded, readFileSync(recorded, "utf8").replace('"files": 1', '"files": 2'))
    const other = state()
    const red = check()
    expect(red.code).toBe(1)
    expect(red.stderr).toContain("run: node --experimental-strip-types spec/scripts/extraction-dashboard.ts --write")
    expect(state()).toEqual(other)
    rmSync(recorded)
    expect(check().code, "no report at all").toBe(1)
  })
})
