import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, join, resolve } from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { PROGRAM_SOURCES, appCorpus } from "../packages/cli/test/support/drt-post-state-program.ts"

/** T-PIPE-11: drt-mutation builds its scratch oracle through the LeanToolchain port (D-12 L1). `main()` runs in process
 * on a light corpus-shaped root with its REAL build and a fake lake (`TSL_LAKE`); the DRT run is stubbed to answer no
 * report, so a run always stops at the unmutated baseline: no Lean is built, no gate is started and no mutant is run. */

const REPO = resolve(import.meta.dirname, "..")

describe("drt-mutation: the oracle build goes through the LeanToolchain port (a fake lake through TSL_LAKE)", () => {
  let dir = ""
  let lake = ""
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "tsl-pipe-11-drt-"))
    lake = join(dir, "lake")
    writeFileSync(
      lake,
      [
        "#!/bin/sh",
        'pwd -P >> "$FAKE_LAKE_CWD"',
        'if [ "$FAKE_LAKE" = killed ]; then kill -9 $$; fi',
        'if [ "$FAKE_LAKE" = ok ]; then exit 0; fi',
        'echo "error: lean/TsLean/Probe.lean:4:15: Type mismatch for $2"',
        'echo "error: build failed" >&2',
        "exit 7",
        "",
      ].join("\n"),
    )
    chmodSync(lake, 0o755)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  /** A corpus-shaped root holding the synthetic backward program as an app (no lake files). */
  const corpusRoot = (): string => {
    const root = mkdtempSync(join(dir, "root-"))
    for (const [rel, text] of Object.entries(appCorpus().lean)) {
      mkdirSync(dirname(join(root, "lean", rel)), { recursive: true })
      writeFileSync(join(root, "lean", rel), text)
    }
    for (const rel of PROGRAM_SOURCES) {
      mkdirSync(dirname(join(root, rel)), { recursive: true })
      cpSync(join(REPO, rel), join(root, rel))
    }
    return root
  }
  /** `main()` of a fresh copy of the script (it resolves the toolchain once) up to the unmutated baseline. */
  const baseline = async (fake: "ok" | "failed" | "killed", tslLake: string = lake) => {
    vi.stubEnv("TSL_LAKE", tslLake)
    vi.stubEnv("FAKE_LAKE", fake)
    vi.resetModules()
    const { main } = await import("../scripts/drt-mutation.mjs")
    const root = corpusRoot()
    const cwds = join(root, "lake-cwd.txt")
    vi.stubEnv("FAKE_LAKE_CWD", cwds)
    vi.spyOn(console, "log").mockImplementation(() => {})
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    const drt = vi.fn(async () => ({ code: 2, report: null, log: "stub: no report" }))
    const code = await main(["--root", root, "--out", join(root, "out.json"), "--only", "apps/backward.ts#bump:const+1:0", "--jobs", "1"], { drt })
    return { code, cwds, drtRuns: drt.mock.calls.length, stderr: err.mock.calls.map((c) => String(c[0])).join("\n") }
  }

  it("a failed oracle build stops the run (exit 2) with lake's text", async () => {
    expect(await baseline("failed")).toMatchObject({
      code: 2,
      drtRuns: 0,
      stderr: "drt-mutation: the unmutated scratch oracle does not build:\nerror: lean/TsLean/Probe.lean:4:15: Type mismatch for tsl-oracle\nerror: build failed",
    })
  })
  it("a lake killed by a signal is a failed build whose log names the signal, not a crash", async () => {
    const r = await baseline("killed")
    expect(r).toMatchObject({ code: 2, drtRuns: 0 })
    expect(r.stderr).toBe(`drt-mutation: the unmutated scratch oracle does not build:\nLeanToolchainError: lake was terminated by SIGKILL (${lake} build tsl-oracle)`)
  })
  it("a build that passes goes on to the unmutated DRT run", async () => {
    const r = await baseline("ok")
    expect(r).toMatchObject({ code: 2, drtRuns: 1 })
    expect(r.stderr).toContain("the UNMUTATED oracle fails the gate; mutants cannot be scored:\nstub: no report")
  })
  it("the oracle is built once, in the scratch tree, never in the repository or the corpus root", async () => {
    const r = await baseline("ok")
    const cwds = readFileSync(r.cwds, "utf8").trimEnd().split("\n")
    expect(cwds).toHaveLength(1)
    expect(dirname(cwds[0]!)).toBe(realpathSync(tmpdir()))
    expect(basename(cwds[0]!)).toMatch(/^tsl-drt-mutation-[A-Za-z0-9]{6}$/)
  })
  it("a missing toolchain is an error of its own, never a failed build", async () => {
    await expect(baseline("ok", "/nonexistent/lake")).rejects.toThrow("the Lean toolchain is missing: tried TSL_LAKE=/nonexistent/lake")
  })
})
