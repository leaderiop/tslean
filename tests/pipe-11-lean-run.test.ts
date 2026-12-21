import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { formatLeanDiagnostic, leanRunText, reportLeanRun } from "../scripts/lib/lean-run.mjs"

/** T-PIPE-11: the scripts and check steps reach Lean through the LeanToolchain port, which captures lake's output; a
 * step that used to stream it with `stdio: "inherit"` prints the run's diagnostics and lines when the build fails, so
 * its failure output keeps lake's text (the task's pitfall: do not swallow it). */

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
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "tsl-pipe-11-"))
    const lake = join(dir, "lake")
    // `lake env lean --version` answers the pinned version (step 50 checks it first); every build fails with one
    // located error, one unlocated lake line, and the target it was asked for.
    writeFileSync(
      lake,
      [
        "#!/bin/sh",
        'if [ "$1" = env ]; then echo "Lean (version 4.34.0, x86_64-unknown-linux-gnu, commit 0, Release)"; exit 0; fi',
        'echo "error: lean/TsLean/Probe.lean:4:15: Type mismatch for $2"',
        'echo "error: build failed" >&2',
        "exit 7",
        "",
      ].join("\n"),
    )
    chmodSync(lake, 0o755)
    process.env.TSL_LAKE = lake
  })
  afterAll(() => {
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
