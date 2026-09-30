import { execFileSync } from "node:child_process"
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { benchSet } from "../src/commands/analyze.ts"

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
    // The summary agrees with the per-function rows.
    const summary = report["summary"] as Record<string, number>
    expect(summary["functions"]).toBe(functions.length)
    expect(summary["refuted"]).toBe(functions.filter((f) => f.verdict === "REFUTED").length)
    expect(summary["unconfirmed"]).toBe(functions.filter((f) => f.verdict === "unconfirmed").length)
    expect(summary["bounded"]).toBe(functions.filter((f) => f.verdict === "BOUNDED").length)
    expect(summary["unknown"]).toBe(functions.filter((f) => f.verdict === "unknown").length)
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
    const confirmed = bench["entries"].filter((e) => e.verdict === "REFUTED").length
    expect(bench["confirmedCount"]).toBe(confirmed)
    // T-PS-11: every seeded bug is confirmed by replaying the real module
    // (dropped-negation needed the (- 1) decode, off-by-one-bound the NaN one).
    expect(bench["entries"].map((e) => [e.bug, e.verdict])).toEqual([
      ["wrong-arithmetic-op", "REFUTED"],
      ["emod-vs-tmod", "REFUTED"],
      ["off-by-one-bound", "REFUTED"],
      ["dropped-negation", "REFUTED"],
    ])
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
