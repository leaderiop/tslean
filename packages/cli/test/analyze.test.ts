import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  benchConfirmedMs,
  benchEntryVerdict,
  benchSet,
  counterexampleJson,
  counterexampleLine,
  findingLines,
  formatTsl,
  parseAnalyzeArgs,
  redactBenchLabel,
  queryEvidence,
  replayRequestOf,
  replayedRow,
  run,
  runAnalyze,
  showValue,
  summarizeQueries,
  timingsPath,
  type AnsweredQuery,
  type SolvedQuery,
} from "../src/commands/analyze.ts"
import { decodeNumber, fromJson, typeTable, valueCodec, type TsirFunction, type TsirModule, type TslValue } from "@ts-lean/tsir"
import type { ReplayEvidence, ReplayStatus } from "@ts-lean/smt/reify.ts"
import type { ReplayRequest, ReplayRun, TsReplay } from "@ts-lean/smt"
import { openReplayTarget } from "../src/replay-target.ts"
import { BENCH_CATALOGUE, BENCH_MODULE, claimInvariants, judgeSpec, NO_QUERY_REASON } from "../src/claims.ts"
import type { AnalyzeReportView, QueryEvidence, ReplayOutcome } from "../src/claims.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("tsl-oracle")

/** The runs whose subject is the report read the fixture's TSIR from its recording (T-P6-370); the ones that start the CLI extract. */
const recorded = recordings(import.meta.url)
const extract = (tsconfig: string, root: string) => recorded(tsconfig, { root })

const codec = valueCodec(typeTable([]))
/** The untyped reading of a tsl-value/0 report value: numbers as numbers, strings as strings. */
const readBack = (v: TslValue): unknown =>
  v.k === "str" ? v.value
    : v.k === "arr" ? v.items.map(readBack)
      : v.k === "rec" ? Object.fromEntries(v.fields.map(([k, x]) => [k, readBack(x)]))
        : decodeNumber(v)

/** A replay record as smt reports it: raw facts only (`confirmed`, never a level). */
const REPLAYED: ReplayEvidence = {
  model: "(model)",
  depth: 1,
  args: [],
  replay: { status: "ok", detail: 0 },
  lean: { k: "skipped", reason: "scripted" },
  findings: [],
  request: null,
  faults: [],
  confirmed: false,
}

/** One counterexample query's evidence, as claims reads it. */
const cexOutcome = (confirmed: boolean, reason?: string): QueryEvidence => ({
  query: "spec",
  tier: "counterexample",
  replay: { confirmed, ...(reason === undefined ? {} : { reason }), input: [], ts: null },
})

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

const tempDirs: string[] = []
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "tslean-analyze-"))
  tempDirs.push(dir)
  return dir
}

function runCli(args: string[]): { code: number; stdout: string; stderr: string } {
  const { code, stdout, stderr } = runCommand(NODE, ["--experimental-strip-types", CLI, ...args])
  return { code, stdout, stderr: code === 0 ? "" : stderr }
}

const TSCONFIG = JSON.stringify({
  compilerOptions: {
    target: "esnext",
    strict: true,
    module: "esnext",
    moduleResolution: "bundler",
    noEmit: true,
  },
  include: ["./**/*.ts"],
})

function makeProject(): string {
  const dir = makeTempDir()
  writeFileSync(join(dir, "tsconfig.json"), TSCONFIG)
  writeFileSync(
    join(dir, "index.ts"),
    "export function twicex(x: number): number {\n  return x + x\n}\n",
  )
  return dir
}

/**
 * For rows that would pass a shorter limit on a full machine without a fault of the code. On 32 processors, alone in their file, they
 * take 7 to 19 s at a load of 55 to 70; "analyzes a project" takes 8 s there and took 46 s at a load of 75 to 90 (2026-12-28).
 */
const LOADED = 120_000

describe("ts-lean analyze CLI", () => {
  it("prints help with exit 0", () => {
    const r = runCli(["analyze", "--help"])
    expect(r.code).toBe(0)
    expect(r.stdout).toContain("Usage: ts-lean analyze")
    expect(r.stdout).toContain("--bench")
  })

  it("analyzes a project and writes a schema-valid report", { timeout: LOADED }, () => {
    const dir = makeProject()
    const out = join(dir, "analyze.json")
    const r = runCli(["analyze", "--project", join(dir, "tsconfig.json"), "--out", out])
    expect(r.code).toBe(0)
    const report = JSON.parse(readFileSync(out, "utf8")) as Record<string, unknown>
    expect(report["reportVersion"]).toBe("smt-analyze/4")
    expect(report["depth"]).toBe(3)
    // T-PS-20: no time in the report; the timings file beside it has them.
    expect(report["summary"]).not.toHaveProperty("totalMs")
    const timings = JSON.parse(readFileSync(timingsPath(out), "utf8")) as { reportVersion: string; totalMs: number }
    expect(timings.reportVersion).toBe("smt-analyze-timings/1")
    expect(typeof timings.totalMs).toBe("number")
    const functions = report["functions"] as ReadonlyArray<{ fn: string; verdict: string }>
    expect(functions).toHaveLength(1)
    expect(functions[0]?.fn).toBe("twicex")
    expect(["REFUTED", "unconfirmed", "BOUNDED", "unknown"]).toContain(functions[0]?.verdict)
    // The summary agrees with the rows: one row per query, one summary
    // count per function (T-PS-21).
    const summary = report["summary"] as Record<string, number> & { queries: Record<string, number> }
    expect(summary.queries["total"]).toBe(functions.length)
    expect(summary["functions"]).toBe(1)
    const verdict = functions[0]?.verdict
    expect(summary["refuted"]).toBe(verdict === "REFUTED" ? 1 : 0)
    expect(summary["unconfirmed"]).toBe(verdict === "unconfirmed" ? 1 : 0)
    expect(summary["bounded"]).toBe(verdict === "BOUNDED" ? 1 : 0)
    expect(summary["unknown"]).toBe(verdict === "unknown" ? 1 : 0)
  })

  // T-PS-21: the summary counted rows — one per QUERY — as functions, so a
  // function with a BOUNDED spec and a replay-confirmed no-fail input counted
  // as one BOUNDED function out of two (a 50 % TSL-C6 share for a function
  // with a real failing input), and a function with no planned query was
  // left out of the denominator.
  it("summarizes one verdict per function, never BOUNDED beside a failing query", { timeout: 60000 }, () => {
    const dir = makeTempDir()
    writeFileSync(join(dir, "tsconfig.json"), TSCONFIG)
    writeFileSync(
      join(dir, "index.ts"),
      [
        // A tautology: the spec query is BOUNDED, while `x + 1` has
        // non-safe-integer results (no-fail).
        "//@ ensures __result === __result || __result !== __result",
        "export function succ(x: number): number {",
        "  return x + 1",
        "}",
        "export function greet(name: string): string {",
        "  return name",
        "}",
        "",
      ].join("\n"),
    )
    const out = join(dir, "analyze.json")
    const r = runCli(["analyze", "--project", join(dir, "tsconfig.json"), "--out", out])
    expect(r.code).toBe(0)
    const report = JSON.parse(readFileSync(out, "utf8")) as {
      summary: Record<string, number> & { queries: Record<string, number> }
      functions: ReadonlyArray<{ fn: string; query?: string; verdict: string; reason?: string }>
    }
    const timings = JSON.parse(readFileSync(timingsPath(out), "utf8")) as {
      totalMs: number
      functions: ReadonlyArray<{ module: string; fn: string; ms: number }>
    }
    const rows = (fn: string) => report.functions.filter((f) => f.fn === fn)
    expect(rows("succ").map((f) => [f.query, f.verdict])).toEqual([
      ["spec", "BOUNDED"],
      // Replay confirms a non-safe-integer result (e.g. -Infinity).
      ["no-fail", "REFUTED"],
    ])
    expect(rows("greet").map((f) => [f.query ?? null, f.verdict, f.reason])).toEqual([[null, "unknown", NO_QUERY_REASON]])
    expect(report.summary).toMatchObject({ functions: 2, refuted: 1, unconfirmed: 0, bounded: 0, unknown: 1 })
    // Per answered query: greet's row answers none (T-PS-21 review).
    expect(report.summary.queries).toEqual({ total: 2, refuted: 1, unconfirmed: 0, bounded: 1, unknown: 0 })
    // Each function's time once, not once per row (in the timings file, T-PS-20).
    expect(timings.functions.map((f) => f.fn).sort()).toEqual(["greet", "succ"])
    expect(timings.totalMs).toBe(Math.round(timings.functions[0]!.ms + timings.functions[1]!.ms))
    expect(r.stdout).toContain("analyze: 2 functions — 1 REFUTED, 0 BOUNDED, 0 unconfirmed, 1 unknown")
    expect(r.stdout).toContain("TSL-C6 bounded share: 0% of analyzed functions")
    expect(r.stdout).toContain("TSL-S8 unconfirmed counterexamples: 0 of 2 answered queries")
  })

  // T-M0-21: each CLI test spawns a process that loads the front end and
  // type-checks a project: measured 2.6 s (nested --out) and 1.5 s (depth) at
  // load ~95. Explicit budgets; the global 5 s limit is unchanged.
  it("writes the report into a nested --out directory", { timeout: LOADED }, () => {
    const dir = makeProject()
    const out = join(dir, "nested", "smt", "analyze.json")
    const r = runCli(["analyze", "--project", join(dir, "tsconfig.json"), "--out", out])
    expect(r.code).toBe(0)
    expect(readFileSync(out, "utf8")).toContain('"reportVersion": "smt-analyze/4"')
    expect(readFileSync(timingsPath(out), "utf8")).toContain('"reportVersion": "smt-analyze-timings/1"')
  })

  it("exits 2 for a project that cannot be opened", () => {
    const dir = makeTempDir()
    const r = runCli(["analyze", "--project", join(dir, "missing.json"), "--out", join(dir, "a.json")])
    expect(r.code).toBe(2)
    expect(r.stderr).toContain("analyze")
  })

  // Four in-process Z3 solves + replays: comfortably over vitest's 5 s default.
  it("runs the seeded-bug bench and records the median", { timeout: LOADED }, () => {
    const dir = makeProject()
    const out = join(dir, "analyze.json")
    const r = runCli(["analyze", "--project", join(dir, "tsconfig.json"), "--out", out, "--bench"])
    expect(r.code).toBe(0)
    const report = JSON.parse(readFileSync(out, "utf8")) as { bench: Record<string, unknown> }
    expect(report).toHaveProperty("reportVersion", "smt-analyze/4")
    const bench = report["bench"] as {
      entries: ReadonlyArray<{ bug: string; module: string; fn: string; verdict: string; input?: Record<string, unknown>; result?: Record<string, unknown> }>
      confirmedCount: number
    }
    // T-PS-20: the bench times (and the TSL-E5 median) are in the timings file.
    expect(bench).not.toHaveProperty("medianMs")
    const timings = JSON.parse(readFileSync(timingsPath(out), "utf8")) as {
      bench: { entries: ReadonlyArray<{ bug: string; ms: number }>; medianMs: number | null; confirmedCount: number }
    }
    const bugs = bench["entries"].map((e) => e.bug)
    expect(bugs).toEqual([
      "wrong-arithmetic-op",
      "emod-vs-tmod",
      "off-by-one-bound",
      "dropped-negation",
    ])
    for (const entry of bench["entries"]) {
      expect(["REFUTED", "unconfirmed", "BOUNDED", "unknown"]).toContain(entry.verdict)
    }
    // T-CLAIM-09 (C08.11): every entry names its module and function (the declaration id `v:bench.ts#<fn>`), first in the
    // entry's key order, and the names are the bench catalogue's, in its order.
    expect(bench["entries"].map((e) => [e.module, e.fn])).toEqual([
      ["bench.ts", "wrongOp"],
      ["bench.ts", "emodBug"],
      ["bench.ts", "offByOne"],
      ["bench.ts", "droppedNeg"],
    ])
    for (const entry of bench["entries"]) expect(Object.keys(entry).slice(0, 4), entry.bug).toEqual(["module", "fn", "bug", "verdict"])
    expect(claimInvariants(report), "the written report passes its own invariants").toEqual([])
    expect(timings.bench.entries.map((e) => e.bug)).toEqual(bugs)
    for (const entry of timings.bench.entries) expect(entry.ms).toBeGreaterThanOrEqual(0)
    expect(timings.bench.confirmedCount).toBe(bench.confirmedCount)
    expect(typeof timings.bench.medianMs).toBe("number")
    expect(r.stdout).toContain(`TSL-E5 bench median: ${String(timings.bench.medianMs)} ms over 4 confirmed seeded bug(s)`)
    const confirmed = bench["entries"].filter((e) => e.verdict === "REFUTED" && (e as { query?: string }).query === "spec").length
    expect(bench["confirmedCount"]).toBe(confirmed)
    // T-PS-11: every seeded bug is confirmed by replaying the real module
    // (dropped-negation needed the (- 1) decode, off-by-one-bound the NaN one).
    expect(bench["entries"].map((e) => [e.bug, e.verdict, (e as { query?: string }).query])).toEqual([
      ["wrong-arithmetic-op", "REFUTED", "spec"],
      ["emod-vs-tmod", "REFUTED", "spec"],
      ["off-by-one-bound", "REFUTED", "spec"],
      ["dropped-negation", "REFUTED", "spec"],
    ])
    expect(bench["confirmedCount"]).toBe(4)
    // T-PS-20: every seeded bug carries its replayed input and real result.
    for (const entry of bench["entries"]) {
      expect(Object.keys(entry.input ?? {}), entry.bug).toEqual(["x"])
      expect(entry.result, entry.bug).toHaveProperty("actual")
    }
  })

  it("respects the depth flag", { timeout: LOADED }, () => {
    const dir = makeProject()
    const out = join(dir, "analyze.json")
    const r = runCli(["analyze", "--project", join(dir, "tsconfig.json"), "--out", out, "--depth", "1"])
    expect(r.code).toBe(0)
    const report = JSON.parse(readFileSync(out, "utf8")) as { depth: number }
    expect(report["depth"]).toBe(1)
  })

  // T-PS-12: the `//@` lines reach the planner through extraction.
  it("plans the spec query from //@ annotations and lists unattached annotations", { timeout: 60000 }, () => {
    const dir = makeTempDir()
    writeFileSync(join(dir, "tsconfig.json"), TSCONFIG)
    writeFileSync(
      join(dir, "index.ts"),
      [
        "//@ ensures __result > 0",
        "export function score(a: number, b: number): number {",
        "  if (a === 6546435456) return -1",
        "  return 1",
        "}",
        "//@ ensure __result > 0",
        "export function typo(n: number): number {",
        "  return n",
        "}",
        "",
      ].join("\n"),
    )
    const out = join(dir, "analyze.json")
    const r = runCli(["analyze", "--project", join(dir, "tsconfig.json"), "--out", out])
    expect(r.code).toBe(0)
    const report = JSON.parse(readFileSync(out, "utf8")) as {
      functions: ReadonlyArray<{ fn: string; query?: string; verdict: string; reason?: string; input?: unknown; result?: unknown }>
      specDiagnostics: ReadonlyArray<{ code: string; file: string; line: number; column: number }>
    }
    const spec = report.functions.find((f) => f.fn === "score" && f.query === "spec")
    expect(spec, JSON.stringify(report.functions)).toBeDefined()
    // The early-return counterexample a = 6546435456, replayed with the
    // unused `b` defaulted (T-PS-10 guard, T-PS-11 replay).
    expect(spec?.verdict).toBe("REFUTED")
    // T-PS-20: the report names the failing input — the magic number — and
    // the real result, without a direct engine call.
    expect(spec).toMatchObject({
      input: { a: { int: "6546435456" }, b: { int: "0" } },
      defaulted: ["b"],
      result: { actual: { int: "-1" } },
    })
    expect(spec).not.toHaveProperty("result.expected")
    expect(r.stdout).toContain("  index.ts score  REFUTED [spec]  input {a: 6546435456, b: 0 (unconstrained)}  returned -1")
    expect(report.specDiagnostics).toEqual([
      expect.objectContaining({ code: "TSL-E260", file: "index.ts", line: 6, column: 1 }),
    ])
    expect(r.stdout).toContain("spec annotation: index.ts:6:1 TSL-E260")
    expect(readdirSync(dir).sort()).toEqual(["analyze.json", "analyze.timings.json", "index.ts", "tsconfig.json"])
  })

  // T-PS-16, through the real front end. `shadow`'s inner `x` gets the id
  // `l:x#2` (T-P0-58); its first fresh copy used to spell `l_x_2_1`, the
  // symbol of the parameter `x_2_1`: Z3 rejected the duplicate and both
  // queries were `unknown`. `half` never reads `result`, and reify used to
  // look the parameter up under its bare name, reading the encoder's own
  // `result` constant: the real bug was an unconfirmed "encoder bug".
  it("analyzes parameters spelled like numbered locals or encoder symbols (T-PS-16)", { timeout: 60000 }, () => {
    const dir = makeTempDir()
    writeFileSync(join(dir, "tsconfig.json"), TSCONFIG)
    writeFileSync(
      join(dir, "index.ts"),
      [
        "//@ ensures __result > x",
        "export function shadow(x: number, x_2_1: number): number {",
        "  let r = x",
        "  {",
        "    const x = r + x_2_1",
        "    r = x",
        "  }",
        "  return r",
        "}",
        "export function half(result: boolean, x: number): number {",
        "  return x / 2",
        "}",
        "",
      ].join("\n"),
    )
    const out = join(dir, "analyze.json")
    const r = runCli(["analyze", "--project", join(dir, "tsconfig.json"), "--out", out])
    expect(r.code).toBe(0)
    const report = JSON.parse(readFileSync(out, "utf8")) as {
      functions: ReadonlyArray<{ fn: string; query?: string; verdict: string; reason?: string; input?: Record<string, unknown>; defaulted?: readonly string[] }>
    }
    const rows = report.functions.map((f) => [f.fn, f.query, f.verdict])
    expect(rows, JSON.stringify(report.functions)).toEqual([
      ["half", "no-fail", "REFUTED"],
      ["shadow", "spec", "REFUTED"],
      ["shadow", "no-fail", "REFUTED"],
    ])
    const half = report.functions.find((f) => f.fn === "half")
    expect(half).toMatchObject({ input: { result: false }, defaulted: ["result"] })
  })
})

describe("analyze bench modules", () => {
  // T-CLAIM-09 (C08.11): the report names each bench function by claims.BENCH_CATALOGUE, and `benchSet` builds exactly those.
  it("builds exactly the functions of claims.BENCH_CATALOGUE, in its module, in its order", () => {
    const set = benchSet()
    expect(set.map((b) => b.bug)).toEqual(BENCH_CATALOGUE.map((c) => c.bug))
    set.forEach(({ bug, tsir, source }, i) => {
      const { fn } = BENCH_CATALOGUE[i]!
      expect(tsir.path, bug).toBe(BENCH_MODULE)
      expect(tsir.functions.map((f) => f.id), bug).toEqual([`v:${BENCH_MODULE}#${fn}`])
      expect(tsir.functions[0]!.name, bug).toBe(fn)
      expect(source, bug).toContain(`export function ${fn}(`)
    })
    expect(new Set(BENCH_CATALOGUE.map((c) => c.fn)).size, "a function carries one bug").toBe(BENCH_CATALOGUE.length)
  })
  // T-P0-59: a bench module is a TsirModule and carries only its keys (it
  // used to carry the program envelope, `schemaVersion` included, which the
  // strict TSIR decoders refuse as unknown keys).
  it("carry exactly the TsirModule keys", () => {
    for (const { tsir } of benchSet()) {
      expect(Object.keys(tsir).sort()).toEqual(["assumptions", "constants", "externals", "functions", "path", "types"])
    }
  })
})

// T-PS-21: a bench entry (and a function in the summary) is labelled with the
// weakest claim its queries support. The bench used to answer BOUNDED when
// ANY query was bounded: a `spec` timeout beside a bounded `no-fail` was
// reported BOUNDED, and a `no-fail` counterexample beside a bounded `spec`
// was ignored.
describe("bench entry verdict", () => {
  const TIMEOUT: SolvedQuery = { name: "spec", kind: "unknown", reason: "timeout after 2000ms" }
  const specBounded: SolvedQuery = { name: "spec", kind: "bounded", depth: 3 }
  const noFailBounded: SolvedQuery = { name: "no-fail", kind: "bounded", depth: 3 }
  const cex = (name: string): SolvedQuery => ({ name, kind: "counterexample", model: `(model ${name})`, depth: 1, exact: true })
  // The replay stubs return the smt's raw record: `confirmed` and nothing about a level.
  const replayAs = (confirmed: boolean, reason?: string, status: ReplayStatus = "ok") => {
    const calls: string[] = []
    const replay = async (c: { readonly name: string }): Promise<ReplayEvidence> => {
      calls.push(c.name)
      return { ...REPLAYED, replay: { status, detail: 0 }, confirmed, ...(reason === undefined ? {} : { reason }) }
    }
    return { calls, replay }
  }
  const neverReplay = async (): Promise<ReplayEvidence> => {
    throw new Error("no counterexample to replay")
  }
  const levelOf = async (solved: readonly SolvedQuery[], replay: (c: { readonly name: string }) => Promise<ReplayEvidence>) => {
    const { judgement, query } = await benchEntryVerdict(solved, replay as never)
    return { level: judgement.level, query, reason: "reason" in judgement ? judgement.reason : undefined }
  }

  it("is not BOUNDED when the spec query is unknown and the no-fail query is bounded", async () => {
    expect(await levelOf([TIMEOUT, noFailBounded], neverReplay)).toEqual({ level: "unknown", query: "spec", reason: "timeout after 2000ms" })
  })

  it("is not BOUNDED when the no-fail query is unknown and the spec query is bounded", async () => {
    const noFailUnknown: SolvedQuery = { name: "no-fail", kind: "unknown", reason: "solver error: boom" }
    expect(await levelOf([specBounded, noFailUnknown], neverReplay)).toEqual({ level: "unknown", query: "no-fail", reason: "solver error: boom" })
  })

  it("replays a no-fail counterexample beside a bounded spec instead of folding it into BOUNDED", async () => {
    const unconfirmed = replayAs(false, "havoc artifact")
    expect(await levelOf([specBounded, cex("no-fail")], unconfirmed.replay)).toEqual({ level: "unconfirmed", query: "no-fail", reason: "havoc artifact" })
    expect(unconfirmed.calls).toEqual(["no-fail"])
    const refuted = replayAs(true)
    expect(await levelOf([specBounded, cex("no-fail")], refuted.replay)).toEqual({ level: "REFUTED", query: "no-fail", reason: undefined })
  })

  it("is BOUNDED when every query is bounded, at the smallest depth, naming no deciding query", async () => {
    const r = await benchEntryVerdict([specBounded, { ...noFailBounded, depth: 2 }], neverReplay)
    expect(r).toEqual({ judgement: { level: "BOUNDED", depth: 2 } })
  })

  it("stops at a replay-confirmed spec counterexample, deciding spec first", async () => {
    const refuted = replayAs(true)
    expect(await levelOf([cex("no-fail"), cex("spec")], refuted.replay)).toMatchObject({ level: "REFUTED", query: "spec" })
    expect(refuted.calls).toEqual(["spec"])
  })

  it("keeps going past an unconfirmed spec counterexample, and a later confirmed one still refutes", async () => {
    const seq: boolean[] = [false, true]
    const calls: string[] = []
    const replay = async (c: { readonly name: string }): Promise<ReplayEvidence> => {
      calls.push(c.name)
      return { ...REPLAYED, confirmed: seq.shift()!, reason: `r-${c.name}` }
    }
    const r = await benchEntryVerdict([cex("no-fail"), cex("spec")], replay as never)
    expect(calls).toEqual(["spec", "no-fail"])
    expect(r.judgement.level).toBe("REFUTED")
    expect(r.query).toBe("no-fail")
    expect(r.evidence?.reason).toBe("r-no-fail")
  })

  it("names the FIRST query of the entry's level as the deciding one, with its replay record", async () => {
    const seen: string[] = []
    const replay = async (c: { readonly name: string }): Promise<ReplayEvidence> => {
      seen.push(c.name)
      return { ...REPLAYED, confirmed: false, reason: `r-${c.name}` }
    }
    const r = await benchEntryVerdict([cex("no-fail"), cex("spec")], replay as never)
    expect(seen).toEqual(["spec", "no-fail"])
    expect(r.judgement).toMatchObject({ level: "unconfirmed", reason: "r-spec" })
    expect(r.query).toBe("spec")
    expect(r.evidence?.reason).toBe("r-spec")
  })

  it("keeps an unconfirmed spec counterexample over a bounded no-fail", async () => {
    const unconfirmed = replayAs(false, "encoder bug")
    expect(await levelOf([cex("spec"), noFailBounded], unconfirmed.replay)).toEqual({ level: "unconfirmed", query: "spec", reason: "encoder bug" })
  })

  it("is unknown when no query was answered", async () => {
    expect((await benchEntryVerdict([], neverReplay)).judgement).toEqual({ level: "unknown", reason: "no query planned: the function has no `//@ ensures` and its result is not a number" })
  })

  it("a replay record that says `confirmed` with a status that did not run never confirms (the replayStatus is read)", async () => {
    for (const status of ["outside", "failed", "timeout"] as const) {
      const lying = replayAs(true, "forged", status)
      const r = await benchEntryVerdict([cex("spec")], lying.replay)
      expect(r.judgement.level, status).toBe("unconfirmed")
    }
    for (const status of ["ok", "thrown"] as const) {
      expect((await benchEntryVerdict([cex("spec")], replayAs(true, undefined, status).replay)).judgement.level, status).toBe("REFUTED")
    }
  })
})

describe("TSL-E5 median entries (T-CLAIM-03)", () => {
  it("counts only the entries REFUTED by the spec query, in ascending time", () => {
    const refuted = (query: string): Pick<AnsweredQuery, "judgement" | "query"> => ({ judgement: judgeSpec([cexOutcome(true)]), query })
    const entries = [
      { label: refuted("spec"), ms: 30 },
      { label: refuted("no-fail"), ms: 1 },
      { label: { judgement: judgeSpec([cexOutcome(false, "u")]), query: "spec" }, ms: 2 },
      { label: { judgement: { level: "BOUNDED" as const, depth: 3 } }, ms: 3 },
      { label: refuted("spec"), ms: 10 },
    ]
    expect(benchConfirmedMs(entries)).toEqual([10, 30])
  })
})

describe("queryEvidence: raw facts for claims, no level (T-CLAIM-03)", () => {
  const cexQuery: SolvedQuery = { name: "spec", kind: "counterexample", model: "(m)", depth: 2, exact: false }
  it("maps a bounded and an unknown query to its tier", async () => {
    const never = async (): Promise<ReplayEvidence> => {
      throw new Error("no replay")
    }
    expect(await queryEvidence({ name: "no-fail", kind: "bounded", depth: 4 }, never)).toEqual({ query: "no-fail", tier: "bounded", depth: 4 })
    expect(await queryEvidence({ name: "spec", kind: "unknown", reason: "t" }, never)).toEqual({ query: "spec", tier: "unknown", reason: "t" })
  })
  it("maps a counterexample with its replay outcome: `confirmed` comes from the replayStatus", async () => {
    for (const [status, confirmed] of [["ok", true], ["thrown", true], ["outside", false], ["failed", false], ["timeout", false]] as const) {
      const e = await queryEvidence(cexQuery, async () => ({ ...REPLAYED, confirmed: true, replay: { status, detail: "d" }, refinements: 2 }))
      expect(e, status).toMatchObject({ query: "spec", tier: "counterexample", replay: { confirmed, rounds: 3 } })
    }
    const unconfirmed = await queryEvidence(cexQuery, async () => ({ ...REPLAYED, confirmed: false, reason: "why" }))
    expect(unconfirmed).toMatchObject({ replay: { confirmed: false, reason: "why", lean: { k: "skipped", reason: "scripted" } } })
  })
  it("the solver's `exact` reaches the replay (which uses it) and never the evidence (claims judges the replay alone, C08.12)", async () => {
    for (const exact of [true, false, undefined]) {
      const { exact: _exact, ...noExact } = cexQuery as SolvedQuery & { exact: boolean }
      const solved = { ...noExact, ...(exact === undefined ? {} : { exact }) } as SolvedQuery
      let seen: unknown
      const e = await queryEvidence(solved, async (cex) => {
        seen = cex
        return { ...REPLAYED, confirmed: true }
      })
      expect(seen, String(exact)).toBe(solved)
      expect(e, String(exact)).not.toHaveProperty("exact")
      expect(Object.keys(e).sort(), String(exact)).toEqual(["query", "replay", "tier"])
    }
  })
  it("the replay request carries the solver's `exact`, the model, the depth and the query, for both the project run and the bench (C08.12: the flag is spent there)", () => {
    for (const exact of [true, false]) {
      for (const [name, query] of [["spec", "spec"], ["no-fail", "no-fail"], ["other", "spec"]] as const) {
        const s = { name, kind: "counterexample", model: "(m)", depth: 2, exact } as const satisfies SolvedQuery
        expect(replayRequestOf(s), `${name} ${String(exact)}`).toEqual({ model: "(m)", depth: 2, query, exact })
      }
    }
  })
})

// The T-PS-21 table (aggregate verdicts) lives only in claims.test.ts, where `judgeSpec` is judged.

// T-PS-21 review: the per-function summary hides an unconfirmed
// counterexample beside a REFUTED query of the same function (the function
// is REFUTED), yet TSL-S8 counts every unconfirmed counterexample. The
// summary's `queries` keeps the per-query counts.
describe("summarizeQueries", () => {
  it("counts every answered query by its judgement, including an unconfirmed one a REFUTED function hides", () => {
    const rows: AnsweredQuery[] = [
      { judgement: judgeSpec([cexOutcome(true)]), query: "spec" },
      { judgement: judgeSpec([cexOutcome(false, "encoder bug")]), query: "no-fail", reason: "encoder bug" },
      { judgement: judgeSpec([]) },
    ]
    expect(judgeSpec([cexOutcome(true), cexOutcome(false)]).level).toBe("REFUTED")
    expect(summarizeQueries(rows)).toEqual({ total: 2, refuted: 1, unconfirmed: 1, bounded: 0, unknown: 0 })
  })
})

// T-PS-20: a REFUTED row carried only a reason ("an ensures clause is
// violated by the real result"): the failing input had to be re-derived with
// a direct engine call. The row now carries the replayed inputs by parameter
// name and the real result, and the report stays a pure function of the
// corpus (times moved to the timings file).
describe("counterexample inputs in the report (T-PS-20)", () => {
  it("writes byte-identical reports on two consecutive runs", { timeout: LOADED }, () => {
    const dir = makeTempDir()
    writeFileSync(join(dir, "tsconfig.json"), TSCONFIG)
    writeFileSync(
      join(dir, "index.ts"),
      [
        "//@ ensures __result > 0",
        "export function score(a: number, b: number): number {",
        "  if (a === 6546435456) return -1",
        "  return 1",
        "}",
        "//@ ensures __result === x + x",
        "export function wrongOp(x: number): number {",
        "  return x * x",
        "}",
        "",
      ].join("\n"),
    )
    const outs = [join(dir, "a.json"), join(dir, "b.json")]
    for (const out of outs) expect(runCli(["analyze", "--project", join(dir, "tsconfig.json"), "--out", out]).code).toBe(0)
    const [first, second] = outs.map((out) => readFileSync(out, "utf8"))
    expect(second).toBe(first)
    const report = JSON.parse(first!) as { functions: ReadonlyArray<{ fn: string; query?: string; verdict: string; input?: Record<string, unknown>; result?: Record<string, unknown> }> }
    // The magic number is in the report.
    expect(report.functions.find((f) => f.fn === "score" && f.query === "spec")?.input).toEqual({ a: { int: "6546435456" }, b: { int: "0" } })
    // An equality ensures reports what it demanded beside the real result.
    const wrong = report.functions.find((f) => f.fn === "wrongOp" && f.query === "spec")
    expect(wrong?.verdict).toBe("REFUTED")
    expect(Object.keys(wrong?.input ?? {})).toEqual(["x"])
    expect(Object.keys(wrong?.result ?? {})).toEqual(["actual", "expected"])
  })

  const fn = {
    id: "v:m.ts#f",
    name: "f",
    exported: true,
    typeParams: [],
    params: [
      { id: "l:a", name: "a", type: { k: "num" } },
      { id: "l:b", name: "b", type: { k: "num" } },
      { id: "l:c", name: "c", type: { k: "num" } },
      { id: "l:s", name: "s", type: { k: "str" } },
    ],
    result: { k: "num" },
  } as unknown as TsirFunction
  const mod = { path: "m.ts", types: [], functions: [fn] } as unknown as TsirModule
  const evidence = (over: Partial<ReplayEvidence>): ReplayEvidence => ({
    model: "(model)",
    depth: 1,
    args: [Number.NaN, Number.POSITIVE_INFINITY, -0, "NaN"],
    replay: { status: "ok", detail: -0 },
    confirmed: true,
    reason: "an ensures clause is violated by the real result",
    lean: { k: "skipped", reason: "scripted" },
    findings: [],
    request: null,
    faults: [],
    ...over,
  })

  it("encodes NaN, the infinities and -0 as tsl-value/0, unambiguous beside a string \"NaN\"", () => {
    const v = replayedRow(evidence({ expected: { value: Number.NEGATIVE_INFINITY }, defaulted: ["c"] }), fn, mod)
    expect(counterexampleJson(v.counterexample!)).toEqual({
      // Parameter order, not sorted. The string "NaN" is written in units:
      // it canonically shares its bare JSON with the number sentinel
      // (spec 009 §1/§3 rev 1.3, T-BUG-03/T-P4-12).
      input: { a: "NaN", b: "+Inf", c: { negZero: true }, s: { utf16: [78, 97, 78] } },
      defaulted: ["c"],
      result: { actual: { negZero: true }, expected: "-Inf" },
    })
    expect(Object.keys(counterexampleJson(v.counterexample!).input!)).toEqual(["a", "b", "c", "s"])
    expect(counterexampleLine({ module: "m.ts", fn: "f", query: "spec", judgement: judgeSpec([cexOutcome(true)]), ...v })).toBe(
      '  m.ts f  REFUTED [spec]  input {a: NaN, b: Infinity, c: -0 (unconstrained), s: "NaN"}  returned -0, expected -Infinity',
    )
    // Every value reads back with the untyped tsl-value/0 decoder alone: the
    // numbers as numbers, the string as the string.
    const input = counterexampleJson(v.counterexample!).input!
    const back = Object.fromEntries(Object.entries(input).map(([k, x]) => [k, readBack(fromJson(x))]))
    expect(back).toEqual({ a: Number.NaN, b: Number.POSITIVE_INFINITY, c: -0, s: "NaN" })
    expect(Object.is(back["c"], -0)).toBe(true)
  })

  it("keeps a sentinel-spelled string a string in untyped and nested positions", () => {
    // A num-typed result that is really a string (the type does not guide
    // it), and strings inside a record and an array.
    expect(counterexampleJson({ result: { kind: "returned", actual: showValue("+Inf", { k: "num" }, codec) } })).toEqual({ result: { actual: { utf16: [43, 73, 110, 102] } } })
    const nested = showValue({ tag: "-Inf", xs: ["NaN", "ok", Number.NaN] }, null, codec)
    expect(counterexampleJson({ result: { kind: "returned", actual: nested } })).toEqual({
      result: { actual: { rec: [["tag", { utf16: [45, 73, 110, 102] }], ["xs", { arr: [{ utf16: [78, 97, 78] }, "ok", "NaN"] }]] } },
    })
    expect(readBack(fromJson({ rec: [["tag", { utf16: [45, 73, 110, 102] }]] }))).toEqual({ tag: "-Inf" })
    expect(formatTsl({ k: "str", value: "NaN" })).toBe('"NaN"')
    expect(formatTsl({ k: "str", value: "\ud800" })).toBe('"\\ud800"')
    // `T | null | undefined` (T-P6-56): the two nils print as themselves.
    expect(formatTsl({ k: "null" })).toBe("null")
    expect(formatTsl({ k: "undef" })).toBe("undefined")
  })

  it("names the bench scratch directory as <bench>, so a runner error does not change the report between runs", () => {
    const label = redactBenchLabel({
      judgement: judgeSpec([cexOutcome(false, "x")]),
      reason: "replay failed: Cannot find module '/private/var/folders/x/T/tslean-bench-a1B2c3/wrong-arithmetic-op.ts' imported from file:///var/folders/x/T/tslean-bench-a1B2c3/x.ts",
      counterexample: { result: { kind: "threw", message: "Error: at /tmp/tslean-bench-Zz9_-0/m.ts" } },
    })
    expect(label.reason).toBe("replay failed: Cannot find module '<bench>/wrong-arithmetic-op.ts' imported from <bench>/x.ts")
    expect(label.counterexample?.result).toEqual({ kind: "threw", message: "Error: at <bench>/m.ts" })
    expect(redactBenchLabel({ judgement: { level: "BOUNDED", depth: 3 }, depth: 3 })).toEqual({ judgement: { level: "BOUNDED", depth: 3 }, depth: 3 })
  })

  it("reports a throw as the result", () => {
    const { reason: _reason, ...thrown } = evidence({ replay: { status: "thrown", detail: "RangeError: boom" } })
    const v = replayedRow(thrown, fn, mod)
    expect(v.reason).toBe("replay-confirmed on real TypeScript")
    expect(counterexampleJson(v.counterexample!).result).toEqual({ threw: "RangeError: boom" })
    expect(counterexampleLine({ module: "m.ts", fn: "f", judgement: judgeSpec([cexOutcome(true)]), ...v })).toContain("threw RangeError: boom")
  })

  it("a record that says `confirmed` with a status that did not run gets no confirmation text (the replayStatus is read)", () => {
    const { reason: _reason, ...forged } = evidence({ confirmed: true, replay: { status: "outside", detail: "call-stack RangeError" } })
    expect(replayedRow(forged, fn, mod).reason).toBeUndefined()
    expect(replayedRow({ ...forged, replay: { status: "thrown", detail: "boom" } }, fn, mod).reason).toBe("replay-confirmed on real TypeScript")
  })

  it("labels an unconfirmed model as such, never as a bug", () => {
    const v = replayedRow(
      evidence({ confirmed: false, reason: "encoder bug: the real result satisfies every ensures", args: [1, 2, 3, ""], replay: { status: "ok", detail: 4 } }),
      fn,
      mod,
    )
    const line = counterexampleLine({ module: "m.ts", fn: "f", query: "spec", judgement: judgeSpec([cexOutcome(false)]), ...v })
    expect(line).toContain("unconfirmed model — not a confirmed bug (encoder bug: the real result satisfies every ensures)")
    expect(line).not.toContain("REFUTED")
    expect(line).toContain('input {a: 1, b: 2, c: 3, s: ""}  returned 4')
  })

  it("records no input when replay did not decode one, and no result when nothing ran", () => {
    const v = replayedRow(
      evidence({ confirmed: false, reason: "encoder bug: model sort not decodable", args: [], replay: { status: "failed", detail: "x" } }),
      fn,
      mod,
    )
    expect(counterexampleJson(v.counterexample!)).toEqual({})
    const timedOut = replayedRow(evidence({ confirmed: false, reason: "replay failed: timed out after 5000 ms", replay: { status: "timeout", detail: "timed out after 5000 ms" } }), fn, mod)
    expect(counterexampleJson(timedOut.counterexample!)).not.toHaveProperty("result")
    expect(counterexampleJson(timedOut.counterexample!)).toHaveProperty("input")
    // A run outside the model (a call-stack overflow) records no result either.
    const outside = replayedRow(evidence({ confirmed: false, reason: "outside the model: call-stack RangeError: bounded recursion is a realm assumption", replay: { status: "outside", detail: "call-stack RangeError: bounded recursion is a realm assumption" } }), fn, mod)
    expect(outside.reason).toMatch(/^outside the model: /)
    expect(counterexampleJson(outside.counterexample!)).not.toHaveProperty("result")
  })

  it("opens ONE replay target per run, uses it for the module loop and the bench, and closes it", { timeout: 120000 }, async () => {
    const real = openReplayTarget({ timeoutMs: 5000 })
    const requests: ReplayRequest[] = []
    let opened = 0
    let closed = 0
    const counting = () => {
      opened += 1
      return {
        async replay(request: ReplayRequest): Promise<ReplayRun> {
          requests.push(request)
          return real.replay(request)
        },
        close(): void {
          closed += 1
          real.close()
        },
      }
    }
    const fixture = join(import.meta.dirname, "fixtures/analyze-bigint/tsconfig.json")
    const { report, stdout } = await runAnalyze({ bench: true, depth: 3, timeoutMs: 2000, leanReplay: "auto", help: false, project: fixture }, counting, extract)
    // The seeded functions of the bench have a count of their own (T-P6-459).
    expect(stdout).toMatch(/^analyze: bench: .*(counterexample|Lean)/m)
    expect(opened).toBe(1)
    expect(closed).toBe(1)
    // The project's own module (f, with the bigint parameter) and the four bench modules went through the same target.
    expect(requests.some((r) => r.fn.name === "f" && r.args[1] === 0n)).toBe(true)
    expect(new Set(requests.filter((r) => r.modulePath.includes("tslean-bench-")).map((r) => r.modulePath)).size).toBeGreaterThanOrEqual(4)
    const row = (report["functions"] as Array<{ fn: string; verdict: string }>).find((r) => r.fn === "f")
    expect(row?.verdict).toBe("REFUTED")
  })

  it("puts the timings file beside the report", () => {
    expect(timingsPath("out/analyze.json")).toBe("out/analyze.timings.json")
    expect(timingsPath("report")).toBe("report.timings.json")
  })
})


/* ---------------- T-RUN-03: the smt-analyze/4 report ---------------- */

const LEAN_FIXTURE = join(import.meta.dirname, "fixtures/analyze-lean-replay")
const BASE_ARGS = { bench: false, depth: 3, timeoutMs: 2000, leanReplay: "auto", help: false } as const

describe("analyze flags (T-RUN-03)", () => {
  it("parses --oracle and --lean-replay; a bad value is a usage error, never a silent default", () => {
    expect(parseAnalyzeArgs([])).toMatchObject({ leanReplay: "auto" })
    expect(parseAnalyzeArgs([]).oracle).toBeUndefined()
    expect(parseAnalyzeArgs(["--oracle", "/x/tsl-oracle", "--lean-replay", "off"])).toMatchObject({ oracle: "/x/tsl-oracle", leanReplay: "off" })
    expect(parseAnalyzeArgs(["--lean-replay", "auto"]).usageError).toBeUndefined()
    expect(parseAnalyzeArgs(["--lean-replay", "sometimes"]).usageError).toBe("--lean-replay needs auto or off")
    expect(parseAnalyzeArgs(["--lean-replay"]).usageError).toBe("--lean-replay needs auto or off")
    expect(parseAnalyzeArgs(["--oracle"]).usageError).toBe("--oracle needs an executable path")
  })
})

describe("replayStatus: the TS side of every replay, machine-readable (T-RUN-03, spec 010 §7)", () => {
  const scripted = (ts: TsReplay) => () => ({
    async replay(): Promise<ReplayRun> {
      return { ts, lean: { k: "skipped", reason: "scripted" }, request: null, faults: [] }
    },
    close(): void {},
  })
  // One row of each status through the scripted target, with the `reason` prose unchanged (it is not the contract).
  const CASES: ReadonlyArray<readonly [string, TsReplay, "REFUTED" | "unconfirmed", string | RegExp]> = [
    ["ok", { k: "returned", value: 0 }, "REFUTED", "an ensures clause is violated by the real result"],
    ["thrown", { k: "threw", message: "boom" }, "REFUTED", "replay-confirmed on real TypeScript"],
    ["outside", { k: "outside", reason: "call-stack RangeError: bounded recursion is a realm assumption" }, "unconfirmed", "outside the model: call-stack RangeError: bounded recursion is a realm assumption"],
    ["failed", { k: "failed", reason: "the worker died" }, "unconfirmed", "replay failed: the worker died"],
    ["timeout", { k: "timeout", reason: "timed out after 5000 ms" }, "unconfirmed", "replay failed: timed out after 5000 ms"],
  ]
  for (const [status, ts, verdict, reason] of CASES) {
    it(`${status}: the row is ${verdict}, its replayStatus is ${status}, its reason keeps its wording`, { timeout: 60000 }, async () => {
      const { report } = await runAnalyze({ ...BASE_ARGS, project: join(LEAN_FIXTURE, "tsconfig.json") }, scripted(ts), extract)
      const row = (report["functions"] as Array<Record<string, unknown>>).find((r) => r["fn"] === "wrong" && r["query"] === "spec")!
      expect(row["verdict"]).toBe(verdict)
      expect(row["replayStatus"]).toBe(status)
      expect(row["reason"]).toBe(reason)
      expect(row["lean"]).toEqual({ k: "skipped", reason: "scripted" })
      // A REFUTED row has an ok/thrown replay; the other statuses are unconfirmed.
      expect(["ok", "thrown"].includes(status)).toBe(verdict === "REFUTED")
      // The summary counts the rows by status.
      const summary = report["summary"] as Record<string, number>
      expect([summary["replayOutside"], summary["replayFailed"], summary["replayTimeout"]]).toEqual([status === "outside" ? 2 : 0, status === "failed" ? 2 : 0, status === "timeout" ? 2 : 0])
    })
  }

  it.each([
    // No program is known that makes the translator throw: a record without a name does.
    ["the translator throws: a fault of ts-lean, named with the functions it touched on standard error, and in the report", { path: "z.ts", types: [{ k: "record" }], functions: [], constants: [], externals: [], assumptions: [] }, /^analyze: INTERNAL ERROR OF TS-LEAN: the translator stopped on this program: .+\. This is a fault of ts-lean, .* 1 function was read from the TSIR alone, .*: \S+ wrong$/m, true],
    ["the translator refuses the program as a whole: said, and no fault of ts-lean", { path: "TsLean.ts", types: [], functions: [], constants: [], externals: [], assumptions: [] }, /^analyze: THE TRANSLATOR REFUSED THE WHOLE PROGRAM, .* 1 function was read from the TSIR alone: \S+ wrong\./m, false],
    ["neither", null, null, false],
  ])("%s (T-P6-459)", { timeout: 60000 }, async (_, extra, line, inReport) => {
    const said: string[] = []
    const error = vi.spyOn(console, "error").mockImplementation((text) => void said.push(String(text)))
    const { report, stdout } = await runAnalyze({ ...BASE_ARGS, project: join(LEAN_FIXTURE, "tsconfig.json") }, (env) => openReplayTarget({ ...env, oracle: () => ({ unavailable: "oracle unavailable: none here" }) }), async (tsconfig, dir) => {
      const extracted = await extract(tsconfig, dir)
      return extra === null ? extracted : { ...extracted, program: { ...extracted.program, modules: [...extracted.program.modules, extra as unknown as TsirModule] } }
    }).finally(() => error.mockRestore())
    // An error of ts-lean is on standard error (T-P6-464), what the program is refused for beside the results.
    if (line === null || inReport) expect(stdout).not.toMatch(/TRANSLATOR|INTERNAL/i)
    if (line !== null) expect(inReport ? said.join("\n") : stdout).toMatch(line)
    if (!inReport) expect(said).toEqual([])
    const failure = (report["summary"] as { translatorFailure?: { functions: string[] } }).translatorFailure
    expect(failure?.functions.map((f) => f.split(" ")[1])).toEqual(inReport ? ["wrong"] : undefined)
  })

  it("on the corpus, the modules outside `apps/` are named as not analyzed (T-P6-459)", async () => {
    const empty = (path: string): TsirModule => ({ path, types: [], functions: [], constants: [], externals: [], assumptions: [] }) as unknown as TsirModule
    const args = { ...BASE_ARGS }
    delete (args as { project?: string }).project
    const { stdout } = await runAnalyze(args, scripted({ k: "returned", value: 0 }), async () => {
      const extracted = await extract(join(LEAN_FIXTURE, "tsconfig.json"), LEAN_FIXTURE)
      return { ...extracted, program: { ...extracted.program, modules: ["apps/a.ts", "lib/b.ts", "lib/c.ts"].map(empty) }, outcomes: ["v:apps/a.ts#y", "v:lib/b.ts#z"].map((decl) => ({ decl, status: "refused" })) } as never
    })
    // A refused function of a module that is not analyzed at all is not named a second time.
    expect(stdout).toContain("analyze: NOT ANALYZED: the front end refused 1 function or constant: apps/a.ts y.")
    expect(stdout).toContain("\nanalyze: NOT ANALYZED: 2 modules outside `apps/`: lib/b.ts, lib/c.ts\n")
  })

  it("`replayStatus` is independent of `lean`: a Lean side that is `outside` does not make the TS replay outside", () => {
    const v = replayedRow(
      {
        model: "(model)", depth: 1, args: [1, 2, 3, ""], replay: { status: "ok", detail: 4 }, confirmed: true, reason: "an ensures clause is violated by the real result",
        lean: { k: "outside", reason: "none:external" }, findings: [], request: null, faults: [],
      },
      { id: "v:m.ts#f", name: "f", params: [{ id: "l:a", name: "a", type: { k: "num" } }, { id: "l:b", name: "b", type: { k: "num" } }, { id: "l:c", name: "c", type: { k: "num" } }, { id: "l:s", name: "s", type: { k: "str" } }], result: { k: "num" } } as unknown as TsirFunction,
      { path: "m.ts", types: [], functions: [] } as unknown as TsirModule,
    )
    expect(v.replay).toMatchObject({ status: "ok", lean: { k: "outside", reason: "none:external" }, findings: [], faults: [] })
  })
})

describe("the report parses as T-CLAIM-01's AnalyzeReportView (T-RUN-03)", () => {
  // The exact `lean` union of T-CLAIM-01's ReplayOutcome, by construction: a value that does not satisfy it does not compile.
  const exactLean = (lean: unknown): NonNullable<ReplayOutcome["lean"]> => {
    const l = lean as Record<string, unknown>
    const keys = Object.keys(l).sort().join(",")
    switch (l["k"]) {
      case "agree": expect(keys).toBe("k"); return { k: "agree" }
      case "diverge": expect(keys).toBe("k,kind,lean,ts"); return { k: "diverge", kind: String(l["kind"]), ts: String(l["ts"]), lean: String(l["lean"]) }
      case "outside": expect(keys).toBe("k,reason"); return { k: "outside", reason: String(l["reason"]) }
      case "harness": expect(keys).toBe("detail,k"); return { k: "harness", detail: String(l["detail"]) }
      case "skipped": expect(keys).toBe("k,reason"); return { k: "skipped", reason: String(l["reason"]) }
      default: throw new Error(`not a lean replay: ${JSON.stringify(lean)}`)
    }
  }
  const check = (view: AnalyzeReportView): number => {
    expect(view.reportVersion).toBe("smt-analyze/4")
    expect(claimInvariants(view)).toEqual([])
    const replayed = view.functions.filter((r) => r.verdict === "REFUTED" || r.verdict === "unconfirmed") as Array<{ lean?: unknown; findings?: unknown; replayStatus?: unknown }>
    for (const row of replayed) {
      expect(row.lean, JSON.stringify(row)).not.toBeUndefined()
      exactLean(row.lean)
      expect(Array.isArray(row.findings)).toBe(true)
      expect(["ok", "thrown", "outside", "failed", "timeout"]).toContain(row.replayStatus)
    }
    return replayed.length
  }

  it("a project report with a fake oracle (agree, diverge) and a bench report", { timeout: 120000 }, () => {
    const dir = makeTempDir()
    const out = join(dir, "a.json")
    const r = runCli(["analyze", "--project", join(LEAN_FIXTURE, "tsconfig.json"), "--oracle", join(LEAN_FIXTURE, "fake-oracle.mjs"), "--bench", "--out", out])
    expect(r.code).toBe(0)
    const report = JSON.parse(readFileSync(out, "utf8")) as AnalyzeReportView & { bench: { entries: Array<Record<string, unknown>> } }
    expect(check(report)).toBeGreaterThan(0)
    const leans = (report.functions as ReadonlyArray<{ lean?: { k: string } }>).flatMap((x) => (x.lean === undefined ? [] : [x.lean.k]))
    expect(new Set(leans)).toEqual(new Set(["agree", "diverge"]))
    // `--oracle` replaces the oracle in every mode (T-RUN-04), the bench's included: the fake knows no seeded function, so
    // each entry's Lean side is the oracle's own refusal, a harness finding (never the retired placeholder skip).
    expect(report.bench.entries).toHaveLength(4)
    for (const entry of report.bench.entries) {
      expect(entry["lean"], JSON.stringify(entry)).toMatchObject({ k: "harness", detail: expect.stringContaining(`fake oracle: unknown function v:${String(entry["module"])}#${String(entry["fn"])}`) })
      expect(entry["replayStatus"]).toBe("ok")
      expect(entry["findings"]).toEqual([expect.objectContaining({ k: "harness" })])
    }
    // Gap B (T-RUN-03 review): the summary counts function rows only. The four bench entries' Lean skips are NOT in `leanSkipped` (stated in EL-COMP-010 section 7); the project's own rows were not skipped, so it is empty.
    const summary = (report as unknown as { summary: { leanSkipped: Record<string, number>; leanOutcomes: { skipped: number } } }).summary
    expect(summary.leanSkipped).toEqual({})
    expect(summary.leanOutcomes.skipped).toBe(0)
  })

  it("the corpus report (analyze with no flags) parses too", { timeout: 120000 }, () => {
    const out = join(makeTempDir(), "corpus.json")
    const r = runCli(["analyze", "--out", out])
    expect(r.code).toBe(0)
    const report = JSON.parse(readFileSync(out, "utf8")) as AnalyzeReportView
    check(report)
    expect(report.modules.length).toBeGreaterThan(10)
    expect(report.modules.every((m) => m.path.startsWith("apps/"))).toBe(true)
  })
})

describe("findingLines: the stdout lines under a replayed row (T-RUN-03)", () => {
  const row = (texts: string[]): AnsweredQuery => ({ judgement: judgeSpec([cexOutcome(true)]), replay: { findings: texts.map((text) => ({ json: {}, text })) } }) as unknown as AnsweredQuery

  it("prints one line per distinct finding text, in order: the same fault leaked by several attempts is named once", () => {
    expect(findingLines(row(["fault: rej", "translation divergence [ok/ok]: x", "fault: rej", "fault: other", "fault: rej"]))).toEqual([
      "  fault: rej",
      "  translation divergence [ok/ok]: x",
      "  fault: other",
    ])
  })

  it("a row with no replay or no findings prints nothing", () => {
    expect(findingLines({ depth: 1 })).toEqual([])
    expect(findingLines(row([]))).toEqual([])
  })
})

// T-CLAIM-03 (TSL-S8, C08.7): analyze checks its own document before writing it. A REFUTED row without its replay
// record, a replayStatus that cannot confirm, or a malformed module hash is an internal error, never a silent report.
describe("analyze checks its report with claims.claimInvariants before writing it (T-CLAIM-03)", () => {
  const scripted = (ts: TsReplay) => () => ({
    async replay(): Promise<ReplayRun> {
      return { ts, lean: { k: "skipped", reason: "scripted" }, request: null, faults: [] }
    },
    close(): void {},
  })
  const realRun = async () => runAnalyze({ ...BASE_ARGS, project: join(LEAN_FIXTURE, "tsconfig.json") }, scripted({ k: "returned", value: 0 }), extract)
  type Doc = { report: Record<string, unknown>; timings: Record<string, unknown>; stdout: string }
  const tamper = (result: Doc, edit: (rows: Array<Record<string, unknown>>, report: Record<string, unknown>) => void): Doc => {
    const report = structuredClone(result.report)
    edit(report["functions"] as Array<Record<string, unknown>>, report)
    return { ...result, report }
  }
  const argvTo = (out: string) => ["--project", join(LEAN_FIXTURE, "tsconfig.json"), "--out", out]
  const runWith = async (doc: Doc) => {
    const out = join(makeTempDir(), "r.json")
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    try {
      const code = await run(argvTo(out), async () => doc)
      return { code, out, stderr: err.mock.calls.map((c) => String(c[0])).join("\n"), stdout: log.mock.calls.map((c) => String(c[0])).join("\n") }
    } finally {
      err.mockRestore()
      log.mockRestore()
    }
  }

  it("writes a genuine report (the same seam, untampered): exit 0, report and timings written", { timeout: 60000 }, async () => {
    const r = await runWith(await realRun())
    expect(r.code).toBe(0)
    expect(existsSync(r.out)).toBe(true)
    expect(existsSync(timingsPath(r.out))).toBe(true)
  })

  it("a REFUTED row that lost its input: exit 1, the problem named, nothing written", { timeout: 60000 }, async () => {
    const real = await realRun()
    expect(claimInvariants(real.report)).toEqual([])
    const bad = tamper(real, (rows) => {
      const refuted = rows.find((x) => x["verdict"] === "REFUTED")!
      delete refuted["input"]
    })
    expect(claimInvariants(bad.report)).toEqual([expect.stringMatching(/^functions\[\d+\]: REFUTED without the replay record/)])
    const r = await runWith(bad)
    expect(r.code).toBe(1)
    expect(r.stderr).toMatch(/^ts-lean internal error: invalid smt-analyze\/4: functions\[\d+\]: REFUTED without the replay record/)
    expect(existsSync(r.out)).toBe(false)
    expect(existsSync(timingsPath(r.out))).toBe(false)
    expect(r.stdout).not.toContain("report written")
  })

  it("a REFUTED row whose replayStatus is outside, and a malformed module hash: exit 1, nothing written", { timeout: 60000 }, async () => {
    const real = await realRun()
    const status = await runWith(tamper(real, (rows) => void (rows.find((x) => x["verdict"] === "REFUTED")!["replayStatus"] = "outside")))
    expect(status.code).toBe(1)
    expect(status.stderr).toContain("REFUTED but its replayStatus is outside")
    expect(existsSync(status.out)).toBe(false)
    const hash = await runWith(tamper(real, (_rows, report) => void ((report["modules"] as Array<Record<string, unknown>>)[0]!["tsirHash"] = "nope")))
    expect(hash.code).toBe(1)
    expect(hash.stderr).toContain("tsirHash")
    expect(existsSync(hash.out)).toBe(false)
  })

  it("a summary that disagrees with the rows is refused too (the level of a function is claims' judgement of its rows)", { timeout: 60000 }, async () => {
    const real = await realRun()
    const r = await runWith(tamper(real, (_rows, report) => void ((report["summary"] as Record<string, unknown>)["bounded"] = 99)))
    expect(r.code).toBe(1)
    expect(r.stderr).toContain("summary.bounded: recorded 99")
    expect(existsSync(r.out)).toBe(false)
  })
})
