// T-P2-102 measurement method (not a gate): turns the raw profile data of one package into the cost figures of
// README.md, as canonical JSON (keys sorted, milliseconds as integers, ratios to 4 decimals).
//
//   node .reports/tsl/mutation-cost/method/analyse.mjs <package> <raw dir> [isolate|shared] > <figures-<package>.json>
//
// The third argument is how the measured mutation run isolated test files (default: translate isolate, others shared);
// front's measured run is `isolate` (stryker-profile.vitest.mjs says why).
//
// <raw dir> holds, from the commands in README.md "Method":
//   time/vitest-timing.json   vitest-profile.config.mjs, no CPU profiling: per file, vitest's phases; per test, its duration
//   cpu/summary.json          cpuprofile-summary.mjs over the CPU-profiled run of the same suite
//   plan/{dry-run,plan}.json  stryker-profile.config.mjs with TSL_PROFILE_PLAN_ONLY=1, full-package mutate scope
//   slice/{dry-run,plan}.json, slice/mutants.jsonl   the same config, a narrowed mutate scope, concurrency 1, run to the
//                             end (optional)
//   complete/…                the same with TSL_PROFILE_DISABLE_BAIL=1: every covering test runs (optional)
//
// The model (README.md says where it is an upper bound). A mutant with a Run plan costs, in one test-runner worker:
//   tests     the net time of its covering tests (Stryker's own `netTime`, from the instrumented dry run);
//   files     for each test file holding a covering test, the file's fixed cost, which a mutant run pays again: its
//             hooks (vitest's module duration minus its tests) and, when the package's run isolates files
//             (translate), its collect time (importing the file's module graph); without isolation (front, tsir) only the
//             test-file code's own import time (the workspace modules stay cached in the worker);
//   fixed     a per-run constant (vitest start, Stryker's IPC and hit counting): the median, over the complete runs
//             (the disableBail slice) of one covering file, of the measured wall time minus the two terms above.
// Summed over every Run plan this is the cost if every mutant survived (a survivor runs all its covering tests); a killed
// mutant stops at its first failing test (bail), which the bail-on slice measures (measuredOverModel).
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

const [pkg, raw] = process.argv.slice(2)
if (pkg === undefined || raw === undefined) throw new Error("usage: analyse.mjs <package> <raw dir>")
const read = (file) => JSON.parse(readFileSync(path.join(raw, file), "utf8"))
const lines = (file) => readFileSync(path.join(raw, file), "utf8").split("\n").filter((line) => line !== "").map((line) => JSON.parse(line))

const isolated = (process.argv[4] ?? (pkg === "translate" ? "isolate" : "shared")) === "isolate"
const ms = (value) => Math.round(value)
const ratio = (value) => Math.round(value * 10_000) / 10_000
const sum = (values) => values.reduce((total, value) => total + value, 0)
const quantile = (values, q) => {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
}

// ---- vitest timing (uninstrumented): fixed cost per test file ----
const timing = read("time/vitest-timing.json")
const fileFixed = new Map()
const timingTotals = { files: 0, tests: 0, testMs: 0, hookMs: 0, collectMs: 0, setupMs: 0 }
for (const module of timing.modules) {
  const testMs = sum(module.tests.map((test) => test.ms))
  const hookMs = Math.max(0, module.durationMs - testMs)
  const testImportMs = sum(Object.entries(module.importSelfMs).filter(([bucket]) => bucket.endsWith("/test")).map(([, ms]) => ms))
  const importMs = module.setupMs + (isolated ? module.collectMs : testImportMs)
  fileFixed.set(module.file, { hookMs, importMs, fixedMs: hookMs + importMs })
  timingTotals.files++
  timingTotals.tests += module.tests.length
  timingTotals.testMs += testMs
  timingTotals.hookMs += hookMs
  timingTotals.collectMs += module.collectMs
  timingTotals.setupMs += module.setupMs
}
const fixedOf = (file) => fileFixed.get(file)?.fixedMs ?? 0

// ---- CPU profile: where test time goes ----
const cpu = read("cpu/summary.json")
const cpuShare = (ms) => ms / cpu.totalMs
const extractionShareOf = (file) => {
  const own = cpu.perFile?.[file]
  if (own !== undefined && own.totalMs > 0) return own.frontSrcInclusiveMs / own.totalMs
  return cpu.inclusiveMs["front/src"] / cpu.totalMs
}
const tsgoShareOf = (file) => {
  const own = cpu.perFile?.[file]
  if (own !== undefined && own.totalMs > 0) return own.tsgoApiMs / own.totalMs
  return (cpu.exclusiveMs["tsgo-api"] ?? 0) / cpu.totalMs
}

// ---- the full-package plan ----
const dry = read("plan/dry-run.json")
const plan = read("plan/plan.json").plans
const tests = dry.tests
const kinds = {}
for (const entry of plan) {
  const key = entry.plan === "Run" ? (entry.static ? "run-static" : "run") : `early-${entry.status}`
  kinds[key] = (kinds[key] ?? 0) + 1
}
const runs = plan.filter((entry) => entry.plan === "Run")
const allTests = tests.map((_, index) => index)
const filterOf = (entry) => entry.tests ?? allTests
const filesOf = (entry) => [...new Set(filterOf(entry).map((index) => tests[index]?.file))]

let testsMs = 0
let extractionMs = 0
let tsgoMs = 0
let filesMs = 0
let filesHookMs = 0
let filesHookExtractionMs = 0
let staticRunMs = 0
const perTestWeighted = new Map()
const perFileMutants = new Map()
const coveringTests = []
const coveringFiles = []
for (const entry of runs) {
  const filter = filterOf(entry)
  coveringTests.push(filter.length)
  let net = 0
  for (const index of filter) {
    const test = tests[index]
    if (test === undefined) continue
    net += test.ms
    extractionMs += test.ms * extractionShareOf(test.file)
    tsgoMs += test.ms * tsgoShareOf(test.file)
    perTestWeighted.set(index, (perTestWeighted.get(index) ?? 0) + test.ms)
  }
  testsMs += net
  if (entry.tests === null) staticRunMs += net
  const files = filesOf(entry)
  coveringFiles.push(files.length)
  filesMs += sum(files.map(fixedOf))
  filesHookMs += sum(files.map((file) => fileFixed.get(file)?.hookMs ?? 0))
  filesHookExtractionMs += sum(files.map((file) => (fileFixed.get(file)?.hookMs ?? 0) * extractionShareOf(file)))
  perFileMutants.set(entry.file, (perFileMutants.get(entry.file) ?? 0) + net + sum(files.map(fixedOf)))
}

// ---- the slices: measured wall per mutant (concurrency 1: the time between two onMutantTested events) ----
function sliceOf(dir) {
  if (!existsSync(path.join(raw, dir, "mutants.jsonl"))) return undefined
  const slicePlan = read(`${dir}/plan.json`)
  const sliceDry = read(`${dir}/dry-run.json`)
  const byId = new Map(slicePlan.plans.map((entry) => [entry.id, entry]))
  const rows = []
  let previous = slicePlan.atMs
  for (const result of lines(`${dir}/mutants.jsonl`)) {
    const entry = byId.get(result.id)
    const wall = result.atMs - previous
    previous = result.atMs
    if (entry === undefined || entry.plan !== "Run") continue
    const filter = entry.tests ?? sliceDry.tests.map((_, index) => index)
    const net = sum(filter.map((index) => sliceDry.tests[index]?.ms ?? 0))
    const files = [...new Set(filter.map((index) => sliceDry.tests[index]?.file))]
    const fixed = sum(files.map(fixedOf))
    rows.push({ id: result.id, line: entry.line, status: result.status, coveringTests: filter.length, coveringFiles: files.length, testsCompleted: result.testsCompleted, wallMs: wall, netMs: net, filesMs: fixed, residualMs: wall - net - fixed })
  }
  return rows
}
// bail on (the committed config): what killed mutants really cost
const slice = sliceOf("slice")
// disableBail: every covering test runs, as for a survivor; validates the model and gives the per-run constant
const complete = sliceOf("complete")
const completeRows = complete ?? (slice ?? []).filter((row) => row.testsCompleted !== null && row.testsCompleted >= row.coveringTests)
// The constant is what remains of a complete run of one test in one file; over many files the per-file term's upper
// bound (hooks of describes no covering test is in) swamps it.
const single = completeRows.filter((row) => row.coveringFiles === 1)
const residual = quantile((single.length > 0 ? single : completeRows).map((row) => row.residualMs), 0.5)
const fixedRunMs = Math.max(0, residual) * runs.length
const sliceSummary = (rows) =>
  rows === undefined
    ? null
    : {
        mutants: rows.length,
        measuredWallMs: ms(sum(rows.map((row) => row.wallMs))),
        modelNetMs: ms(sum(rows.map((row) => row.netMs))),
        modelFilesMs: ms(sum(rows.map((row) => row.filesMs))),
        measuredOverModel: ratio(sum(rows.map((row) => row.wallMs)) / Math.max(1, sum(rows.map((row) => row.netMs + row.filesMs)))),
        rows: rows.map((row) => ({ ...row, wallMs: ms(row.wallMs), netMs: ms(row.netMs), filesMs: ms(row.filesMs), residualMs: ms(row.residualMs) })),
      }

// ---- output ----
const modelled = testsMs + filesMs + fixedRunMs
const top = (map, n, label) =>
  [...map.entries()]
    .sort(([a, x], [b, y]) => y - x || String(a).localeCompare(String(b)))
    .slice(0, n)
    .map(([key, value]) => ({ [label]: typeof key === "number" ? `${tests[key].file} > ${tests[key].id.split(/\s>\s|#/).slice(-1)[0]}` : key, ms: ms(value), share: ratio(value / modelled) }))

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical)
  if (value !== null && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]))
  return value
}

const figures = {
  package: pkg,
  isolate: isolated,
  vitestUninstrumented: { files: timingTotals.files, tests: timingTotals.tests, testMs: ms(timingTotals.testMs), hookMs: ms(timingTotals.hookMs), collectMs: ms(timingTotals.collectMs), setupMs: ms(timingTotals.setupMs) },
  cpuProfile: {
    totalMs: cpu.totalMs,
    tsgoApiShare: ratio(cpuShare(cpu.exclusiveMs["tsgo-api"] ?? 0)),
    frontSrcInclusiveShare: ratio(cpuShare(cpu.inclusiveMs["front/src"])),
    translateSrcInclusiveShare: ratio(cpuShare(cpu.inclusiveMs["translate/src"])),
    tsirSrcInclusiveShare: ratio(cpuShare(cpu.inclusiveMs["tsir/src"])),
    vitestShare: ratio(cpuShare(cpu.exclusiveMs.vitest ?? 0)),
    gcShare: ratio(cpuShare(cpu.exclusiveMs.gc ?? 0)),
    tsgoApiByEntryMs: cpu.tsgoApiByEntry,
  },
  dryRun: { tests: tests.length, netMs: ms(dry.timing.net), overheadMs: ms(dry.timing.overhead), wallMs: ms(dry.atMs), staticCoveredMutants: dry.staticCoveredMutants },
  plan: {
    mutants: plan.length,
    kinds,
    coveringTestsPerRun: { p50: quantile(coveringTests, 0.5), p90: quantile(coveringTests, 0.9), max: quantile(coveringTests, 1) },
    coveringFilesPerRun: { p50: quantile(coveringFiles, 0.5), p90: quantile(coveringFiles, 0.9), max: quantile(coveringFiles, 1) },
  },
  model: {
    runPlans: runs.length,
    coveringTestsMs: ms(testsMs),
    ofWhichFrontExtractionMs: ms(extractionMs),
    ofWhichTsgoApiMs: ms(tsgoMs),
    ofWhichStaticAllTestsMs: ms(staticRunMs),
    perFileFixedMs: ms(filesMs),
    ofWhichHooksMs: ms(filesHookMs),
    ofWhichHooksFrontExtractionMs: ms(filesHookExtractionMs),
    ofWhichImportMs: ms(filesMs - filesHookMs),
    perRunFixedMs: ms(fixedRunMs),
    perRunFixedMedianMs: ms(residual),
    totalMs: ms(modelled),
    totalMachineHours: Math.round((modelled / 3_600_000) * 10) / 10,
    wallHoursAtConcurrency4: Math.round((modelled / 3_600_000 / 4) * 10) / 10,
  },
  heaviestTests: top(perTestWeighted, 15, "test"),
  heaviestSourceFiles: top(perFileMutants, 15, "file"),
  slice: sliceSummary(slice),
  complete: sliceSummary(complete),
  perRunFixedFrom: complete === undefined ? "slice rows whose run completed every covering test" : "the complete (disableBail) slice",
}
process.stdout.write(`${JSON.stringify(canonical(figures), null, 2)}\n`)
