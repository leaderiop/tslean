import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { moduleHash } from "@ts-lean/tsir"
import { describe, expect, it } from "vitest"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { runAnalyze, skipClass } from "../src/commands/analyze.ts"
import type { AnalyzeArgs } from "../src/commands/analyze.ts"
import { readTsirGoldens } from "../src/corpus.ts"
import { corpusOracle } from "../src/pipeline/drt-corpus.ts"
import { CORPUS } from "../src/pipeline/layout.ts"
import { openReplayTarget } from "../src/replay-target.ts"
import { analyze, analyzed, ENV, FAKE, fakeLake, FAULTS, LEAN_REPLAY, once, removeTemp, REPO, rowOf, runCli, tmp } from "./support/lean-replay.ts"
import type { Report, Row } from "./support/lean-replay.ts"
import { repositoryOfLinks } from "./support/fake-lake.ts"
import { ROW_OF_COMMANDS_MS } from "../../../tests/support/run-command.mjs"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("tsl-oracle")

/* T-RUN-03 (D-06 Decisions 6 and 7): `ts-lean analyze` asks the Lean oracle on every replay attempt. A fake JSON-lines
 * oracle (scripted wrong answer for one function) shows the translation-divergence finding with the verdict untouched;
 * the real `tsl-oracle`, built once through the toolchain port, shows `agree`; `--lean-replay off` and an unavailable
 * toolchain are skip reasons, never a change of verdict or exit code. */

/** The runs whose subject is the report read the fixture's TSIR from its recording (T-P6-370); the ones that start the CLI extract. */
const recorded = recordings(import.meta.url)
const extract = (tsconfig: string, root: string) => recorded(tsconfig, { root })

removeTemp()

describe("analyze --oracle <fake>: a translation divergence is a finding, never a verdict (D-06 Decision 7)", { timeout: ROW_OF_COMMANDS_MS }, () => {
  it("the scripted wrong answer for `wrong` is a translation-divergence finding; the verdict is the TS side's", () => {
    const r = analyzed("--project", join(LEAN_REPLAY, "tsconfig.json"), "--oracle", FAKE)
    expect(r.code).toBe(0)
    expect(r.report.reportVersion).toBe("smt-analyze/4")
    const spec = rowOf(r.report, "wrong")
    expect(spec).toMatchObject({ verdict: "REFUTED", input: { x: { int: "3" } }, replayStatus: "ok" })
    // The real TypeScript returned 0 at x = 3; the fake Lean model said 5.
    expect(spec.lean).toEqual({ k: "diverge", kind: "ok/ok", ts: 'ok {"int":"0"}', lean: '{"ok":{"int":"5"}}' })
    expect(spec.findings).toHaveLength(1)
    expect(spec.findings![0]).toEqual({
      k: "translation-divergence",
      args: [{ int: "3" }],
      request: '{"fn":"v:src/m.ts#wrong","args":[{"int":"3"}]}',
      kind: "ok/ok",
      ts: 'ok {"int":"0"}',
      lean: '{"ok":{"int":"5"}}',
      replay: "pnpm ts-lean drt --only v:src/m.ts#wrong",
    })
    // The same run with the Lean side off gives the same verdicts, inputs and results: the Lean side adds, never decides.
    const off = analyzed("--project", join(LEAN_REPLAY, "tsconfig.json"), "--lean-replay", "off")
    const strip = (rows: Row[]) => rows.map(({ lean: _l, findings: _f, ...rest }) => rest)
    expect(strip(r.report.functions)).toEqual(strip(off.report.functions))
    expect(off.code).toBe(r.code)
    // The correct function is BOUNDED: no replay, no Lean side.
    expect(r.report.functions.find((x) => x.fn === "right")).toMatchObject({ verdict: "BOUNDED" })
    expect(r.report.functions.find((x) => x.fn === "right")).not.toHaveProperty("lean")
  })

  it("the no-fail counterexample (NaN) agrees on both sides; the summary counts the findings, the stdout prints one line per finding", () => {
    const r = analyzed("--project", join(LEAN_REPLAY, "tsconfig.json"), "--oracle", FAKE)
    const noFail = rowOf(r.report, "wrong", "no-fail")
    expect(noFail.verdict).toBe("REFUTED")
    expect(noFail.lean).toEqual({ k: "agree" })
    expect(noFail.findings).toEqual([])
    expect(r.report.summary).toMatchObject({ translationDivergences: 1, leanSkipped: {}, leanOutcomes: { agree: 1, diverge: 1, outside: 0, harness: 0, skipped: 0 }, leanOutside: {}, replayOutside: 0, replayFailed: 0, replayTimeout: 0, replayFaults: 0 })
    // One rule for the row, its findings and the summary (review F3): `lean` is `diverge` exactly when the row has a
    // translation-divergence finding, and the summary counts those.
    const replayed = r.report.functions.filter((row) => row.lean !== undefined)
    for (const row of replayed) expect(row.lean!.k === "diverge", `${row.fn} [${row.query}]`).toBe(row.findings!.some((f) => f["k"] === "translation-divergence"))
    expect(r.report.summary["translationDivergences"]).toBe(replayed.filter((row) => row.lean!.k === "diverge").length)
    const lines = r.stdout.split("\n").filter((l) => l.includes("translation divergence"))
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain("[ok/ok]")
    expect(r.stdout).toContain("\nanalyze: Lean was compared on 2 counterexamples: 1 agreed, 1 did not\n")
    expect(r.stdout).not.toContain("NOT ANALYZED")
    expect(lines[0]).toContain("pnpm ts-lean drt --only v:src/m.ts#wrong")
    expect(lines[0]).toContain('request {"fn":"v:src/m.ts#wrong","args":[{"int":"3"}]}')
    // The REFUTED line itself is unchanged: the finding is a line under it.
    const at = r.stdout.split("\n").findIndex((l) => l.includes("wrong  REFUTED [spec]"))
    expect(r.stdout.split("\n")[at + 1]).toContain("translation divergence")
  })

  it("lists every analyzed module with the hash of its TSIR, sorted", () => {
    const r = analyzed("--project", join(FAULTS, "tsconfig.json"), "--oracle", join(FAULTS, "fake-oracle.mjs"))
    expect(r.report.modules.map((m) => m.path)).toEqual(["src/leaky.ts", "src/m.ts"])
    for (const m of r.report.modules) expect(m.tsirHash).toMatch(/^[0-9a-f]{64}$/)
    expect(r.report.modules[0]!.tsirHash).not.toBe(r.report.modules[1]!.tsirHash)
  })
})

describe("an oracle that never ran is a skip with its cause; one that ran and died is the model leaving its fragment (review F2)", { timeout: ROW_OF_COMMANDS_MS }, () => {
  const project = ["--project", join(LEAN_REPLAY, "tsconfig.json")]
  const replayedRows = (report: Report): Row[] => report.functions.filter((r) => r.verdict === "REFUTED" || r.verdict === "unconfirmed")
  const strip = (rows: Row[]) => rows.map(({ lean: _l, findings: _f, ...rest }) => rest)

  it("--oracle <a path that does not exist>: lean skipped `oracle unavailable: oracle could not start: ...` on every replayed row, verdicts and exit code unchanged", () => {
    const r = analyze([...project, "--oracle", "/does/not/exist"])
    const off = analyzed(...project, "--lean-replay", "off")
    expect(r.code).toBe(0)
    const rows = replayedRows(r.report)
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) expect(row.lean).toEqual({ k: "skipped", reason: "oracle unavailable: oracle could not start: /does/not/exist: no such file" })
    expect(r.report.summary).toMatchObject({ leanSkipped: { "oracle unavailable": rows.length }, leanOutcomes: { outside: 0, skipped: rows.length }, translationDivergences: 0 })
    // Exit 0 is no sign that Lean was compared: the terminal says so, after the results (T-P6-459).
    const lines = r.stdout.split("\n")
    const head = lines.findIndex((l) => l.startsWith(`analyze: LEAN WAS NOT COMPARED on ${rows.length} of ${rows.length} counterexamples.`))
    expect(head).toBeGreaterThan(lines.findLastIndex((l) => l.includes(" REFUTED ")))
    expect(lines[head + 1]).toContain("oracle could not start: /does/not/exist: no such file. To compare them, ")
    expect(off.stdout).toContain("it was switched off")
    expect(strip(r.report.functions)).toEqual(strip(off.report.functions))
  })

  it("--oracle <a file that exists but cannot be executed>: the spawn error is the same skip, with the system's message", () => {
    const file = join(tmp(), "not-executable")
    writeFileSync(file, "not a program\n") // created without the execute bit
    const r = analyze([...project, "--oracle", file])
    expect(r.code).toBe(0)
    for (const row of replayedRows(r.report)) {
      expect(row.lean?.k).toBe("skipped")
      expect(row.lean?.reason).toMatch(/^oracle unavailable: oracle could not start: .*EACCES/)
    }
  })

  it("an oracle that starts and dies at once is `outside: crash` on every row, visible in the summary (a Lean crash is the model's, not a skip)", () => {
    const dead = join(tmp(), "dies.mjs")
    writeFileSync(dead, "process.exit(3)\n")
    const r = analyze([...project, "--oracle", dead])
    expect(r.code).toBe(0)
    const rows = replayedRows(r.report)
    for (const row of rows) expect(row.lean).toEqual({ k: "outside", reason: "crash" })
    expect(r.report.summary).toMatchObject({ leanSkipped: {}, leanOutcomes: { agree: 0, diverge: 0, outside: rows.length, harness: 0, skipped: 0 }, leanOutside: { crash: rows.length } })
  })

  it("an oracle that writes a stray answer line is a harness finding on the row, as in DRT, never agreement (review gap)", () => {
    const stray = join(tmp(), "stray.mjs")
    writeFileSync(stray, `
let buf = ""
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  buf += chunk
  let nl
  while ((nl = buf.indexOf("\\n")) >= 0) {
    buf = buf.slice(nl + 1)
    const line = JSON.stringify({ ok: { int: "0" } }) + "\\n"
    process.stdout.write(line + line)
  }
})
`)
    const r = analyze([...project, "--oracle", stray])
    expect(r.code).toBe(0)
    const rows = replayedRows(r.report)
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) {
      expect(row.lean?.k).toBe("harness")
      // It depends on when the second line arrives, which of the two is noticed first.
      expect(row.lean?.detail).toMatch(/answer line\(s\) with no request pending|out of step/)
      expect(row.findings?.some((f) => f["k"] === "harness")).toBe(true)
    }
    expect(r.report.summary).toMatchObject({ leanOutcomes: { harness: rows.length, agree: 0 }, translationDivergences: 0 })
  })
})

/** The whole corpus with the bench, extracted and analyzed once, with an oracle that does not build: `root` is its repository, `cwds` where its builds ran, `built` what each part was given. No verdict
 * comes from Lean here: check-step 90 analyzes the corpus with the oracle that it builds, and is red without one. */
const corpus = () => once("the corpus", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tslean-lean-replay-"))
  const root = repositoryOfLinks(dir)
  const log = join(dir, "cwd.log")
  const saved = ENV["TSL_LAKE"]
  ENV["TSL_LAKE"] = fakeLake(dir, `pwd >> ${log}; exit 1`)
  try {
    const built = new Map<string, unknown>()
    const asked: string[] = []
    const args: AnalyzeArgs = { bench: true, depth: 3, timeoutMs: 2000, leanReplay: "auto", help: false, root }
    // The build does not block the event loop (T-RUN-09): the oracle seam is a promise.
    const run = await runAnalyze(args, (env) => openReplayTarget({ ...env, oracle: (scope) => {
      const oracle = env.oracle!(scope)
      asked.push(scope)
      built.set(scope, oracle)
      return oracle
    } }))
    return { run, asked, root, built: { program: await built.get("program"), bench: await built.get("bench") }, cwds: readFileSync(log, "utf8").trim().split("\n") }
  } finally {
    if (saved === undefined) delete ENV["TSL_LAKE"]
    else ENV["TSL_LAKE"] = saved
    rmSync(dir, { recursive: true, force: true })
  }
})
// Before the rows, in no row's time: it analyzes the whole corpus.
await corpus()

describe("--lean-replay off, an unavailable toolchain, and a project: every skip has its reason and changes nothing else", { timeout: 120000 }, () => {
  it("--lean-replay off: every replayed row is lean skipped `disabled`, the TS replay still runs, the oracle is not even read", () => {
    const r = analyze(["--project", join(LEAN_REPLAY, "tsconfig.json"), "--oracle", "/does/not/exist", "--lean-replay", "off"])
    expect(r.code).toBe(0)
    const replayed = r.report.functions.filter((row) => row.verdict === "REFUTED" || row.verdict === "unconfirmed")
    expect(replayed.length).toBeGreaterThan(0)
    for (const row of replayed) {
      expect(row.lean).toEqual({ k: "skipped", reason: "disabled" })
      expect(row.findings).toEqual([])
      expect(row.replayStatus).toBe("ok")
    }
    expect(r.report.summary).toMatchObject({ leanSkipped: { disabled: replayed.length }, translationDivergences: 0 })
  })

  it("a --project run with no --oracle builds the program's oracle through the toolchain: with no toolchain every row is `oracle unavailable: ...` (verdicts and exit code unchanged), and the attempt is timed", () => {
    const withLake = analyze(["--project", join(LEAN_REPLAY, "tsconfig.json")], { TSL_LAKE: "/nonexistent" })
    const without = analyzed("--project", join(LEAN_REPLAY, "tsconfig.json"), "--lean-replay", "off")
    expect(withLake.code).toBe(0)
    expect(withLake.code).toBe(without.code)
    const refuted = withLake.report.functions.filter((x) => x.verdict === "REFUTED")
    expect(refuted).toHaveLength(2)
    for (const row of refuted) {
      expect(row.lean).toMatchObject({ k: "skipped", reason: expect.stringMatching(/^oracle unavailable: .*TSL_LAKE=\/nonexistent/) })
      expect(JSON.stringify(row.lean)).not.toContain("T-RUN-04")
    }
    expect(withLake.report.summary).toMatchObject({ leanSkipped: { "oracle unavailable": 2 } })
    expect(typeof withLake.timings["oracleBuildMs"]).toBe("number")
    // `--lean-replay off` builds nothing: no build time.
    expect(without.timings).not.toHaveProperty("oracleBuildMs")
  })

  it("a corpus oracle that cannot be built (TSL_LAKE=/nonexistent) is `oracle unavailable: ...` on every row, the verdicts unchanged", async () => {
    const saved = ENV["TSL_LAKE"]
    ENV["TSL_LAKE"] = "/nonexistent"
    try {
      const unavailable = corpusOracle(REPO)
      expect(unavailable).toMatchObject({ unavailable: expect.stringMatching(/^oracle unavailable: .*TSL_LAKE=\/nonexistent/) })
      const args: AnalyzeArgs = { bench: false, depth: 3, timeoutMs: 2000, leanReplay: "auto", help: false, project: join(LEAN_REPLAY, "tsconfig.json") }
      const viaToolchain = await runAnalyze(args, (env) => openReplayTarget({ ...env, oracle: () => corpusOracle(REPO) }), extract)
      const baseline = await runAnalyze({ ...args, leanReplay: "off" }, undefined, extract)
      const rows = (viaToolchain.report["functions"] as Row[]).filter((r) => r.verdict === "REFUTED")
      expect(rows.length).toBeGreaterThan(0)
      for (const row of rows) expect(row.lean).toMatchObject({ k: "skipped", reason: expect.stringMatching(/^oracle unavailable: /) })
      expect((viaToolchain.report["summary"] as Record<string, unknown>)["leanSkipped"]).toEqual({ "oracle unavailable": rows.length })
      // The verdicts, inputs and results are those of the run with the Lean side off.
      const strip = (rep: Record<string, unknown>) => (rep["functions"] as Row[]).map(({ lean: _l, findings: _f, ...rest }) => rest)
      expect(strip(viaToolchain.report)).toEqual(strip(baseline.report))
    } finally {
      if (saved === undefined) delete ENV["TSL_LAKE"]
      else ENV["TSL_LAKE"] = saved
    }
  })

  it("corpus mode resolves the oracle lazily through the environment it gives the target, once, for the corpus's one counterexample (T-CLAIM-10)", async () => {
    const { run, asked } = await corpus()
    // The corpus's one counterexample (fixtures/apps/spec-claims.ts, a spec false on purpose) is its only replay: its oracle is
    // resolved once, when that reaches replay, and no other row asks for it. The bench has one of its own.
    expect(asked).toEqual(["program", "bench"])
    expect(run.timings).toHaveProperty("oracleBuildMs")
    expect(run.report["reportVersion"]).toBe("smt-analyze/4")
    expect((run.report["functions"] as Row[]).filter((r) => r.verdict === "REFUTED" || r.verdict === "unconfirmed").map((r) => `${r.module}#${r.fn}`)).toEqual(["apps/spec-claims.ts#grantIgnoringRevocation"])
    // `modules`: every analyzed corpus module, with the hash of the committed golden TSIR it was analyzed from.
    const goldens = readTsirGoldens(join(REPO, CORPUS.goldens)).modules.filter((m) => m.path.startsWith(CORPUS.scopePrefix))
    const modules = run.report["modules"] as Array<{ path: string; tsirHash: string }>
    expect(modules.map((m) => m.path)).toEqual(goldens.map((m) => m.path as string).sort())
    for (const m of modules) expect(m.tsirHash).toBe(moduleHash(goldens.find((g) => g.path === m.path)!))
  }, 120000)
})

describe("the corpus oracle is built in the repository, not in the project directory (T-RUN-04)", { timeout: 120000 }, () => {
  it("`--root` is where `lake` runs (its default: check-step 90): the corpus' source root `fixtures/` has no lakefile", async () => {
    const { built, root, cwds } = await corpus()
    const failed = { unavailable: expect.stringMatching(/^oracle unavailable: lake build tsl-oracle failed/) }
    expect(built).toMatchObject({ program: failed, bench: failed })
    // The corpus's was built in the repository, for its one counterexample reaching replay (T-CLAIM-10), and only the bench's in a workspace of its own.
    expect(cwds.map((cwd) => (cwd === root ? "the repository" : cwd.replace(/^.*\/(tslean-bench-)[^/]*$/, "$1")))).toEqual(["the repository", "tslean-bench-"])
  })
})

describe("runner faults in a replay (D-06 A1): recorded and printed, never a change of verdict or exit code", { timeout: ROW_OF_COMMANDS_MS }, () => {
  const project = ["--project", join(FAULTS, "tsconfig.json"), "--oracle", join(FAULTS, "fake-oracle.mjs")]

  it("a false-ensures function whose module leaks a rejection is REFUTED with faults, a fault finding and a `fault:` line; the leak-free twin has none", () => {
    const r = analyzed(...project)
    expect(r.code).toBe(0)
    const leaky = rowOf(r.report, "badLeaky")
    const control = rowOf(r.report, "bad")
    expect(leaky.faults).toEqual([{ message: "rej", afterCall: -1 }])
    expect(leaky.findings).toEqual([{ k: "fault", args: [{ int: "3" }], message: "rej", afterCall: -1 }])
    expect(leaky.lean).toEqual({ k: "agree" })
    // Verdict, input, result and reason are those of the leak-free function.
    const core = ({ module: _m, fn: _f, faults: _x, findings: _y, ...rest }: Row) => rest
    expect(core(leaky)).toEqual(core(control))
    expect(leaky.verdict).toBe("REFUTED")
    // The leak-free row has no `faults` key at all, and its findings are empty (today's row, plus lean/findings/replayStatus).
    expect(control).not.toHaveProperty("faults")
    expect(control.findings).toEqual([])
    expect(Object.keys(control)).toEqual(["module", "fn", "verdict", "depth", "query", "reason", "input", "result", "lean", "findings", "replayStatus"])
    expect(Object.keys(leaky)).toEqual([...Object.keys(control), "faults"])
    expect(r.report.summary["replayFaults"]).toBe(2) // badLeaky's spec and no-fail rows
    const lines = r.stdout.split("\n")
    const at = lines.findIndex((l) => l.includes("badLeaky  REFUTED [spec]"))
    expect(lines[at]).toBe("  src/leaky.ts badLeaky  REFUTED [spec]  input {x: 3}  returned 0, expected 4")
    expect(lines[at + 1]).toBe("  fault: rej")
    expect(lines.filter((l) => l.includes("fault:"))).toEqual(["  fault: rej", "  fault: rej"])
  })

  it("--lean-replay off still records the faults (the TS side alone)", () => {
    const r = analyze([...project, "--lean-replay", "off"])
    expect(r.code).toBe(0)
    const leaky = rowOf(r.report, "badLeaky")
    expect(leaky.lean).toEqual({ k: "skipped", reason: "disabled" })
    expect(leaky.faults).toEqual([{ message: "rej", afterCall: -1 }])
    expect(r.stdout).toContain("  fault: rej")
    expect(r.report.summary["replayFaults"]).toBe(2)
  })

  it("the report is byte-identical across runs, faults included", () => {
    const a = analyzed(...project)
    const b = analyze(project)
    expect(JSON.stringify(a.report)).toBe(JSON.stringify(b.report))
  })
})

describe("flags", () => {
  it("a bad --lean-replay value is a usage error (exit 2) and writes nothing", () => {
    const r = analyze(["--lean-replay", "maybe"])
    expect(r.code).toBe(2)
    expect(r.stderr).toContain("--lean-replay needs auto or off")
  })
  it("the help documents --oracle and --lean-replay", () => {
    const r = runCli(["analyze", "--help"])
    expect(r.stdout).toContain("--oracle <exe>")
    expect(r.stdout).toContain("--lean-replay <m>")
    expect(r.stdout).toContain("smt-analyze/4")
  })
  it("skip reasons fall into named classes", () => {
    expect(skipClass("disabled")).toBe("disabled")
    expect(skipClass("oracle unavailable: x")).toBe("oracle unavailable")
    expect(skipClass("no oracle entry: TSL-E500")).toBe("no oracle entry")
    expect(skipClass("argument u ($): bigint")).toBe("argument has no tsl-value form")
    expect(skipClass("the replay did not run")).toBe("replay did not run")
    expect(skipClass("not replayed: the module does not export `f`")).toBe("replay did not run")
    expect(skipClass("something else")).toBe("other")
  })
})
