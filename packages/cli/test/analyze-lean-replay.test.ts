import { spawn as nodeSpawn } from "node:child_process"
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import { moduleHash } from "@ts-lean/tsir"
import { runAnalyze, skipClass, type AnalyzeArgs } from "../src/commands/analyze.ts"
import { corpusOracle } from "../src/pipeline/drt-corpus.ts"
import { buildOracle, isOracleCommand } from "../src/pipeline/drt-corpus.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { drtFunctionOf, openReplayTarget } from "../src/replay-target.ts"
import { readTsirGoldens } from "../src/corpus.ts"
import { CORPUS } from "../src/pipeline/layout.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { outputOf, runCommand } from "../../../tests/support/run-command.mjs"
import { withLean } from "./support/fake-lake.ts"

/* T-RUN-03 (D-06 Decisions 6 and 7): `ts-lean analyze` asks the Lean oracle on every replay attempt. A fake JSON-lines
 * oracle (scripted wrong answer for one function) shows the translation-divergence finding with the verdict untouched;
 * the real `tsl-oracle`, built once through the toolchain port, shows `agree`; `--lean-replay off` and an unavailable
 * toolchain are skip reasons, never a change of verdict or exit code. */

/** The runs whose subject is the report read the fixture's TSIR from its recording (T-P6-370); the ones that start the CLI extract. */
const recorded = recordings(import.meta.url)
const extract = (tsconfig: string, root: string) => recorded(tsconfig, { root })

const REPO = resolve(import.meta.dirname, "../../..")
const existsSync = (path: string): boolean => {
  try {
    readFileSync(path, "utf8")
    return true
  } catch {
    return false
  }
}
const CLI = join(import.meta.dirname, "../src/main.ts")
const NODE = process.execPath
const LEAN_REPLAY = join(import.meta.dirname, "fixtures/analyze-lean-replay")
const MEMBERS = join(import.meta.dirname, "fixtures/analyze-members")
const FAULTS = join(import.meta.dirname, "fixtures/analyze-faults")
const FAKE = join(LEAN_REPLAY, "fake-oracle.mjs")

interface Row {
  module: string
  fn: string
  verdict: string
  query?: string
  reason?: string
  input?: Record<string, unknown>
  result?: Record<string, unknown>
  lean?: { k: string; reason?: string; detail?: string; kind?: string; ts?: string; lean?: string }
  findings?: Array<Record<string, unknown>>
  replayStatus?: string
  faults?: Array<{ message: string; afterCall: number }>
}
interface Report {
  reportVersion: string
  modules: Array<{ path: string; tsirHash: string }>
  summary: Record<string, unknown>
  functions: Row[]
}

const tempDirs: string[] = []
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
const tmp = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "tslean-lean-replay-"))
  tempDirs.push(dir)
  return dir
}

const ENV = (globalThis as unknown as { readonly process: { env: Record<string, string | undefined> } }).process.env

/** For a run that builds an oracle. */
const BUILDS_MS = 400_000

function runCli(args: string[], env: Record<string, string> = {}, limitMs?: number): { code: number; stdout: string; stderr: string } {
  return runCommand(NODE, ["--experimental-strip-types", CLI, ...args], { env: { ...ENV, ...env }, limitMs })
}

function analyze(args: string[], env: Record<string, string> = {}, limitMs?: number): { code: number; stdout: string; stderr: string; report: Report; timings: Record<string, unknown> } {
  const out = join(tmp(), "a.json")
  const r = runCli(["analyze", ...args, "--out", out], env, limitMs)
  const read = (path: string): unknown => (r.code === 0 ? JSON.parse(readFileSync(path, "utf8")) : null)
  return { ...r, report: read(out) as Report, timings: read(out.replace(/\.json$/, ".timings.json")) as Record<string, unknown> }
}
/** A run of the command line that several rows look at: the first that asks starts it, so a row alone still has it. A row that compares two runs makes the
 * second one itself. The reports are read, never written. */
const kept = new Map<string, unknown>()
const once = <A>(what: string, make: () => A): A => {
  if (!kept.has(what)) kept.set(what, make())
  return kept.get(what) as A
}
const analyzed = (...args: string[]) => once(args.join(" "), () => analyze(args))
/** The same for a run that builds an oracle. */
const building = (...args: string[]) => once(args.join(" "), () => analyze(args, {}, BUILDS_MS))
const rowOf = (report: Report, fn: string, query = "spec"): Row => {
  const row = report.functions.find((r) => r.fn === fn && r.query === query)
  if (row === undefined) throw new Error(`no row ${fn} [${query}] in ${JSON.stringify(report.functions.map((r) => [r.fn, r.query]))}`)
  return row
}

describe("analyze --oracle <fake>: a translation divergence is a finding, never a verdict (D-06 Decision 7)", { timeout: 120000 }, () => {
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

describe("an oracle that never ran is a skip with its cause; one that ran and died is the model leaving its fragment (review F2)", { timeout: 120000 }, () => {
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

/** The whole corpus with the bench, extracted and analyzed once, with an oracle that does not build: `cwds` is where its builds ran, `built` what each part was given. No verdict
 * comes from Lean here: check-step 90 analyzes the corpus with the oracle that it builds, and is red without one. */
const corpus = () => once("the corpus", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tslean-lean-replay-"))
  const log = join(dir, "cwd.log")
  const saved = ENV["TSL_LAKE"]
  ENV["TSL_LAKE"] = fakeLake(dir, `${NOT_BUILT}pwd >> ${log}; exit 1`)
  try {
    const built = new Map<string, unknown>()
    const asked: string[] = []
    const args: AnalyzeArgs = { bench: true, depth: 3, timeoutMs: 2000, leanReplay: "auto", help: false, root: REPO }
    // The build does not block the event loop (T-RUN-09): the oracle seam is a promise.
    const run = await runAnalyze(args, (env) => openReplayTarget({ ...env, oracle: (scope) => {
      const oracle = env.oracle!(scope)
      asked.push(scope)
      built.set(scope, oracle)
      return oracle
    } }))
    return { run, asked, built: { program: await built.get("program"), bench: await built.get("bench") }, cwds: readFileSync(log, "utf8").trim().split("\n") }
  } finally {
    if (saved === undefined) delete ENV["TSL_LAKE"]
    else ENV["TSL_LAKE"] = saved
    rmSync(dir, { recursive: true, force: true })
  }
})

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

describe("the real tsl-oracle (built once through the toolchain port): a corpus function with a false ensures replays to `lean: agree`", { timeout: 900000 }, () => {
  let oracle = ""
  let project = ""
  beforeAll(() => {
    const built = buildOracle(processToolchain(resolveLake()), REPO)
    if (!isOracleCommand(built)) throw new Error(built.detail)
    oracle = built.command
    // The corpus module path and declaration are the oracle's key (`v:apps/decisions-fail-closed.ts#resolverAnonymous`);
    // the body is the corpus's own, with an ensures that is false (the function returns "none").
    project = mkdtempSync(join(tmpdir(), "tslean-lean-replay-corpus-"))
    mkdirSync(join(project, "apps"))
    writeFileSync(join(project, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./apps/**/*.ts"] }))
    writeFileSync(join(project, "apps/decisions-fail-closed.ts"), '//@ ensures __result === "other"\nexport const resolverAnonymous = (subject: string): string => "none"\n')
  }, 900000)
  afterAll(() => rmSync(project, { recursive: true, force: true }))

  it("the Lean side answers the same value the TypeScript returned: agree, no finding, REFUTED by the TS side", () => {
    const r = analyze(["--project", join(project, "tsconfig.json"), "--oracle", oracle], {}, BUILDS_MS)
    expect(r.code).toBe(0)
    const row = rowOf(r.report, "resolverAnonymous")
    expect(row).toMatchObject({ verdict: "REFUTED", replayStatus: "ok", result: { actual: "none", expected: "other" } })
    expect(row.lean).toEqual({ k: "agree" })
    expect(row.findings).toEqual([])
    expect(r.report.summary).toMatchObject({ translationDivergences: 0, leanSkipped: {} })
  })
})

/** Before a build `lake` is asked with `--no-build` what is missing, once or twice (T-P6-701). A body that begins with this one says so, and what follows sees
 * only the builds themselves. Without it the first question already gets the body. */
const NOT_BUILT = 'case " $* " in *" --no-build "*) exit 3 ;; esac\n'

/** A `lake` stand-in on `TSL_LAKE` (T-RUN-04): `lake env lean --version` reports the pinned version after `versionDelayS`
 * seconds, and `lake build` runs `buildBody` (a shell fragment; `$PWD` is the generated workspace). No Lean runs. */
function fakeLake(dir: string, buildBody: string, versionDelayS = 0): string {
  const pinned = /(\d+\.\d+\.\d+)/.exec(readFileSync(join(REPO, "lean-toolchain"), "utf8"))![1]!
  const path = join(dir, "lake")
  writeFileSync(path, `#!/bin/sh\nif [ "$1" = "env" ]; then sleep ${versionDelayS}; echo "Lean (version ${pinned}, aarch64-apple-darwin, commit 0, Release)"; exit 0; fi\n${buildBody}\n`)
  return withLean(path)
}

describe("the oracle of --project and --bench is built from the analyzed program, once, lazily, timed apart (T-RUN-04)", { timeout: 120000 }, () => {
  const project = ["--project", join(LEAN_REPLAY, "tsconfig.json")]
  /** A private TMPDIR for the CLI under test: what it leaves there is what the run leaked. */
  const privateTmp = (): string => tmp()
  const leftBehind = (dir: string): string[] => readdirSync(dir).filter((n) => n.startsWith("tslean-analyze-") || n.startsWith("tslean-bench-"))
  /** The project and the bench, each with an oracle that does not build; `left` is what the run left in its temporary folder. */
  const failing = () => {
    const lake = fakeLake(tmp(), 'echo "error: $PWD/TsLeanProject/Oracle.lean: boom"; exit 1')
    const home = privateTmp()
    const run = analyze([...project, "--bench"], { TSL_LAKE: lake, TMPDIR: home })
    return { ...run, left: leftBehind(home) }
  }

  it("a failing oracle build is `skipped: oracle unavailable: <first error>` on every row of the project and of the bench; exit 0, report written, verdicts as with the Lean side off", () => {
    const r = once("a failing build", failing)
    const off = analyzed(...project, "--bench", "--lean-replay", "off")
    expect(r.code).toBe(0)
    const rows = r.report.functions.filter((x) => x.verdict === "REFUTED")
    expect(rows).toHaveLength(2)
    for (const row of rows) expect(row.lean).toEqual({ k: "skipped", reason: "oracle unavailable: lake build tsl-oracle failed (exit 1): - error: <workspace>/TsLeanProject/Oracle.lean: boom" })
    const bench = (r.report as unknown as { bench: { entries: Array<{ bug: string; verdict: string; lean: { k: string; reason?: string } }> } }).bench
    expect(bench.entries).toHaveLength(4)
    expect(r.stdout).toContain("\nanalyze: bench: LEAN WAS NOT COMPARED on 4 of 4 counterexamples.")
    for (const entry of bench.entries) {
      expect(entry.verdict).toBe("REFUTED")
      expect(entry.lean).toEqual({ k: "skipped", reason: "oracle unavailable: lake build tsl-oracle failed (exit 1): - error: <workspace>/TsLeanProject/Oracle.lean: boom" })
    }
    // No scratch path in the report: it is a pure function of the corpus and the flags.
    expect(JSON.stringify(r.report)).not.toMatch(/tslean-(?:bench|analyze)-/)
    const strip = (rep: Report) => JSON.stringify(rep, (k, v: unknown) => (k === "lean" || k === "findings" || k === "leanSkipped" || k === "leanOutcomes" ? undefined : v))
    expect(strip(r.report)).toBe(strip(off.report))
    const again = failing()
    expect(JSON.stringify(again.report)).toBe(JSON.stringify(r.report))
  })

  it("the one-time build is `oracleBuildMs` beside the median and outside every function's and entry's time", () => {
    // `lake env lean --version` takes 4 s: the whole build step of the run, project (once) and bench (once, its own).
    const lake = fakeLake(tmp(), "exit 1", 4)
    const r = analyze([...project, "--bench"], { TSL_LAKE: lake, TMPDIR: privateTmp() })
    expect(r.code).toBe(0)
    const timings = r.timings as { oracleBuildMs: number; functions: Array<{ ms: number }>; bench: { oracleBuildMs: number; entries: Array<{ bug: string; ms: number }>; medianMs: number; confirmedCount: number } }
    expect(timings.oracleBuildMs).toBeGreaterThanOrEqual(4000)
    expect(timings.bench.oracleBuildMs).toBeGreaterThanOrEqual(4000)
    // Without the exclusion the first function and the first entry (which trigger the lazy builds) would each include 4 s.
    for (const f of timings.functions) expect(f.ms).toBeLessThan(3500)
    for (const e of timings.bench.entries) expect(e.ms).toBeLessThan(3500)
    expect(timings.bench.medianMs).toBeLessThan(3500)
    expect(timings.bench.confirmedCount).toBe(4)
    // The report itself carries no time.
    expect(JSON.stringify(r.report)).not.toContain("oracleBuildMs")
  })

  it("--lean-replay off builds nothing and creates no workspace; a run whose analysis never reaches replay builds nothing either", () => {
    const lake = fakeLake(tmp(), "exit 1", 4)
    const home = privateTmp()
    const off = analyze([...project, "--bench", "--lean-replay", "off"], { TSL_LAKE: lake, TMPDIR: home })
    expect(off.code).toBe(0)
    expect(off.timings).not.toHaveProperty("oracleBuildMs")
    expect((off.timings as { bench: Record<string, unknown> }).bench).not.toHaveProperty("oracleBuildMs")
    expect(leftBehind(home)).toEqual([])
    // A project with no counterexample: nothing reaches replay, so nothing is built (and no workspace is made).
    const ok = tmp()
    mkdirSync(join(ok, "src"))
    writeFileSync(join(ok, "tsconfig.json"), readFileSync(join(LEAN_REPLAY, "tsconfig.json"), "utf8"))
    writeFileSync(join(ok, "src/m.ts"), "//@ ensures __result === x\nexport function same(x: boolean): boolean { return x }\n")
    const none = analyze(["--project", join(ok, "tsconfig.json")], { TSL_LAKE: lake, TMPDIR: home })
    expect(none.code).toBe(0)
    expect(none.report.functions.filter((x) => x.verdict === "REFUTED")).toEqual([])
    expect(none.timings).not.toHaveProperty("oracleBuildMs")
    expect(leftBehind(home)).toEqual([])
  })

  it("the generated workspace is removed when the run ends, unless --keep-workspace (stdout names it; it holds the generated lakefile with the oracle stanza and the translated program)", () => {
    const a = once("a failing build", failing)
    expect(a.code).toBe(0)
    expect(a.stdout).not.toContain("oracle workspace kept")
    expect(a.left).toEqual([])
    const lake = fakeLake(tmp(), "exit 1")
    const home = privateTmp()
    const b = analyze([...project, "--bench", "--keep-workspace"], { TSL_LAKE: lake, TMPDIR: home })
    expect(b.code).toBe(0)
    const left = leftBehind(home).filter((n) => n.startsWith("tslean-analyze-"))
    expect(left).toHaveLength(1)
    const dir = join(home, left[0]!)
    expect(b.stdout).toContain(`analyze: oracle workspace kept: ${dir}`)
    expect(readFileSync(join(dir, "lakefile.toml"), "utf8")).toContain('[[lean_exe]]\nname = "tsl-oracle"\nroot = "TsLeanProject.Oracle"\n')
    expect(existsSync(join(dir, "TsLeanProject/Oracle.lean"))).toBe(true)
    expect(existsSync(join(dir, "TsLeanProject/Src/M.lean"))).toBe(true)
    // The report does not name it.
    expect(JSON.stringify(b.report)).not.toContain(dir)
    // The bench workspace is kept the same way; the scratch directory of its modules is not.
    expect(leftBehind(home).filter((n) => n.startsWith("tslean-bench-"))).toHaveLength(1)
    expect(b.stdout).toMatch(/analyze: oracle workspace kept: .*tslean-bench-/)
  })
})

describe("the corpus oracle is built in the repository, not in the project directory (T-RUN-04)", { timeout: 120000 }, () => {
  it("`--root` is where `lake` runs (its default: check-step 90): the corpus' source root `fixtures/` has no lakefile", async () => {
    const { built, cwds } = await corpus()
    const failed = { unavailable: expect.stringMatching(/^oracle unavailable: lake build tsl-oracle failed/) }
    expect(built).toMatchObject({ program: failed, bench: failed })
    // The corpus's was built in the repository, for its one counterexample reaching replay (T-CLAIM-10), and only the bench's in a workspace of its own.
    expect(cwds.map((cwd) => (cwd === REPO ? "the repository" : cwd.replace(/^.*\/(tslean-bench-)[^/]*$/, "$1")))).toEqual(["the repository", "tslean-bench-"])
  })
})

describe("the real program oracle: --project and --bench replay on the Lean oracle the run built (T-RUN-04)", { timeout: 900000 }, () => {
  const project = ["--project", join(LEAN_REPLAY, "tsconfig.json")]

  it("(e) --project <fixture> with a false ensures: the program's own built oracle answers what the TypeScript returned, `lean: agree`, no finding", () => {
    const r = analyze(project, {}, BUILDS_MS)
    expect(r.code).toBe(0)
    const replayed = r.report.functions.filter((x) => x.verdict === "REFUTED")
    expect(replayed.map((x) => x.query)).toEqual(["spec", "no-fail"])
    for (const row of replayed) {
      expect(row.lean, JSON.stringify(row)).toEqual({ k: "agree" })
      expect(row.findings).toEqual([])
    }
    expect(rowOf(r.report, "wrong")).toMatchObject({ input: { x: { int: "3" } }, result: { actual: { int: "0" } } })
    expect(r.report.summary).toMatchObject({ translationDivergences: 0, leanSkipped: {}, leanOutcomes: { agree: 2, skipped: 0 } })
    // The build happened once, and is timed apart.
    expect(typeof r.timings["oracleBuildMs"]).toBe("number")
  })

  it("a declaration that Node cannot call is not replayed: the row says why, without a finding, and Lean is asked about the others (T-P6-628)", () => {
    const r = building("--project", join(MEMBERS, "tsconfig.json"))
    expect(r.code).toBe(0)
    const object = "not replayed: the input is an object of the class `Low` by its fields, and only its constructor makes one"
    const absent = (name: string) => `not replayed: the module does not export \`${name}\``
    const skipped = (reason: string) => ({ verdict: "unconfirmed", reason, replayStatus: "failed", lean: { k: "skipped", reason }, findings: [] })
    expect(rowOf(r.report, "Low.add", "no-fail")).toMatchObject({ ...skipped(object), input: { self: { rec: [["n", expect.anything()]] } } })
    expect(rowOf(r.report, "Low.twice", "no-fail")).toMatchObject(skipped(object))
    expect(rowOf(r.report, "inner", "no-fail")).toMatchObject({ ...skipped(absent("inner")), input: { x: expect.anything() } })
    expect(rowOf(r.report, "Hidden.less", "no-fail")).toMatchObject(skipped(absent("Hidden.less")))
    // A static method that looks like a method, and functions handed in: as a parameter and in a record.
    expect(rowOf(r.report, "Low.own", "no-fail")).toMatchObject(skipped(object))
    const handed = "not replayed: the parameter `f` is a function, and a counterexample has no value for it"
    expect(rowOf(r.report, "ignored", "no-fail")).toMatchObject(skipped(handed))
    expect(rowOf(r.report, "inside", "no-fail")).toMatchObject({ verdict: "unconfirmed", reason: "not replayed: reify inside/r.f: a function, and replay makes none", findings: [] })
    // The constructor makes the object of this one (T-P6-648).
    expect(rowOf(r.report, "Low.from", "no-fail")).toMatchObject({ verdict: "REFUTED", made: [{ at: "low", call: expect.stringMatching(/^new Low\(/) }], lean: { k: "agree" }, findings: [] })
    // Static methods, and functions that take a record.
    for (const fn of ["Low.less", "Low.plain", "Low.of", "field", "perhaps"]) expect(rowOf(r.report, fn, "no-fail"), fn).toMatchObject({ verdict: "REFUTED", lean: { k: "agree" }, findings: [] })
    expect(r.report.summary).toMatchObject({ leanSkipped: { "replay did not run": 16 }, leanOutcomes: { agree: 34, harness: 0, skipped: 16 } })
    expect(r.stdout).toContain(`analyze:   3 (src/members.ts Low.add, src/members.ts Low.own, src/members.ts Low.twice): ${object}. To compare them, write it as an exported function that takes the fields as a record.\n`)
    // Not every declaration says how it is exported: a list, another name, a default export, the instance of a generic function.
    for (const fn of ["listed", "late", "Listed.less", "byDefault", "use__str", "Kept.minus", "renamed"]) expect(rowOf(r.report, fn, "no-fail"), fn).toMatchObject({ verdict: "REFUTED", lean: { k: "agree" }, findings: [] })
    expect(rowOf(r.report, "Kept.less", "no-fail")).toMatchObject(skipped(object.replace("Low", "Kept")))
    expect(r.stdout).toContain(`analyze:   1 (src/members.ts Hidden.less): ${absent("Hidden.less")}. To compare them, export it.\n`)
    expect(r.stdout).toContain(`analyze:   1 (src/members.ts ignored): ${handed}. To compare them, write an exported function that calls it with a function of its own.\n`)
    for (const blame of ["fault of ts-lean", "is not a function", "harness finding", "encoder bug", "drt --only"]) expect(r.stdout, blame).not.toContain(blame)
  })

  it("an entry of the table is used as it is: a call that reads the clock is outside, not a difference (T-P6-628)", async () => {
    const modulePath = join(tmp(), "index.ts")
    writeFileSync(modulePath, "export const wrong = (x: number): number => (x > Date.now() ? x : 0)\n")
    const module = (await extract(join(LEAN_REPLAY, "tsconfig.json"), LEAN_REPLAY)).program.modules[0]!
    const request = { module, fn: module.functions.find((f) => f.name === "wrong")!, modulePath, args: [3] }
    const leanOf = async (clock: { readonly readsClock?: true }) => {
      const target = openReplayTarget({ timeoutMs: 5000, functions: () => ({ ...drtFunctionOf(request), ...clock }), oracle: () => ({ command: NODE, args: [FAKE], cwd: REPO }) })
      try {
        return (await target.replay(request)).lean
      } finally {
        target.close()
      }
    }
    expect(await leanOf({ readsClock: true })).toMatchObject({ k: "outside", reason: expect.stringContaining("clock") })
    expect(await leanOf({})).toMatchObject({ k: "diverge" })
  })

  it("Node runs the declaration that is judged, or nothing: another one is exported under its name (T-P6-643)", () => {
    const r = building("--project", join(MEMBERS, "tsconfig.json"))
    const row = (module: string, fn: string): Row => r.report.functions.find((x) => x.module === `src/${module}.ts` && x.fn === fn && x.query === "no-fail")!
    // `x - 1` is no integer for an infinite `x`; the function that has the name answers 1 or 2 for each.
    const own = { verdict: "REFUTED", result: { actual: "+Inf" }, lean: { k: "agree" }, findings: [] }
    for (const [module, fn] of [["names", "swapped"], ["default-class", "C.less"], ["default-name", "f"]] as const) expect(row(module, fn), `${module} ${fn}`).toMatchObject(own)
    for (const fn of ["f", "C.less", "starred", "taken", "typed"]) {
      expect(row("names", fn), fn).toMatchObject({ verdict: "unconfirmed", reason: `not replayed: the module does not export \`${fn}\``, findings: [] })
      expect(row("names", fn), fn).not.toHaveProperty("result")
    }
    expect(r.report.summary).toMatchObject({ translationDivergences: 0 })
  })

  it("an input that the function does not read is no fault: it has the simplest value of its type, or the row says that there is none (T-P6-639)", () => {
    const r = building("--project", join(MEMBERS, "tsconfig.json"))
    const row = (fn: string): Row => r.report.functions.find((x) => x.module === "src/unread.ts" && x.fn === fn && x.query === "no-fail")!
    const compared = ["opt", "optRecord", "both", "nothing", "pair", "literals", "shape", "primitive", "map", "dictionary", "set", "record", "within", "anything", "optFunction", "absent", "loop"]
    for (const fn of compared) expect(row(fn), fn).toMatchObject({ verdict: "REFUTED", defaulted: ["y"], result: { actual: "+Inf" }, lean: { k: "agree" }, findings: [] })
    expect(row("date")).toMatchObject({ verdict: "unconfirmed", reason: "outside the model: the structured clone erases an instance of Date at $arg1", lean: { k: "agree" }, findings: [] })
    const none = (fn: string, why: string) => expect(row(fn), fn).toMatchObject({ verdict: "unconfirmed", reason: `not replayed: reify ${fn}/y${why}`, findings: [] })
    none("endless", ".next: a value of the type `Endless` has another one in it")
    none("expression", ": a value of the type `RegExp`, which ts-lean does not know, and replay makes none")
    none("functions", ".0: a function, and replay makes none")
    expect(r.stdout).not.toContain("encoder bug")
  })

  it("a function that Node does not find is a fault where its own declaration or a list exports it (T-P6-628, T-P6-643)", async () => {
    const modulePath = join(tmp(), "index.ts")
    writeFileSync(modulePath, "export const other = 1\n")
    const module = (await extract(join(LEAN_REPLAY, "tsconfig.json"), LEAN_REPLAY)).program.modules[0]!
    const declared = module.functions.find((f) => f.name === "wrong")!
    const run = async (exported: boolean, leanReplay: "auto" | "off", listed: Readonly<Record<string, string>> = {}) => {
      const target = openReplayTarget({ timeoutMs: 5000, leanReplay, listedExports: new Map([[module.path, new Map(Object.entries(listed))]]), oracle: () => ({ command: NODE, args: [FAKE], cwd: REPO }) })
      try {
        return await target.replay({ module, fn: { ...declared, exported }, modulePath, args: [3] })
      } finally {
        target.close()
      }
    }
    const reason = "the module does not export `wrong`"
    expect(await run(false, "auto")).toMatchObject({ ts: { k: "absent", reason }, lean: { k: "skipped", reason: `not replayed: ${reason}` } })
    expect(await run(false, "off")).toMatchObject({ ts: { k: "absent" }, lean: { k: "skipped", reason: "disabled" } })
    expect(await run(true, "auto")).toMatchObject({ ts: { k: "failed", reason: 'export "wrong" is not a function' }, lean: { k: "harness" } })
    expect(await run(false, "auto", { wrong: "right" })).toMatchObject({ ts: { k: "failed", reason: 'export "right" is not a function' }, lean: { k: "harness" } })
    expect(await run(false, "auto", { other: "wrong" })).toMatchObject({ ts: { k: "absent", reason } })
    writeFileSync(modulePath, "throw new Error('stops here')\n")
    expect(await run(false, "auto", { wrong: "wrong" })).toMatchObject({ ts: { k: "failed", reason: expect.stringContaining("stops here") }, lean: { k: "harness" } })
  })

  it("(f) --bench: every REFUTED bench entry has a Lean side that is no skip (the seeded functions' oracle), `oracleBuildMs` is timed apart, and two runs give byte-identical reports", () => {
    // Two reports of the whole corpus are compared once a day, with the real oracle: `check-report-claims.mjs --twice` (step 90).
    const a = building(...project, "--bench")
    const b = analyze([...project, "--bench"], {}, BUILDS_MS)
    expect(a.code).toBe(0)
    const bench = (a.report as unknown as { bench: { entries: Array<{ bug: string; verdict: string; lean?: { k: string; reason?: string }; findings?: unknown[] }> } }).bench
    expect(bench.entries.map((e) => e.verdict)).toEqual(["REFUTED", "REFUTED", "REFUTED", "REFUTED"])
    for (const entry of bench.entries) {
      expect(entry.lean, JSON.stringify(entry)).toBeDefined()
      expect(["agree", "diverge", "outside", "harness"]).toContain(entry.lean!.k)
      expect(JSON.stringify(entry.lean)).not.toContain("T-RUN-04")
    }
    // The seeded functions translate faithfully: the real TypeScript and the Lean oracle agree on every counterexample.
    expect(bench.entries.map((e) => e.lean)).toEqual([{ k: "agree" }, { k: "agree" }, { k: "agree" }, { k: "agree" }])
    const timings = a.timings as { bench: { oracleBuildMs: number; entries: Array<{ ms: number }>; medianMs: number } }
    expect(typeof timings.bench.oracleBuildMs).toBe("number")
    expect(timings.bench.entries).toHaveLength(4)
    // The median is the replay time: the entries' times sum to less than the run's wall time plus nothing of the build.
    expect(timings.bench.medianMs).toBe([...timings.bench.entries.map((e) => e.ms)].sort((x, y) => x - y)[2])
    expect(JSON.stringify(a.report)).toBe(JSON.stringify(b.report))
    expect(JSON.stringify(a.report)).not.toContain("oracleBuildMs")
  })
})

describe("runner faults in a replay (D-06 A1): recorded and printed, never a change of verdict or exit code", { timeout: 120000 }, () => {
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

/* T-RUN-09 (C06.9): the oracle build of `analyze` is bounded and interruptible. */

/** A hanging `lake build` for `fakeLake`: records its pid and its child's in `pids`, then waits (ignoring SIGTERM when asked). */
const hangBody = (pids: string, ignoreTerm = false): string => `${ignoreTerm ? "trap '' TERM\n" : ""}echo $$ >> ${pids}\nsleep 1000 &\necho $! >> ${pids}\nwait`
const pidsOf = (path: string): number[] => readFileSync(path, "utf8").split("\n").filter((l) => l !== "").map(Number)
const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
/** Waits (up to 10 s) for the process to be gone: a killed process stays visible to `kill(pid, 0)` until its parent reaps it. */
const gone = async (pid: number): Promise<boolean> => {
  for (let i = 0; i < 100 && alive(pid); i += 1) await new Promise((r) => setTimeout(r, 100))
  return !alive(pid)
}
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const waitFor = async (what: string, ready: () => boolean, ms = 120000): Promise<void> => {
  for (let waited = 0; !ready(); waited += 100) {
    if (waited > ms) throw new Error(`timed out waiting for ${what}`)
    await sleep(100)
  }
}

describe("analyze: a hung oracle build is `oracle build timed out after <N>s`, exit as for any unavailable oracle (T-RUN-09)", { timeout: 180000 }, () => {
  const project = ["--project", join(LEAN_REPLAY, "tsconfig.json")]
  const leftBehind = (dir: string): string[] => readdirSync(dir).filter((n) => n.startsWith("tslean-analyze-") || n.startsWith("tslean-bench-"))
  const TIMED_OUT = "oracle unavailable: oracle build timed out after 1s"

  it("--oracle-build-timeout: every Lean side of the project and of the bench is skipped with the reason; lake is killed; the verdicts, workspace cleanup and report bytes are those of any other unavailable oracle", async () => {
    const dir = tmp()
    const pids = join(dir, "pids")
    const lake = fakeLake(dir, hangBody(pids, true))
    const home = tmp()
    const r = analyze([...project, "--bench", "--oracle-build-timeout", "1"], { TSL_LAKE: lake, TMPDIR: home })
    const off = analyzed(...project, "--bench", "--lean-replay", "off")
    expect(r.code).toBe(0)
    const rows = r.report.functions.filter((x) => x.verdict === "REFUTED")
    expect(rows).toHaveLength(2)
    for (const row of rows) expect(row.lean).toEqual({ k: "skipped", reason: TIMED_OUT })
    const bench = (r.report as unknown as { bench: { entries: Array<{ verdict: string; lean: { k: string; reason?: string } }> } }).bench
    expect(bench.entries).toHaveLength(4)
    for (const entry of bench.entries) expect(entry.lean).toEqual({ k: "skipped", reason: TIMED_OUT })
    expect(r.report.summary).toMatchObject({ leanSkipped: { "oracle unavailable": rows.length } })
    // Two builds ran (the project's and the bench's), each with its own lake and child; none survives; no workspace is left.
    const all = pidsOf(pids)
    expect(all).toHaveLength(4)
    for (const pid of all) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
    expect(leftBehind(home)).toEqual([])
    // The verdicts are those of a run with the Lean side off, and a second run writes the same bytes.
    const strip = (rep: Report) => JSON.stringify(rep, (k, v: unknown) => (k === "lean" || k === "findings" || k === "leanSkipped" || k === "leanOutcomes" ? undefined : v))
    expect(strip(r.report)).toBe(strip(off.report))
    const again = analyze([...project, "--bench", "--oracle-build-timeout", "1"], { TSL_LAKE: lake, TMPDIR: tmp() })
    expect(JSON.stringify(again.report)).toBe(JSON.stringify(r.report))
  })

  it("TSL_ORACLE_BUILD_TIMEOUT is the same bound; the flag wins over it; a bad value of either is a usage error (exit 2, nothing written)", () => {
    const lake = fakeLake(tmp(), hangBody(join(tmp(), "pids")))
    const viaEnv = analyze(project, { TSL_LAKE: lake, TSL_ORACLE_BUILD_TIMEOUT: "1", TMPDIR: tmp() })
    expect(viaEnv.code).toBe(0)
    for (const row of viaEnv.report.functions.filter((x) => x.verdict === "REFUTED")) expect(row.lean).toEqual({ k: "skipped", reason: TIMED_OUT })
    const flagWins = analyze([...project, "--oracle-build-timeout", "1"], { TSL_LAKE: lake, TSL_ORACLE_BUILD_TIMEOUT: "nonsense", TMPDIR: tmp() })
    expect(flagWins.code).toBe(0)
    const badEnv = runCli(["analyze", ...project, "--out", join(tmp(), "a.json")], { TSL_ORACLE_BUILD_TIMEOUT: "soon" })
    expect(badEnv.code).toBe(2)
    expect(badEnv.stderr).toContain("TSL_ORACLE_BUILD_TIMEOUT must be a positive number of seconds")
    for (const bad of ["0", "abc", "-3"]) {
      const out = join(tmp(), "a.json")
      const r = runCli(["analyze", ...project, "--oracle-build-timeout", bad, "--out", out])
      expect(r.code, bad).toBe(2)
      expect(r.stderr, bad).toContain("--oracle-build-timeout needs a positive number of seconds")
      expect(existsSync(out)).toBe(false)
    }
  })
})

describe("analyze: SIGINT and SIGTERM remove the run's workspaces and end the process with the signal (T-RUN-09)", { timeout: 240000 }, () => {
  const project = ["--project", join(LEAN_REPLAY, "tsconfig.json")]
  const leftBehind = (dir: string): string[] => readdirSync(dir).filter((n) => n.startsWith("tslean-analyze-") || n.startsWith("tslean-bench-"))
  interface Child {
    readonly pid?: number
    kill(signal: string): boolean
    on(event: "exit", listener: (code: number | null, signal: string | null) => void): void
  }
  const spawn = nodeSpawn as unknown as (command: string, args: readonly string[], options: { readonly env: Record<string, string | undefined>; readonly stdio: "ignore" }) => Child

  /** Starts `analyze` with a hanging fake lake, waits until the lake is building, sends `signal`, and returns how it ended. */
  async function interrupted(signal: "SIGINT" | "SIGTERM", extra: string[] = []): Promise<{ code: number | null; signal: string | null; home: string; pids: number[]; out: string }> {
    const dir = tmp()
    const pids = join(dir, "pids")
    const lake = fakeLake(dir, hangBody(pids, true))
    const home = tmp()
    const out = join(tmp(), "a.json")
    const child = spawn(NODE, ["--experimental-strip-types", CLI, "analyze", ...project, "--bench", ...extra, "--out", out], { env: { ...ENV, TSL_LAKE: lake, TMPDIR: home }, stdio: "ignore" })
    const ended = new Promise<{ code: number | null; signal: string | null }>((resolveEnd) => child.on("exit", (code, sig) => resolveEnd({ code, signal: sig })))
    // The build has started when the fake lake recorded its child: a workspace exists and lake is hanging in it.
    await waitFor("the hanging lake to start", () => existsSync(pids) && pidsOf(pids).length >= 2 && leftBehind(home).length > 0)
    child.kill(signal)
    const end = await Promise.race([ended, sleep(60000).then(() => "hung" as const)])
    if (end === "hung") {
      child.kill("SIGKILL")
      throw new Error(`analyze did not end within 60 s of ${signal}`)
    }
    return { ...end, home, pids: pidsOf(pids), out }
  }

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    it(`${signal} while lake hangs: the tslean-* directory is gone, lake and its child are killed, the process ends by ${signal}, no report is written`, async () => {
      const r = await interrupted(signal)
      expect(r.signal).toBe(signal)
      expect(r.code).toBeNull()
      expect(leftBehind(r.home)).toEqual([])
      for (const pid of r.pids) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
      expect(existsSync(r.out)).toBe(false)
    })
  }

  it("--keep-workspace still keeps the generated workspace on SIGINT (the scratch dir of the bench is removed); the signal is still the exit status", async () => {
    const r = await interrupted("SIGINT", ["--keep-workspace"])
    expect(r.signal).toBe("SIGINT")
    const left = leftBehind(r.home)
    expect(left.filter((n) => n.startsWith("tslean-analyze-"))).toHaveLength(1)
    expect(left.filter((n) => n.startsWith("tslean-bench-"))).toHaveLength(0)
    for (const pid of r.pids) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
  })
})

describe("analyze: an interrupt after the program oracle is settled still cleans up (T-RUN-09, reviewer)", { timeout: 240000 }, () => {
  const project = ["--project", join(LEAN_REPLAY, "tsconfig.json")]
  const leftBehind = (dir: string): string[] => readdirSync(dir).filter((n) => n.startsWith("tslean-analyze-") || n.startsWith("tslean-bench-"))
  const start = (args: string[], env: Record<string, string>): { readonly child: { kill(signal: string): boolean }; readonly ended: Promise<{ code: number | null; signal: string | null }> } => {
    interface Child {
      kill(signal: string): boolean
      on(event: "exit", listener: (code: number | null, signal: string | null) => void): void
    }
    const spawn = nodeSpawn as unknown as (command: string, args: readonly string[], options: { readonly env: Record<string, string | undefined>; readonly stdio: "ignore" }) => Child
    const child = spawn(NODE, ["--experimental-strip-types", CLI, "analyze", ...args], { env: { ...ENV, ...env }, stdio: "ignore" })
    return { child, ended: new Promise((resolveEnd) => child.on("exit", (code, signal) => resolveEnd({ code, signal }))) }
  }

  it("SIGINT while the BENCH oracle build hangs (the program oracle already failed): the bench scratch directory and workspace are gone, lake is killed", async () => {
    const dir = tmp()
    const pids = join(dir, "pids")
    const count = join(dir, "count")
    // The first `lake build` (the program's) fails at once; the second (the bench's) hangs, under the locks of all its folders.
    const lake = fakeLake(dir, `${NOT_BUILT}n=$(cat ${count} 2>/dev/null || echo 0)\necho $((n + 1)) > ${count}\nif [ "$n" = "0" ]; then echo "error: first build fails"; exit 1; fi\n${hangBody(pids, true)}`)
    const home = tmp()
    const { child, ended } = start([...project, "--bench", "--out", join(tmp(), "a.json")], { TSL_LAKE: lake, TMPDIR: home })
    try {
      await waitFor("the bench build to hang", () => existsSync(pids) && pidsOf(pids).length >= 2 && leftBehind(home).filter((n) => n.startsWith("tslean-bench-")).length >= 2)
    } catch (error) {
      // What hangs holds the lock of the repository, and the next row that builds would wait for it.
      child.kill("SIGKILL")
      throw error
    }
    child.kill("SIGINT")
    const end = await Promise.race([ended, sleep(60000).then(() => "hung" as const)])
    if (end === "hung") {
      child.kill("SIGKILL")
      throw new Error("analyze did not end within 60 s of SIGINT")
    }
    expect(end.signal).toBe("SIGINT")
    expect(leftBehind(home)).toEqual([])
    for (const pid of pidsOf(pids)) expect(await gone(pid), `pid ${pid} is still running`).toBe(true)
  })

  it("SIGINT while an --oracle process is answering: the replay target is closed first, the oracle process is gone, the process ends by the signal", async () => {
    const dir = tmp()
    const pid = join(dir, "oracle.pid")
    const oracle = join(dir, "hanging-oracle.sh")
    writeFileSync(oracle, `#!/bin/sh\necho $$ > ${pid}\nexec sleep 1000\n`)
    chmodSync(oracle, 0o755)
    const { child, ended } = start([...project, "--oracle", oracle, "--out", join(tmp(), "a.json")], { TMPDIR: tmp() })
    await waitFor("the oracle process to start", () => existsSync(pid) && readFileSync(pid, "utf8").trim() !== "")
    const oraclePid = Number(readFileSync(pid, "utf8").trim())
    await sleep(500)
    child.kill("SIGINT")
    const end = await Promise.race([ended, sleep(60000).then(() => "hung" as const)])
    if (end === "hung") {
      child.kill("SIGKILL")
      process.kill(oraclePid, "SIGKILL")
      throw new Error("analyze did not end within 60 s of SIGINT")
    }
    expect(end.signal).toBe("SIGINT")
    const oracleGone = await gone(oraclePid)
    if (!oracleGone) process.kill(oraclePid, "SIGKILL")
    expect(oracleGone, "the oracle process outlived the interrupted run").toBe(true)
  })
})

describe("analyze: `--root` defaults to the repository holding the lakefile above the working directory (T-RUN-09)", { timeout: 120000 }, () => {
  const project = ["--project", join(LEAN_REPLAY, "tsconfig.json")]
  it("run from a subdirectory of the repository, the generated workspace requires the repository; `--root` still wins", () => {
    const dir = tmp()
    const lake = fakeLake(dir, "exit 1")
    const out = join(tmp(), "a.json")
    const sub = join(REPO, "packages/cli")
    const home = tmp()
    const run = (args: string[]): void => void outputOf(NODE, ["--experimental-strip-types", CLI, "analyze", ...project, "--out", out, "--keep-workspace", ...args], { cwd: sub, env: { ...ENV, TSL_LAKE: lake, TMPDIR: home } })
    run([])
    const workspace = readdirSync(home).filter((n) => n.startsWith("tslean-analyze-"))
    expect(workspace).toHaveLength(1)
    // The default root is the repository (the nearest ancestor of packages/cli with a lakefile), not the working directory.
    expect(readFileSync(join(home, workspace[0]!, "lakefile.toml"), "utf8")).toContain(REPO)
    const report = JSON.parse(readFileSync(out, "utf8")) as Report
    expect(JSON.stringify(report)).not.toContain("has no lakefile.toml")
    // A root that is not the repository is named, with the flag, as the reason on every Lean side.
    const elsewhere = tmp()
    run(["--root", elsewhere])
    const refused = JSON.parse(readFileSync(out, "utf8")) as Report
    for (const row of refused.functions.filter((x) => x.verdict === "REFUTED")) expect(row.lean).toEqual({ k: "skipped", reason: `oracle unavailable: --root ${elsewhere} has no lakefile.toml (it must be this repository, which provides TsLean)` })
  })
})
