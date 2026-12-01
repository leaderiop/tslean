/**
 * Step vocabulary for the claim levels of `ts-lean analyze` and `ts-lean report`
 * (REQ-EL-013, BDD-S46..S51; BEH-EL-010, BEH-EL-011). Steps invoke the real CLI
 * as a child process on `fixtures/analyze-claims/` and assert on the exit code,
 * the text summary and the documents it writes (`smt-analyze/4`, `tsl-claims/0`).
 * Nothing here judges a level: every level asserted is the one the CLI wrote.
 * The judged per-function level (`judgeSpec` in `packages/cli/src/claims.ts`)
 * is asserted where the user sees it: the analyze summary counts and the
 * combined report's spec headline of every fixture function (BDD-S51),
 * including the N of BOUNDED(N); the analyze rows assert the per-query
 * solver facts (verdict, depth, reason, replay record).
 *
 * Every output goes to a fresh temp directory per scenario (removed by the next
 * Given, and by `removeAnalyzeScratch` after the last one): the fixture tree is
 * only read.
 */
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { defineSteps } from "@effect-cucumber/vitest"
import { World } from "./SharedWorld.ts"

const REPO_ROOT = decodeURIComponent(new URL("../..", import.meta.url).pathname.replace(/\/$/, ""))
const ANALYZE_CLAIMS_DIR = path.join(REPO_ROOT, "fixtures", "analyze-claims")
const MODULE = "claims.ts"

interface AnalyzeRow {
  readonly module: string
  readonly fn: string
  readonly verdict: string
  readonly query?: string
  readonly depth?: number
  readonly reason?: string
  readonly input?: unknown
  readonly result?: { readonly actual?: unknown; readonly expected?: unknown; readonly threw?: string }
  readonly replayStatus?: string
}
interface AnalyzeReport {
  readonly reportVersion: string
  readonly summary: Readonly<Record<string, unknown>> & { readonly queries: Readonly<Record<string, number>> }
  readonly functions: readonly AnalyzeRow[]
}
interface ClaimsReport {
  readonly verdict: string
  readonly verdictReasons: readonly string[]
  readonly summary: Readonly<Record<string, number>>
  readonly declarations: readonly { readonly id: string; readonly spec: { readonly headline: { readonly level: string; readonly depth?: number } } | null }[]
}
interface Run {
  readonly status: number
  readonly stdout: string
  readonly stderr: string
}

/** Per-scenario state (vitest runs with isolate:false; every Given resets it). */
let dir: string | undefined
let analyzeRun: (Run & { readonly report: AnalyzeReport | null }) | undefined
let reportRun: (Run & { readonly doc: ClaimsReport | null }) | undefined
let verifyReport: string | undefined
let runs = 0

function reset(): void {
  if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
  dir = mkdtempSync(path.join(tmpdir(), "tsl-bdd-analyze-"))
  analyzeRun = undefined
  reportRun = undefined
  verifyReport = undefined
}

/** Removes the last scenario's temp directory (the runner calls it after all scenarios). */
export function removeAnalyzeScratch(): void {
  if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
  dir = undefined
}

function scratch(): string {
  assert.ok(dir !== undefined, "no fixture project was given")
  return dir
}

function cli(args: readonly string[]): Run {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", path.join(REPO_ROOT, "packages/cli/src/main.ts"), ...args], {
    encoding: "utf8",
    cwd: REPO_ROOT,
    maxBuffer: 64 * 1024 * 1024,
  })
  return { status: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" }
}

const analyzeOut = (): string => path.join(scratch(), "analyze.json")

function runAnalyze(extra: readonly string[]): void {
  // A fresh path per run: a run that writes nothing must not leave the previous run's report readable.
  const out = path.join(scratch(), `analyze-${++runs}.json`)
  const r = cli(["analyze", "--project", path.join(ANALYZE_CLAIMS_DIR, "tsconfig.json"), "--out", out, "--lean-replay", "off", ...extra])
  const report = existsSync(out) ? (JSON.parse(readFileSync(out, "utf8")) as AnalyzeReport) : null
  if (report !== null) writeFileSync(analyzeOut(), `${JSON.stringify(report, null, 2)}\n`)
  analyzeRun = { ...r, report }
}

function analyzed(): AnalyzeReport {
  assert.ok(analyzeRun !== undefined, "analyze did not run")
  assert.ok(analyzeRun.report !== null, `no analyze report written; stdout: ${analyzeRun.stdout.slice(0, 1000)} stderr: ${analyzeRun.stderr.slice(0, 1000)}`)
  return analyzeRun.report
}

function rowsOf(fn: string): readonly AnalyzeRow[] {
  return analyzed().functions.filter((r) => r.module === MODULE && r.fn === fn)
}

function rowOf(query: string, fn: string): AnalyzeRow {
  const row = rowsOf(fn).find((r) => (r.query ?? "spec") === query)
  assert.ok(row !== undefined, `no ${query} row for ${fn}: ${JSON.stringify(rowsOf(fn))}`)
  return row
}

function combined(): ClaimsReport {
  assert.ok(reportRun !== undefined, "report did not run")
  assert.ok(reportRun.doc !== null, `no combined report written; stdout: ${reportRun.stdout.slice(0, 1000)} stderr: ${reportRun.stderr.slice(0, 1000)}`)
  return reportRun.doc
}

function specHeadline(fn: string): { readonly level: string; readonly depth?: number } {
  const decl = combined().declarations.find((d) => d.id === `v:${MODULE}#${fn}`)
  assert.ok(decl !== undefined, `no declaration v:${MODULE}#${fn}`)
  assert.ok(decl.spec !== null, `no spec claim for v:${MODULE}#${fn}`)
  return decl.spec.headline
}

export const analyzeSteps = defineSteps<World>(({ Given, When, Then }) => {
  Given("the analyze-claims fixture project", function* () {
    assert.ok(existsSync(path.join(ANALYZE_CLAIMS_DIR, "tsconfig.json")) && existsSync(path.join(ANALYZE_CLAIMS_DIR, MODULE)), `missing fixture ${ANALYZE_CLAIMS_DIR}`)
    reset()
  })

  When("analyze runs on the project", function* () {
    runAnalyze([])
  })

  When("analyze runs on the project with a solver timeout of {int} ms", function* (ms: number) {
    runAnalyze(["--timeout", String(ms)])
  })

  When("verify runs on the project", function* () {
    const report = path.join(scratch(), "verify.json")
    const r = cli(["verify", "--gate", "--project", path.join(ANALYZE_CLAIMS_DIR, "tsconfig.json"), "--workspace", path.join(scratch(), "workspace"), "--report", report])
    assert.equal(r.status, 0, `verify failed; stdout: ${r.stdout.slice(0, 2000)} stderr: ${r.stderr.slice(0, 1000)}`)
    assert.ok(existsSync(report), "verify wrote no report")
    verifyReport = report
  })

  When("report combines the verify report, the analyze report and a DRT report that ran nothing", function* () {
    assert.ok(verifyReport !== undefined, "verify did not run")
    analyzed()
    const out = path.join(scratch(), `claims-${++runs}.json`)
    const r = cli(["report", "--verify", verifyReport, "--smt", analyzeOut(), "--drt", path.join(ANALYZE_CLAIMS_DIR, "drt-ran-nothing.json"), "--out", out])
    reportRun = { ...r, doc: existsSync(out) ? (JSON.parse(readFileSync(out, "utf8")) as ClaimsReport) : null }
  })

  When("the analyze summary is forged to count the unconfirmed function as REFUTED", function* () {
    // The rows (the replay records) are left as analyze wrote them; only the per-function count moves.
    const doc = JSON.parse(readFileSync(analyzeOut(), "utf8")) as { summary: Record<string, number> }
    assert.ok(doc.summary.unconfirmed! >= 1, "nothing unconfirmed to forge")
    doc.summary.refuted = doc.summary.refuted! + 1
    doc.summary.unconfirmed = doc.summary.unconfirmed! - 1
    writeFileSync(analyzeOut(), `${JSON.stringify(doc, null, 2)}\n`)
  })

  Then("the analyze exit status is {int}", function* (expected: number) {
    assert.ok(analyzeRun !== undefined, "analyze did not run")
    assert.equal(analyzeRun.status, expected, `stdout: ${analyzeRun.stdout.slice(0, 2000)} stderr: ${analyzeRun.stderr.slice(0, 1000)}`)
  })

  Then("the {string} query of {string} is REFUTED", function* (query: string, fn: string) {
    const row = rowOf(query, fn)
    assert.equal(row.verdict, "REFUTED", JSON.stringify(row))
    // A REFUTED row carries its replay record, and the replay ran (only ok or thrown confirm).
    assert.ok(row.replayStatus === "ok" || row.replayStatus === "thrown", JSON.stringify(row))
    assert.ok(row.input !== undefined && row.result !== undefined, JSON.stringify(row))
  })

  Then("the witness of {string} is the input {string} on which the real TypeScript returned {string}, expected {string}", function* (fn: string, input: string, actual: string, expected: string) {
    const row = rowOf("spec", fn)
    assert.equal(row.replayStatus, "ok", JSON.stringify(row))
    assert.deepEqual(row.result, { actual: JSON.parse(actual), expected: JSON.parse(expected) })
    // What the user reads: the stdout line of the REFUTED row.
    const line = `${MODULE} ${fn}  REFUTED [spec]  input ${input}  returned ${actual}, expected ${expected}`
    assert.ok(analyzeRun!.stdout.includes(line), `expected the line "${line}" in:\n${analyzeRun!.stdout}`)
  })

  Then("the {string} query of {string} is unconfirmed, with a reason starting {string}", function* (query: string, fn: string, reason: string) {
    const row = rowOf(query, fn)
    assert.equal(row.verdict, "unconfirmed", JSON.stringify(row))
    assert.ok(row.reason?.startsWith(reason), `reason: ${row.reason}`)
    // Never REFUTED and never BOUNDED: no row of the function says so.
    for (const r of rowsOf(fn)) assert.ok(r.verdict !== "REFUTED" && r.verdict !== "BOUNDED", JSON.stringify(r))
  })

  Then("the replay of {string} ran on the real TypeScript and returned {string}", function* (fn: string, actual: string) {
    const row = rowOf("spec", fn)
    assert.equal(row.replayStatus, "ok", JSON.stringify(row))
    assert.deepEqual(row.result, { actual: JSON.parse(actual) })
  })

  Then("stdout labels {string} an unconfirmed model, not a confirmed bug", function* (fn: string) {
    const out = analyzeRun!.stdout
    const line = out.split("\n").find((l) => l.includes(`${MODULE} ${fn} `))
    assert.ok(line !== undefined, out)
    assert.ok(line.includes("unconfirmed model — not a confirmed bug"), line)
    assert.ok(!line.includes("REFUTED"), line)
  })

  Then("the analyze summary counts {int} REFUTED, {int} BOUNDED, {int} unconfirmed and {int} unknown {word}", function* (refuted: number, bounded: number, unconfirmed: number, unknown: number, _noun: string) {
    const s = analyzed().summary
    assert.deepEqual([s.refuted, s.bounded, s.unconfirmed, s.unknown], [refuted, bounded, unconfirmed, unknown], JSON.stringify(s))
    const line = `analyze: ${refuted + bounded + unconfirmed + unknown} functions — ${refuted} REFUTED, ${bounded} BOUNDED, ${unconfirmed} unconfirmed, ${unknown} unknown`
    assert.ok(analyzeRun!.stdout.includes(line), `expected "${line}" in:\n${analyzeRun!.stdout}`)
  })

  Then("the TSL-S8 count is {int} unconfirmed counterexample of {int} answered queries", function* (unconfirmed: number, total: number) {
    const q = analyzed().summary.queries
    assert.deepEqual([q.unconfirmed, q.total], [unconfirmed, total], JSON.stringify(q))
    assert.ok(analyzeRun!.stdout.includes(`TSL-S8 unconfirmed counterexamples: ${unconfirmed} of ${total} answered queries`), analyzeRun!.stdout)
  })

  Then("the planned queries of {string} are {string} and {string}", function* (fn: string, a: string, b: string) {
    assert.deepEqual(rowsOf(fn).map((r) => r.query ?? "spec").sort(), [a, b].sort())
  })

  Then("the {string} query of {string} is BOUNDED at depth {int}", function* (query: string, fn: string, depth: number) {
    const row = rowOf(query, fn)
    assert.equal(row.verdict, "BOUNDED", JSON.stringify(row))
    assert.equal(row.depth, depth, JSON.stringify(row))
    // A bound is no counterexample: it carries no replay record.
    assert.ok(row.input === undefined && row.result === undefined && row.replayStatus === undefined, JSON.stringify(row))
  })

  Then("the {string} query of {string} is unknown because the solver timed out after {int} ms", function* (query: string, fn: string, ms: number) {
    const row = rowOf(query, fn)
    assert.equal(row.verdict, "unknown", JSON.stringify(row))
    // Either clock may stop the check first: the driver's wall-clock race, or Z3's own :timeout.
    const reasons = [`timeout after ${ms}ms`, `solver returned unknown (timeout ${ms}ms or undecided)`]
    assert.ok(reasons.includes(row.reason ?? ""), `reason: ${row.reason}`)
    assert.equal(row.depth, undefined, JSON.stringify(row))
  })

  Then("the {string} query of {string} is unknown, with the reason {string}", function* (query: string, fn: string, reason: string) {
    const row = rowOf(query, fn)
    assert.equal(row.verdict, "unknown", JSON.stringify(row))
    assert.equal(row.reason, reason)
    assert.equal(row.depth, undefined, JSON.stringify(row))
  })

  Then("no report failure names the smt input", function* () {
    const doc = combined()
    assert.deepEqual(doc.verdictReasons.filter((r) => r.startsWith("smt input:")), [])
  })

  Then("the report exit status is {int}", function* (expected: number) {
    assert.ok(reportRun !== undefined, "report did not run")
    assert.equal(reportRun.status, expected, `stdout: ${reportRun.stdout.slice(0, 2000)} stderr: ${reportRun.stderr.slice(0, 1000)}`)
  })

  Then("the report fails with {string}", function* (reason: string) {
    const doc = combined()
    assert.equal(doc.verdict, "fail")
    assert.ok(doc.verdictReasons.includes(reason), JSON.stringify(doc.verdictReasons, null, 2))
    assert.ok(reportRun!.stdout.includes(`report: FAIL: ${reason}`), reportRun!.stdout)
  })

  Then("the combined spec level of {string} is {word}", function* (fn: string, level: string) {
    assert.ok(["REFUTED", "unconfirmed", "unknown"].includes(level), `use the BOUNDED-at-depth step for ${level}`)
    assert.equal(specHeadline(fn).level, level, JSON.stringify(specHeadline(fn)))
  })

  Then("the combined spec level of {string} is BOUNDED at depth {int}", function* (fn: string, depth: number) {
    // The judged N of BOUNDED(N) (`judgeSpec` in packages/cli/src/claims.ts): the analyze rows carry only each
    // query's solver depth, so the combined report is where the judged depth is user-visible.
    assert.deepEqual(specHeadline(fn), { level: "BOUNDED", depth })
  })

  Then("the combined report counts {int} REFUTED spec", function* (n: number) {
    const doc = combined()
    const refutedSpecs = doc.declarations.filter((d) => d.spec?.headline.level === "REFUTED").length
    assert.equal(refutedSpecs, n)
    assert.ok(reportRun!.stdout.includes(`report:   REFUTED: ${n}`), reportRun!.stdout)
  })
})
