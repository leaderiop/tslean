import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { DEFAULT_SEED, parseDrtArgs } from "../src/commands/drt.ts"
import { readTsirGoldens } from "../src/corpus.ts"
import { LeanToolchainError } from "../src/lean/index.ts"
import type { LeanRun, LeanToolchain } from "../src/lean/index.ts"
import { NIGHTLY_MIN_TOTAL, PR_CASES, buildOracle, corpusFunctions, isOracleCommand, profileCases } from "../src/pipeline/drt-corpus.ts"

/* T-P4-05: `ts-lean drt` argument parsing and the corpus it runs. The gate
 * itself is exercised by packages/drt/test/run.test.ts and check-step
 * 80-drt-pr. */

const REPO = resolve(import.meta.dirname, "../../..")

describe("ts-lean drt arguments", () => {
  it("defaults: the PR profile, the fixed seed, one lane, a 5 s timeout, reports under .reports/tsl/drt", () => {
    expect(parseDrtArgs([])).toMatchObject({ profile: "pr", seed: DEFAULT_SEED, cases: null, jobs: 1, timeoutMs: 5000, build: true, out: ".reports/tsl/drt", verbose: false, bench: false })
    expect(PR_CASES).toBe(200)
  })

  it("parses every option, seeds in decimal or hex", () => {
    const a = parseDrtArgs(["--profile", "nightly", "--seed", "0x10", "--cases", "7", "--only", "v:apps/x.ts#f", "--only", "v:apps/y.ts", "--jobs", "3", "--timeout", "900", "--oracle", "o", "--no-build", "--out", "d", "--root", "r", "--tsir", "t", "--bench", "--verbose", "--shard", "1/3"])
    expect(a).toMatchObject({ profile: "nightly", seed: 16, cases: 7, only: ["v:apps/x.ts#f", "v:apps/y.ts"], jobs: 3, timeoutMs: 900, oracle: "o", build: false, out: "d", root: "r", tsir: "t", bench: true, verbose: true, shard: { index: 1, count: 3 } })
    expect(parseDrtArgs(["--seed", "42"])).toMatchObject({ seed: 42 })
  })

  it("refuses bad input with a message (exit 2 in the command)", () => {
    for (const argv of [["--profile", "weekly"], ["--seed", "-1"], ["--seed", "0x1ffffffff"], ["--cases", "0"], ["--jobs", "0"], ["--timeout", "5"], ["--only"], ["--wat"], ["--shard", "3/3"], ["--shard", "x"]]) {
      expect(typeof parseDrtArgs(argv), argv.join(" ")).toBe("string")
    }
  })
})

describe("the corpus as the DRT run sees it", () => {
  it("every oracle entry, with its effect summary and TypeScript file", () => {
    const modules = readTsirGoldens(join(REPO, "fixtures/golden/tsir")).modules.filter((m) => m.path.startsWith("apps/"))
    const { functions, literals } = corpusFunctions(modules, join(REPO, "fixtures"))
    const expected = modules.flatMap((m) => [...m.functions, ...m.constants].map((d) => d.id as string)).sort()
    expect(functions.map((f) => f.key).sort()).toEqual(expected)
    const evalTree = functions.find((f) => f.key === "v:apps/predicate-tree.ts#evalTree")!
    expect(evalTree).toMatchObject({ exported: true, refused: null, mutatesParams: [], mutatesCaptures: false, async: false, modulePath: join(REPO, "fixtures/apps/predicate-tree.ts") })
    // Literal pools reach string-keyed branches (`tag === "compare"`) and the sentinel spellings.
    expect(literals.get("apps/predicate-tree.ts")!.strings).toEqual(expect.arrayContaining(["compare", "NaN", "+Inf", "-Inf"]))
  })

  it("cases per function come from the profile over the WHOLE corpus, so `--only` (a divergence's replay command) re-runs exactly the cases of the full run", () => {
    const modules = readTsirGoldens(join(REPO, "fixtures/golden/tsir")).modules.filter((m) => m.path.startsWith("apps/"))
    const { functions } = corpusFunctions(modules, join(REPO, "fixtures"))
    const runnable = functions.filter((f) => f.exported && f.refused === null && f.mutatesParams.length === 0)
    const withParams = runnable.filter((f) => f.kind === "function" && f.params.length > 0).length
    const nightly = profileCases("nightly", null, functions)
    expect(nightly).toBe(Math.ceil((NIGHTLY_MIN_TOTAL - (runnable.length - withParams)) / withParams))
    // Before: `--only f` divided the nightly floor by ONE function (10⁶ cases for it: out of memory).
    expect(nightly).toBeLessThan(NIGHTLY_MIN_TOTAL / 10)
    expect(profileCases("pr", null, functions)).toBe(PR_CASES)
    expect(profileCases("nightly", 7, functions)).toBe(7)
  })
})

describe("buildOracle: the one way to build the oracle (T-PIPE-05)", () => {
  const withRoot = <T>(use: (root: string) => T): T => {
    const root = mkdtempSync(join(tmpdir(), "tsl-build-oracle-"))
    try {
      writeFileSync(join(root, "lean-toolchain"), "leanprover/lean4:4.34.0\n")
      return use(root)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }
  const memory = (build: LeanRun | Error, version = "Lean (version 4.34.0, x86_64-apple-darwin, commit abc, Release)"): LeanToolchain & { readonly builds: string[][] } => {
    const builds: string[][] = []
    return {
      id: "recorded:memory",
      builds,
      build: (_workspace, targets) => {
        builds.push([...targets])
        if (build instanceof Error) throw build
        return build
      },
      elaborate: () => { throw new Error("not used") },
      version: () => version,
    }
  }

  it("a passing build is the executable under .lake/build/bin, built once, target tsl-oracle", () => withRoot((root) => {
    const tc = memory({ exit: 0, diagnostics: [], lines: [] })
    const r = buildOracle(tc, root)
    expect(isOracleCommand(r)).toBe(true)
    expect(r).toEqual({ command: join(root, ".lake/build/bin/tsl-oracle"), args: [], cwd: root })
    expect(tc.builds).toEqual([["tsl-oracle"]])
  }))

  it("a failing build is a failed build outcome carrying the diagnostics and the output, and does not throw", () => withRoot((root) => {
    const r = buildOracle(memory({ exit: 1, diagnostics: [{ severity: "error", file: "TsLean/A.lean", line: 3, column: 4, message: "unknown identifier" }], lines: ["error: build failed"] }), root)
    expect(isOracleCommand(r)).toBe(false)
    expect(r).toMatchObject({ step: "build", status: "fail", value: null })
    expect((r as { detail: string }).detail).toBe("lake build tsl-oracle failed (exit 1):\nerror: TsLean/A.lean:3:4: unknown identifier\nerror: build failed")
  }))

  it("an unusable toolchain (wrong version, could not run) is a failed outcome too, and no build is attempted for a wrong version", () => withRoot((root) => {
    const wrong = memory({ exit: 0, diagnostics: [], lines: [] }, "Lean (version 4.0.0, x, commit abc, Release)")
    const mismatch = buildOracle(wrong, root)
    expect(mismatch).toMatchObject({ step: "build", status: "fail" })
    expect((mismatch as { detail: string }).detail).toContain("not the pinned version")
    expect(wrong.builds).toEqual([])
    const broken = buildOracle(memory(new LeanToolchainError("spawn failed", ["lake", "build"])), root)
    expect(broken).toMatchObject({ step: "build", status: "fail" })
    expect((broken as { detail: string }).detail).toContain("spawn failed")
  }))

  it("any other error is a defect and propagates", () => withRoot((root) => {
    expect(() => buildOracle(memory(new TypeError("bug")), root)).toThrow("bug")
  }))
})
