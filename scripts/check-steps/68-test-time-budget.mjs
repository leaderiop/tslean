// T-P2-104 (D-15 decision 13): the per-test time budget of the in-process suites of @ts-lean/tsir, @ts-lean/front and
// @ts-lean/translate. Mutation cost is paid per covering test, so one slow test multiplies across thousands of mutants;
// this step stops that cost from regrowing silently. It never drops, samples or weakens a test to meet a budget.
//
// What it times: each package's mutation-run suite, i.e. `vitest run --config stryker.config.vitest.mjs` with
// TSL_STRYKER_PACKAGE=<package> (the tests Stryker runs per mutant, in-process, with the Lean probe skipped), uninstrumented,
// 4 workers, through vitest's JSON reporter (per-test `duration`).
//
// What it compares with: scripts/test-time-budgets.json, whose budgets are derived from the T-P2-102 cost profile
// (.reports/tsl/mutation-cost/); this step re-derives each one from the committed figures and fails on a mismatch, so a
// budget cannot be hand-raised. A test has its explicit budget or the file's `default`. It is over budget when its
// duration exceeds budget x margin x max(1, load1 / loadReference): the margin covers the gap between the profile and
// the committed suites, the load factor a machine above the PROTOCOL §14 guard. An excess is re-run alone once
// (PROTOCOL §11.10) and fails only if it is still over budget alone; every excess line carries the 1-minute load.
// An explicit budget whose test did not run fails too (a renamed or deleted test: update the budget file).
//
// TSL_TEST_TIME_REPORTS=<pkg>=<report.json>,… judges saved JSON reports instead of running the suites (re-runs alone
// still run vitest). Test failures are not judged here: the vitest phase of `pnpm check` judges them.

import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { testId } from "../lib/known-failures.mjs"

export const title = "per-test time budgets of the tsir, front and translate mutation-run suites (T-P2-104)"

export const BUDGETS_FILE = "scripts/test-time-budgets.json"
const KNOWN_PACKAGES = ["tsir", "front", "translate"]
const FIGURES = /^\.reports\/tsl\/mutation-cost\/figures-[a-z]+\.json$/
/** At most this many excesses are re-run alone; past it the machine is the likelier cause, and the step fails. */
export const MAX_RERUNS = 20
const WORKERS = "4"

const isPositiveInt = (value) => Number.isInteger(value) && value > 0

/** The allowance of a budget at a 1-minute load: budget x margin, scaled up (never down) above the load reference. */
export function allowedMs(budgetMs, margin, loadReference, load1) {
  return Math.round(budgetMs * margin * Math.max(1, load1 / loadReference))
}

/** Problems with a parsed budget file, each budget re-derived from the figures file it cites under `root`. */
export function budgetProblems(budgets, root) {
  const problems = []
  if (budgets === null || typeof budgets !== "object") return ["the budget file is not a JSON object"]
  if (typeof budgets.margin !== "number" || !(budgets.margin >= 1)) problems.push("margin must be a number >= 1")
  if (typeof budgets.loadReference !== "number" || !(budgets.loadReference > 0)) problems.push("loadReference must be a number > 0")
  const packages = Array.isArray(budgets.packages) ? budgets.packages : []
  if (packages.length === 0) problems.push("packages must be a non-empty list")
  for (const pkg of packages) if (!KNOWN_PACKAGES.includes(pkg)) problems.push(`unknown package ${pkg} (known: ${KNOWN_PACKAGES.join(", ")})`)
  const figures = new Map()
  const derivationProblem = (where, entry) => {
    if (entry === null || typeof entry !== "object") return `${where}: missing`
    if (!isPositiveInt(entry.ms)) return `${where}: ms must be a positive integer`
    const derivation = entry.derivation ?? {}
    if (typeof derivation.figures !== "string" || !FIGURES.test(derivation.figures)) return `${where}: derivation.figures must be a T-P2-102 figures file (.reports/tsl/mutation-cost/figures-<package>.json)`
    if (!isPositiveInt(derivation.runPlans)) return `${where}: derivation.runPlans must be a positive integer`
    if (!figures.has(derivation.figures)) {
      try {
        figures.set(derivation.figures, JSON.parse(readFileSync(path.join(root, derivation.figures), "utf8")))
      } catch (error) {
        return `${where}: cannot read ${derivation.figures} (${error instanceof Error ? error.message : String(error)})`
      }
    }
    const heaviest = figures.get(derivation.figures).heaviestTests ?? []
    const figure = heaviest.find((test) => test.test === derivation.heaviestTest)
    if (figure === undefined) return `${where}: no heaviestTests entry ${JSON.stringify(derivation.heaviestTest)} in ${derivation.figures}`
    const expected = Math.ceil(figure.ms / derivation.runPlans)
    if (expected !== entry.ms) return `${where}: ms ${entry.ms} does not re-derive from ${derivation.figures} (ceil(${figure.ms} / ${derivation.runPlans}) = ${expected})`
    return null
  }
  const defaultProblem = derivationProblem("default", budgets.default)
  if (defaultProblem !== null) problems.push(defaultProblem)
  const seen = new Set()
  for (const [index, entry] of (Array.isArray(budgets.tests) ? budgets.tests : []).entries()) {
    const id = entry?.id
    const where = `tests[${index}] ${JSON.stringify(id)}`
    if (typeof id !== "string") {
      problems.push(`${where}: id must be a string`)
      continue
    }
    if (seen.has(id)) problems.push(`${where}: duplicate id`)
    seen.add(id)
    if (!packages.some((pkg) => id.startsWith(`packages/${pkg}/test/`))) problems.push(`${where}: not a test of a listed package`)
    const problem = derivationProblem(where, entry)
    if (problem !== null) problems.push(problem)
  }
  if (!Array.isArray(budgets.tests)) problems.push("tests must be a list")
  return problems
}

/**
 * The tests of a vitest JSON report, by id (`<repo-relative file> > <describes> > <title>`, as tests/known-failures.json):
 * file, vitest's full test name (`<describes> > <title>`, what `-t` matches) and duration (undefined for a test that did
 * not run). Two tests with one id keep the slowest.
 */
export function durationsOf(report, root) {
  const timed = new Map()
  for (const result of report?.testResults ?? []) {
    const file = path.relative(root, path.resolve(root, result.name)).split(path.sep).join("/")
    for (const assertion of result.assertionResults ?? []) {
      const id = testId(root, file, assertion)
      const ms = typeof assertion.duration === "number" ? assertion.duration : undefined
      const previous = timed.get(id)
      if (previous !== undefined && (ms === undefined || (previous.ms !== undefined && previous.ms >= ms))) continue
      timed.set(id, { file, fullTestName: [...(assertion.ancestorTitles ?? []), assertion.title].join(" > "), ms })
    }
  }
  return timed
}

/** The anchored `-t` pattern that selects exactly the test whose vitest full name is `fullTestName`. */
export function namePattern(fullTestName) {
  return `^${fullTestName.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")}$`
}

/**
 * Judges the timed tests of each package (`timed`: package → durationsOf map) at a 1-minute load. Returns the number
 * judged, the excesses (with each test's budget and allowance) and the explicit budgets whose test did not run.
 */
export function judge(timed, budgets, load1) {
  const explicit = new Map(budgets.tests.map((test) => [test.id, test.ms]))
  const excesses = []
  const ratios = []
  let judged = 0
  for (const [pkg, tests] of timed) {
    for (const [id, test] of tests) {
      if (test.ms === undefined) continue
      judged += 1
      const budget = explicit.get(id) ?? budgets.default.ms
      const allowed = allowedMs(budget, budgets.margin, budgets.loadReference, load1)
      ratios.push({ id, ratio: test.ms / budget })
      if (test.ms > allowed) excesses.push({ pkg, id, ...test, budget, allowed, isDefault: !explicit.has(id) })
    }
  }
  const stale = budgets.tests
    .filter((test) => timed.has(test.id.split("/")[1]) && !timed.get(test.id.split("/")[1]).has(test.id))
    .map((test) => test.id)
  ratios.sort((a, b) => b.ratio - a.ratio)
  return { judged, excesses, stale, tightest: ratios.slice(0, 5) }
}

/** Runs vitest over the mutation-run config of `pkg` with the JSON reporter; returns the parsed report or null. */
function vitestJson(pkg, root, filters) {
  const dir = mkdtempSync(path.join(os.tmpdir(), `tsl-time-budget-${pkg}-`))
  const out = path.join(dir, "report.json")
  try {
    const result = spawnSync(
      "npx",
      ["vitest", "run", "--config", "stryker.config.vitest.mjs", "--maxWorkers", WORKERS, "--reporter=json", `--outputFile=${out}`, ...filters],
      { cwd: root, env: { ...process.env, TSL_STRYKER_PACKAGE: pkg }, stdio: ["ignore", "ignore", "pipe"], maxBuffer: 256 * 2 ** 20 },
    )
    if (result.error !== undefined) throw result.error
    try {
      return JSON.parse(readFileSync(out, "utf8"))
    } catch {
      process.stderr.write(String(result.stderr ?? "").slice(-4000))
      return null
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** The suite of a package: a saved report named by TSL_TEST_TIME_REPORTS, or a vitest run of its mutation-run suite. */
function suiteOf(pkg, root, vitest) {
  const saved = (process.env.TSL_TEST_TIME_REPORTS ?? "")
    .split(",")
    .map((pair) => pair.split("="))
    .find(([name]) => name === pkg)
  if (saved !== undefined) {
    try {
      return JSON.parse(readFileSync(path.resolve(root, saved[1]), "utf8"))
    } catch {
      return null
    }
  }
  return vitest(pkg, root, [])
}

const fmtLoad = (load) => (Math.round(load * 100) / 100).toString()

/**
 * The step. Every option is for tests/test-time-budget.test.ts; the check-step runner passes none.
 *   budgets   the parsed budget file (default: read BUDGETS_FILE under `root`)
 *   vitest    (pkg, root, filters) => vitest JSON report | null: one run of the mutation-run config of `pkg`
 *   runSuite  (pkg, root) => report | null                    runAlone (pkg, file, pattern, root) => report | null
 *   loadavg   () => the 1-minute load                         log      (line) => void
 * @param {{
 *   root?: string, budgets?: unknown, loadavg?: () => number, log?: (line: string) => unknown,
 *   vitest?: (pkg: string, root: string, filters: string[]) => unknown,
 *   runSuite?: (pkg: string, root: string) => unknown, runAlone?: (pkg: string, file: string, pattern: string, root: string) => unknown,
 * }} [options]
 */
export async function run({
  root = process.cwd(),
  budgets = undefined,
  vitest = vitestJson,
  runSuite = (pkg, at) => suiteOf(pkg, at, vitest),
  runAlone = (pkg, file, pattern, at) => vitest(pkg, at, [file, "-t", pattern]),
  loadavg = () => os.loadavg()[0],
  log = (line) => console.log(line),
} = {}) {
  let file = budgets
  if (file === undefined) {
    try {
      file = JSON.parse(readFileSync(path.join(root, BUDGETS_FILE), "utf8"))
    } catch (error) {
      log(`test-time-budget: cannot read ${BUDGETS_FILE}: ${error instanceof Error ? error.message : String(error)}`)
      return 1
    }
  }
  const problems = budgetProblems(file, root)
  if (problems.length > 0) {
    for (const problem of problems) log(`test-time-budget: ${BUDGETS_FILE}: ${problem}`)
    return 1
  }
  let failed = false
  const timed = new Map()
  for (const pkg of file.packages) {
    const started = Date.now()
    const report = await runSuite(pkg, root)
    if (report === null || typeof report !== "object") {
      log(`test-time-budget: ${pkg}: no readable vitest JSON report`)
      failed = true
      continue
    }
    const tests = durationsOf(report, root)
    timed.set(pkg, tests)
    log(`test-time-budget: ${pkg}: ${tests.size} tests in ${((Date.now() - started) / 1000).toFixed(1)} s (load1 ${fmtLoad(loadavg())})`)
  }
  const load1 = loadavg()
  const verdict = judge(timed, file, load1)
  for (const id of verdict.stale) {
    log(`test-time-budget: budget for a test that did not run: ${id} (renamed or deleted? update ${BUDGETS_FILE})`)
    failed = true
  }
  let over = 0
  for (const [index, excess] of verdict.excesses.entries()) {
    const kind = excess.isDefault ? "default budget" : "budget"
    const factor = Math.max(1, load1 / file.loadReference)
    log(
      `test-time-budget: over budget: ${excess.id}: ${Math.round(excess.ms)} ms > allowed ${excess.allowed} ms ` +
        `(${kind} ${excess.budget} ms x margin ${file.margin} x load factor ${factor.toFixed(2)}, load1 ${fmtLoad(load1)})`,
    )
    if (index >= MAX_RERUNS) {
      log(`test-time-budget:   not re-run: more than ${MAX_RERUNS} excesses (re-run the step on a quieter machine, PROTOCOL §14)`)
      over += 1
      continue
    }
    const alone = await runAlone(excess.pkg, excess.file, namePattern(excess.fullTestName), root)
    const aloneLoad = loadavg()
    const aloneMs = alone === null ? undefined : durationsOf(alone, root).get(excess.id)?.ms
    if (aloneMs === undefined) {
      log(`test-time-budget:   the re-run alone did not time it (load1 ${fmtLoad(aloneLoad)}): counted as over budget`)
      over += 1
      continue
    }
    const aloneAllowed = allowedMs(excess.budget, file.margin, file.loadReference, aloneLoad)
    if (aloneMs > aloneAllowed) {
      log(`test-time-budget:   still over budget when run alone: ${Math.round(aloneMs)} ms > allowed ${aloneAllowed} ms (load1 ${fmtLoad(aloneLoad)})`)
      over += 1
    } else {
      log(`test-time-budget:   within budget when run alone: ${Math.round(aloneMs)} ms <= allowed ${aloneAllowed} ms (load1 ${fmtLoad(aloneLoad)}): the excess was load (PROTOCOL §11.10)`)
    }
  }
  for (const { id, ratio } of verdict.tightest) log(`test-time-budget:   tightest: ${ratio.toFixed(2)} of budget: ${id}`)
  failed ||= over > 0
  log(`test-time-budget: ${verdict.judged} tests judged, ${over} over budget: ${failed ? "FAILED" : "OK"}`)
  return failed ? 1 : 0
}
