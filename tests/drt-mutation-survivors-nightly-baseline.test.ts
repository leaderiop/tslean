import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it, vi } from "vitest"
import { PROGRAM_SOURCES, appCorpus } from "../packages/cli/test/support/drt-post-state-program.ts"
import { main } from "../scripts/drt-mutation.mjs"

/* T-P4-28 review, F1: the nightly baseline of the PR-survivor escalation must run against an oracle built from the
 * UNMUTATED sources. The baseline runs in the first scratch tree, where corpus mutants also run, and a mutant run restores
 * the sources but not the binary; without a rebuild the "unmutated" nightly baseline is the last mutant built there.
 *
 * `main()` is run in-process on a light corpus-shaped root with its `build` and `drt` seams stubbed: the stub build
 * records the corpus sources of the tree it builds, and the stub DRT run records which sources the tree's binary was
 * built from and answers a passing report in which the mutant survives (so it is escalated). Nothing is built or
 * spawned. */

const REPO = resolve(import.meta.dirname, "..")
const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})

/** A corpus-shaped root holding the synthetic backward program as an app (no lake files: nothing is built). */
function lightRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "tsl-drt-nightly-root-"))
  scratch.push(root)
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

/** The corpus Lean sources of scratch tree `dir` (what its oracle would be built from). */
function sources(dir: string): string {
  const apps = join(dir, "lean/TsLeanCorpus/Apps")
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith(".lean") ? [`${join(d, e.name)}\n${readFileSync(join(d, e.name), "utf8")}`] : []))
  return walk(apps).sort().join("\0")
}

interface Call { readonly profile: string; readonly dir: string; readonly builtFrom: string | undefined }

/** A passing DRT report of `profile` over the declaration keys `keys`: each has compared cases and nothing diverges. */
function passing(profile: string, modules: readonly string[], keys: readonly string[]): unknown {
  return {
    format: "tsl-drt-report/1", modules: modules.map((path) => ({ path, tsirHash: "a".repeat(64) })), profile, seed: 7, casesPerFunction: 10, timeoutMs: 5000, verdict: "pass",
    totals: { functions: keys.length, cases: 10 * keys.length, agree: 10 * keys.length, ok: 10 * keys.length, throw: 0, outOfModel: 0, outside: {}, divergences: 0, flaky: 0, harness: 0 },
    functions: keys.map((key) => ({ key, seed: 1, cases: 10, distinctInputs: 10, ok: 10, throw: 0, outOfModel: 0, outside: {}, outOfModelRatio: 0, divergences: 0, harness: 0 })),
    notRun: [], warnings: [], blindSpots: [], divergences: [], harness: [],
  }
}

/** `main(argv)` on a light root with stubbed seams; `failBuild` (1-based) makes that build fail. Resolves to the exit
 * code, every DRT call in order, and what was printed on stderr. */
async function runWithStubs(argv: readonly string[], failBuild: number | null = null): Promise<{ code: number; calls: Call[]; stderr: string }> {
  const root = lightRoot()
  const built = new Map<string, string>()
  const calls: Call[] = []
  let builds = 0
  const build = async (dir: string) => {
    builds += 1
    if (builds === failBuild) return { ok: false, log: "error: stub build failure" }
    built.set(dir, sources(dir))
    return { ok: true, log: "" }
  }
  const drt = async (_repo: string, _root: string, dir: string, modules: readonly string[], args: { profile: string }) => {
    calls.push({ profile: args.profile, dir, builtFrom: built.get(dir) })
    // Every declaration of the modules is compared, so the mutant's declaration is reached and it is judged `survived`.
    const keys = modules.flatMap((m) => [...sources(dir).matchAll(/^def\s+([^\s{(:]+)/gm)].map((d) => `v:${m}#${d[1]}`))
    return { code: 0, report: passing(args.profile, modules, [...new Set(keys)].sort()), log: "" }
  }
  const out = join(mkdtempSync(join(tmpdir(), "tsl-drt-nightly-out-")), "report.json")
  scratch.push(dirname(out))
  const log = vi.spyOn(console, "log").mockImplementation(() => {})
  const error = vi.spyOn(console, "error").mockImplementation(() => {})
  try {
    const code = await main([...argv, "--root", root, "--out", out], { build, drt })
    return { code, calls, stderr: error.mock.calls.map((c) => String(c[0])).join("\n") }
  } finally {
    log.mockRestore()
    error.mockRestore()
  }
}

describe("main(): the nightly baseline runs against the unmutated oracle (T-P4-28 review, F1)", () => {
  it("a PR survivor run in the first scratch tree is escalated, and the nightly baseline's oracle is built from the unmutated sources", async () => {
    const { code, calls } = await runWithStubs(["--only", "apps/backward.ts#bump:const+1:0", "--jobs", "1"])
    // The mutant survives both profiles (the stub kills nothing): an unregistered survivor, exit 1; never exit 2.
    expect(code).toBe(1)
    const at = (c: Call) => c.builtFrom?.replaceAll(c.dir, "<scratch>")
    const pr = calls.filter((c) => c.profile === "pr")
    const nightly = calls.filter((c) => c.profile === "nightly")
    // The PR baseline, at least one mutant run, then the nightly baseline and the nightly mutant runs.
    expect(pr).toHaveLength(2)
    expect(nightly).toHaveLength(2)
    const prBaseline = pr[0]!
    const mutantRun = pr[1]!
    const nightlyBaseline = nightly[0]!
    // The mutant ran in the same tree as the baselines, from mutated sources.
    expect(mutantRun.dir).toBe(prBaseline.dir)
    expect(at(mutantRun)).not.toBe(at(prBaseline))
    // The nightly baseline ran in that tree, from the same (unmutated) sources as the PR baseline, not the mutant's.
    expect(nightlyBaseline.dir).toBe(prBaseline.dir)
    expect(at(nightlyBaseline)).toBe(at(prBaseline))
    expect(at(nightlyBaseline)).not.toBe(at(mutantRun))
    // The nightly mutant runs are built from mutated sources again.
    expect(at(nightly[1]!)).toBe(at(mutantRun))
  })

  it("the unmutated oracle that does not rebuild for the nightly baseline stops the run (exit 2) before any nightly run", async () => {
    // Build 1: the unmutated scratch oracle; build 2: the mutant; build 3: the rebuild for the nightly baseline.
    const { code, calls, stderr } = await runWithStubs(["--only", "apps/backward.ts#bump:const+1:0", "--jobs", "1"], 3)
    expect(code).toBe(2)
    expect(stderr).toContain("does not rebuild for the nightly baseline")
    expect(calls.map((c) => c.profile)).toEqual(["pr", "pr"])
  })
})
