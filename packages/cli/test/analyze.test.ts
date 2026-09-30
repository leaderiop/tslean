import { execFileSync } from "node:child_process"
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import {
  aggregateVerdict,
  benchEntryVerdict,
  benchSet,
  NO_QUERY_REASON,
  summarizeQueries,
  type QueryVerdict,
  type SolvedQuery,
} from "../src/commands/analyze.ts"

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
  try {
    const stdout = execFileSync(NODE, ["--experimental-strip-types", CLI, ...args], {
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    })
    return { code: 0, stdout, stderr: "" }
  } catch (error) {
    const e = error as { status?: number; stdout?: string; stderr?: string }
    return { code: e.status ?? 1, stdout: e.stdout ?? "", stderr: e.stderr ?? "" }
  }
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

describe("ts-lean analyze CLI", () => {
  it("prints help with exit 0", () => {
    const r = runCli(["analyze", "--help"])
    expect(r.code).toBe(0)
    expect(r.stdout).toContain("Usage: ts-lean analyze")
    expect(r.stdout).toContain("--bench")
  })

  it("analyzes a project and writes a schema-valid report", { timeout: 30000 }, () => {
    const dir = makeProject()
    const out = join(dir, "analyze.json")
    const r = runCli(["analyze", "--project", join(dir, "tsconfig.json"), "--out", out])
    expect(r.code).toBe(0)
    const report = JSON.parse(readFileSync(out, "utf8")) as Record<string, unknown>
    expect(report["reportVersion"]).toBe("smt-analyze/1")
    expect(report["depth"]).toBe(3)
    expect(typeof (report["summary"] as Record<string, unknown>)["totalMs"]).toBe("number")
    const functions = report["functions"] as ReadonlyArray<{ fn: string; verdict: string; ms: number }>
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
      functions: ReadonlyArray<{ fn: string; query?: string; verdict: string; reason?: string; ms: number }>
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
    // Each function's time once, not once per row.
    const [spec, noFail] = rows("succ")
    expect(noFail!.ms).toBe(spec!.ms)
    expect(report.summary["totalMs"]).toBe(Math.round(spec!.ms + rows("greet")[0]!.ms))
    expect(r.stdout).toContain("analyze: 2 functions — 1 REFUTED, 0 BOUNDED, 0 unconfirmed, 1 unknown")
    expect(r.stdout).toContain("TSL-C6 bounded share: 0% of analyzed functions")
    expect(r.stdout).toContain("TSL-S8 unconfirmed counterexamples: 0 of 2 answered queries")
  })

  // T-M0-21: each CLI test spawns a process that loads the front end and
  // type-checks a project: measured 2.6 s (nested --out) and 1.5 s (depth) at
  // load ~95. Explicit budgets; the global 5 s limit is unchanged.
  it("writes the report into a nested --out directory", { timeout: 30000 }, () => {
    const dir = makeProject()
    const out = join(dir, "nested", "smt", "analyze.json")
    const r = runCli(["analyze", "--project", join(dir, "tsconfig.json"), "--out", out])
    expect(r.code).toBe(0)
    expect(readFileSync(out, "utf8")).toContain('"reportVersion": "smt-analyze/1"')
  })

  it("exits 2 for a project that cannot be opened", () => {
    const dir = makeTempDir()
    const r = runCli(["analyze", "--project", join(dir, "missing.json"), "--out", join(dir, "a.json")])
    expect(r.code).toBe(2)
    expect(r.stderr).toContain("analyze")
  })

  // Four in-process Z3 solves + replays: comfortably over vitest's 5 s default.
  it("runs the seeded-bug bench and records the median", { timeout: 60000 }, () => {
    const dir = makeProject()
    const out = join(dir, "analyze.json")
    const r = runCli(["analyze", "--project", join(dir, "tsconfig.json"), "--out", out, "--bench"])
    expect(r.code).toBe(0)
    const report = JSON.parse(readFileSync(out, "utf8")) as { bench: Record<string, unknown> }
    const bench = report["bench"] as {
      entries: ReadonlyArray<{ bug: string; verdict: string; ms: number }>
      medianMs: number | null
      confirmedCount: number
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
      expect(entry.ms).toBeGreaterThanOrEqual(0)
    }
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
  })

  it("respects the depth flag", { timeout: 30000 }, () => {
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
      functions: ReadonlyArray<{ fn: string; query?: string; verdict: string; reason?: string }>
      specDiagnostics: ReadonlyArray<{ code: string; file: string; line: number; column: number }>
    }
    const spec = report.functions.find((f) => f.fn === "score" && f.query === "spec")
    expect(spec, JSON.stringify(report.functions)).toBeDefined()
    // The early-return counterexample a = 6546435456, replayed with the
    // unused `b` defaulted (T-PS-10 guard, T-PS-11 replay).
    expect(spec?.verdict).toBe("REFUTED")
    expect(report.specDiagnostics).toEqual([
      expect.objectContaining({ code: "TSL-E260", file: "index.ts", line: 6, column: 1 }),
    ])
    expect(r.stdout).toContain("spec annotation: index.ts:6:1 TSL-E260")
    expect(readdirSync(dir).sort()).toEqual(["analyze.json", "index.ts", "tsconfig.json"])
  })
})

describe("analyze bench modules", () => {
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
  const replayAs = (verdict: "REFUTED" | "unconfirmed", reason?: string) => {
    const calls: string[] = []
    const replay = async (c: { readonly name: string }): Promise<QueryVerdict> => {
      calls.push(c.name)
      return { verdict, ...(reason === undefined ? {} : { reason }) }
    }
    return { calls, replay }
  }
  const neverReplay = async (): Promise<QueryVerdict> => {
    throw new Error("no counterexample to replay")
  }

  it("is not BOUNDED when the spec query is unknown and the no-fail query is bounded", async () => {
    expect(await benchEntryVerdict([TIMEOUT, noFailBounded], neverReplay)).toEqual({
      verdict: "unknown",
      query: "spec",
      reason: "timeout after 2000ms",
    })
  })

  it("is not BOUNDED when the no-fail query is unknown and the spec query is bounded", async () => {
    const noFailUnknown: SolvedQuery = { name: "no-fail", kind: "unknown", reason: "solver error: boom" }
    expect(await benchEntryVerdict([specBounded, noFailUnknown], neverReplay)).toEqual({
      verdict: "unknown",
      query: "no-fail",
      reason: "solver error: boom",
    })
  })

  it("replays a no-fail counterexample beside a bounded spec instead of folding it into BOUNDED", async () => {
    const unconfirmed = replayAs("unconfirmed", "havoc artifact")
    expect(await benchEntryVerdict([specBounded, cex("no-fail")], unconfirmed.replay)).toEqual({
      verdict: "unconfirmed",
      query: "no-fail",
      reason: "havoc artifact",
    })
    expect(unconfirmed.calls).toEqual(["no-fail"])
    const refuted = replayAs("REFUTED")
    expect(await benchEntryVerdict([specBounded, cex("no-fail")], refuted.replay)).toEqual({ verdict: "REFUTED", query: "no-fail" })
  })

  it("is BOUNDED when every query is bounded", async () => {
    expect(await benchEntryVerdict([specBounded, noFailBounded], neverReplay)).toEqual({ verdict: "BOUNDED", depth: 3 })
  })

  it("stops at a replay-confirmed spec counterexample, deciding spec first", async () => {
    const refuted = replayAs("REFUTED")
    expect(await benchEntryVerdict([cex("no-fail"), cex("spec")], refuted.replay)).toEqual({ verdict: "REFUTED", query: "spec" })
    expect(refuted.calls).toEqual(["spec"])
  })

  it("keeps an unconfirmed spec counterexample over a bounded no-fail", async () => {
    const unconfirmed = replayAs("unconfirmed", "encoder bug")
    expect(await benchEntryVerdict([cex("spec"), noFailBounded], unconfirmed.replay)).toEqual({
      verdict: "unconfirmed",
      query: "spec",
      reason: "encoder bug",
    })
  })

  it("is unknown when no query was answered", async () => {
    expect(await benchEntryVerdict([], neverReplay)).toEqual({ verdict: "unknown", reason: NO_QUERY_REASON })
  })
})

describe("aggregateVerdict", () => {
  const B = (query: string, depth: number): QueryVerdict => ({ verdict: "BOUNDED", query, depth })
  it("needs every query bounded for BOUNDED, at the smallest depth", () => {
    expect(aggregateVerdict([B("spec", 3), B("no-fail", 2)])).toEqual({ verdict: "BOUNDED", depth: 2 })
    expect(aggregateVerdict([B("spec", 3), { verdict: "unknown", query: "no-fail", reason: "r" }])).toEqual({
      verdict: "unknown",
      query: "no-fail",
      reason: "r",
    })
  })
  it("lets one replay-confirmed query refute, and prefers unconfirmed to unknown", () => {
    const refuted: QueryVerdict = { verdict: "REFUTED", query: "no-fail" }
    const unconfirmed: QueryVerdict = { verdict: "unconfirmed", query: "no-fail", reason: "u" }
    const unknown: QueryVerdict = { verdict: "unknown", query: "spec", reason: "t" }
    expect(aggregateVerdict([unknown, B("x", 1), refuted])).toBe(refuted)
    expect(aggregateVerdict([unknown, unconfirmed])).toBe(unconfirmed)
  })
  it("is unknown over no query", () => {
    expect(aggregateVerdict([])).toEqual({ verdict: "unknown", reason: NO_QUERY_REASON })
  })
})

// T-PS-21 review: the per-function summary hides an unconfirmed
// counterexample beside a REFUTED query of the same function (the function
// is REFUTED), yet TSL-S8 counts every unconfirmed counterexample. The
// summary's `queries` keeps the per-query counts.
describe("summarizeQueries", () => {
  it("counts every answered query, including an unconfirmed one a REFUTED function hides", () => {
    const rows: QueryVerdict[] = [
      { verdict: "REFUTED", query: "spec" },
      { verdict: "unconfirmed", query: "no-fail", reason: "encoder bug" },
      { verdict: "unknown", reason: NO_QUERY_REASON },
    ]
    expect(aggregateVerdict(rows.slice(0, 2)).verdict).toBe("REFUTED")
    expect(summarizeQueries(rows)).toEqual({ total: 2, refuted: 1, unconfirmed: 1, bounded: 0, unknown: 0 })
  })
})
