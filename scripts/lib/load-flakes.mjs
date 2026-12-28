/**
 * The load flakes of a check (T-P6-124, PROTOCOL §7 "Load flakes"): test files that failed only because the machine was
 * overloaded. After the vitest phase scripts/run-check.mjs re-runs each failing file alone, whole, once. A file is a load
 * flake only when all of this holds; in any other case, and in any doubt, the check stays red:
 *
 * - the 1-minute load was above the start guard of the heavy-run queue while each of its failures happened;
 * - alone, nothing in it fails (the entries of tests/known-failures.json apart), and vitest ends normally;
 * - alone, at least the same tests are collected and run;
 * - no file of the worktree changed since the vitest phase began, so the re-run judged the code that had failed.
 *
 * Nothing is re-run on GitHub CI, when vitest itself crashed, when an error belongs to no file, when the known-failures
 * list is wrong, or when more than MAX_RERUN_FILES files failed.
 *
 * The default export is a vitest reporter: the JSON report has no time of a single test or hook. It writes to
 * TSL_VITEST_TIMES_FILE when each failed test ran, and when each file did. A failure without a time stays red.
 *
 * A real, rare bug can look like a load flake. `recordLoadFlakes` therefore keeps the flakes of every check of this
 * machine, and the printed block says when a file flakes often.
 */
import { spawnSync } from "node:child_process"
import { appendFileSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { MAX_START_LOAD } from "./check-slots.mjs"
import { testId } from "./known-failures.mjs"

/** One more than the most files that failed under load in one check of wave wf138 (5, at a load up to 127). */
export const MAX_RERUN_FILES = 6
/** The kernel updates its load average every 5 s. */
const SAMPLE_MS = 5_000
/** A load read longer ago than this says nothing about now: the machine was too busy to sample, or asleep. */
const STALE_MS = 60_000
/** A file that flaked this often within the window gets a task of its own. */
const OFTEN = 3
const OFTEN_WINDOW_MS = 14 * 24 * 60 * 60 * 1000
const HISTORY = "load-flakes.jsonl"

const fileOf = (id) => id.split(" > ")[0]
const show = (load) => (load === null ? "unknown" : load.toFixed(1))

export default class FailureTimesReporter {
  files = {}
  tests = {}

  onTestModuleStart(module) {
    this.files[this.name(module)] = [Date.now(), null]
  }

  onTestModuleEnd(module) {
    const times = this.files[this.name(module)]
    if (times !== undefined) times[1] = Date.now()
  }

  onTestCaseResult(test) {
    if (test.result().state !== "failed") return
    const { startTime, duration } = test.diagnostic() ?? {}
    if (startTime === undefined || duration === undefined) return
    const id = `${this.name(test.module)} > ${test.fullName}`
    this.tests[id] = [...(this.tests[id] ?? []), [startTime, startTime + duration]]
  }

  onTestRunEnd() {
    const target = process.env.TSL_VITEST_TIMES_FILE
    if (target) writeFileSync(target, JSON.stringify({ files: this.files, tests: this.tests }))
  }

  name(module) {
    return path.relative(process.cwd(), module.moduleId).split(path.sep).join("/")
  }
}

/** What the reporter wrote. Nothing readable means no times, so every load is unknown. */
export function readTimes(file) {
  try {
    const { files, tests } = JSON.parse(readFileSync(file, "utf8"))
    return { files: files ?? {}, tests: tests ?? {} }
  } catch {
    return { files: {}, tests: {} }
  }
}

/** Samples the 1-minute load, with times, until `stop`. */
export function sampleLoad(read = () => os.loadavg()[0], everyMs = SAMPLE_MS) {
  const samples = []
  const take = () => samples.push({ at: Date.now(), load: read() })
  take()
  const timer = setInterval(take, everyMs)
  timer.unref() // a caller that fails before `stop` can end
  return { samples, stop: () => clearInterval(timer) }
}

/** The loads in force from `start` to `end`: the last sample before it, unless stale, and those within. */
export function loadsDuring(samples, [start, end] = []) {
  if (!Number.isFinite(start) || !Number.isFinite(end)) return []
  const before = samples.filter(({ at }) => at <= start && at >= start - STALE_MS).slice(-1)
  return [...before, ...samples.filter(({ at }) => at > start && at <= end)].map(({ load }) => load)
}

/** The highest load while the test failed. Of several failures under one id, the one at the lowest load counts. */
function loadOfTest(samples, windows = []) {
  const highest = windows.map((window) => Math.max(...loadsDuring(samples, window)))
  return highest.length > 0 && highest.every(Number.isFinite) ? Math.min(...highest) : null
}

/** The lowest load of `window`, or null when it is unknown: when in the file a hook failed is not known, so that load counts. */
export function loadOfFile(samples, window) {
  const loads = loadsDuring(samples, window)
  return loads.length > 0 ? Math.min(...loads) : null
}

/** The failures outside the baseline, by file: `[{ what, load }]`. */
function failuresByFile({ verdict, times }, samples) {
  const byFile = new Map()
  const add = (file, what, load) => byFile.set(file, [...(byFile.get(file) ?? []), { what, load }])
  for (const { id } of verdict.unexpected) add(fileOf(id), id, loadOfTest(samples, times.tests[id]))
  for (const { where } of verdict.hookErrors) add(fileOf(where), `hook or module error in ${where}`, loadOfFile(samples, times.files[fileOf(where)]))
  for (const { file } of verdict.fileFailures) {
    if (!byFile.has(file)) add(file, `file-level failure of ${file}`, loadOfFile(samples, times.files[file]))
  }
  return byFile
}

const resultsOf = (report, root, file) => report.testResults.filter((result) => path.relative(root, result.name).split(path.sep).join("/") === file)

/** How often each test id of `result` was collected, and how often it ran. */
function countTests(result, root) {
  const counts = new Map()
  for (const assertion of result.assertionResults) {
    const id = testId(root, result.name, assertion)
    const { collected, ran } = counts.get(id) ?? { collected: 0, ran: 0 }
    counts.set(id, { collected: collected + 1, ran: ran + (["passed", "failed"].includes(assertion.status) ? 1 : 0) })
  }
  return counts
}

/** Vitest did not end as a run whose tests passed or failed. */
const crashed = ({ report, sound, status }) => report === null || !sound || (status !== 0 && status !== 1)

/** Why nothing is re-run, or null. */
function refusal(first, files, github) {
  if (github) return "never on GitHub CI"
  if (crashed(first)) return "vitest itself failed (crash, unhandled error or no usable record), which no re-run explains"
  const { malformed, passing, missing } = first.verdict
  if (malformed.length + passing.length + missing.length > 0) return "the known-failures list does not match the run"
  const homeless = files.find((file) => resultsOf(first.report, first.root, file).length !== 1)
  if (homeless !== undefined) return `an error belongs to no test file of the run ("${homeless}")`
  if (files.length > MAX_RERUN_FILES) return `${files.length} files failed, more than ${MAX_RERUN_FILES}: too many for load alone`
  return null
}

/** Why the failures of `file` are not a load flake, or null. */
function judgeFile(file, failures, first, again) {
  if (crashed(again)) return "vitest itself failed in the re-run"
  if (!again.verdict.ok) return "it fails alone too"
  const alone = again.report.testResults
  if (alone.length !== 1 || resultsOf(again.report, first.root, file).length !== 1) return "the re-run did not run this file alone"
  const before = countTests(resultsOf(first.report, first.root, file)[0], first.root)
  if (before.size === 0) return "no test was collected when it failed, so the re-run compares with nothing"
  const after = countTests(alone[0], first.root)
  for (const [id, { collected, ran }] of before) {
    const now = after.get(id)
    if (now === undefined || now.collected < collected || now.ran < ran) return `the re-run ran fewer tests: ${id}`
  }
  const calm = failures.find(({ load }) => !(load > MAX_START_LOAD)) // null, an unknown load, is not above it
  if (calm !== undefined) return `the load was not above ${MAX_START_LOAD} when it failed (${show(calm.load)}): this is a finding, not a load flake`
  return null
}

/** The plan's documents: an agent writes its handoff while the check runs. */
const NOT_CODE = /^\.(?:plan|tasks)\/.*\.md$/

/** A file of the worktree `root` that was edited, added or deleted since `startedAt`, or null; what `apart` matches does not count. */
export function editedSince(startedAt, root, apart = NOT_CODE) {
  const { status, stdout } = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 })
  if (status !== 0) return "a file git cannot name"
  const edited = (file) => {
    const stat = lstatSync(path.join(root, file), { throwIfNoEntry: false })
    return stat === undefined || stat.ctimeMs >= startedAt
  }
  return stdout.split("\0").find((file) => file !== "" && !apart.test(file) && edited(file)) ?? null
}

/**
 * Re-runs the failing files of `first` alone and prints one block a handoff can quote. `first` and what `runAlone(file)`
 * resolves to are runs: `{ root, status, sound, report, verdict, times }`, `verdict` being that of `evaluateRatchet` and `sound` false
 * when vitest crashed or left no usable record. `edited()` names a file that changed since `first` began. `record(flakes)` keeps the flakes and returns how often each has flaked.
 * Resolves to the number of load flakes when they explain every failure, else to 0.
 */
export async function rerunLoadFlakes({ first, samples, runAlone, edited, github = false, record = () => new Map(), log = console.log }) {
  const failing = first.report === null ? new Map() : failuresByFile(first, samples)
  const refused = refusal(first, [...failing.keys()], github)
  if (refused !== null) {
    log(`LOAD-FLAKES: nothing was re-run: ${refused}`)
    return 0
  }
  const results = []
  for (const [file, failures] of failing) {
    log(`\nLOAD-FLAKES: re-running ${file} alone`)
    const startedAt = Date.now()
    const again = await runAlone(file)
    const load = Math.max(...loadsDuring(samples, [startedAt, Date.now()]))
    results.push({ file, failures, load: Number.isFinite(load) ? load : null, passed: !crashed(again) && again.verdict.ok, tests: again.report?.numTotalTests ?? 0, problem: judgeFile(file, failures, first, again) })
  }
  const edit = edited()
  if (edit !== null) for (const result of results) result.problem ??= `${edit} changed during the check, so the re-run may have judged other code`
  const flakes = results.filter(({ problem }) => problem === null)
  const often = flakes.length > 0 ? record(flakes) : new Map()
  log(`\nLOAD-FLAKES: ${results.length} file(s) failed and were re-run alone, once; ${flakes.length} load flake(s) (1-minute loads, guard ${MAX_START_LOAD})`)
  for (const { file, failures, load, passed, tests, problem } of results) {
    log(`  ${file}: ${problem === null ? "LOAD FLAKE" : `STAYS RED: ${problem}`}`)
    for (const failure of failures) log(`    failed at load ${show(failure.load)}: ${failure.what}`)
    log(`    alone at load ${show(load)}: ${passed ? "passed" : "failed"}, ${tests} test(s)`)
    const times = often.get(file) ?? 0
    if (times >= OFTEN) log(`    flaked ${times} times in 14 days on this machine: file a task for it`)
  }
  return flakes.length === results.length ? flakes.length : 0
}

/** Appends `flakes` to the history in `dir`. Returns, for each file, how often it has flaked in the last 14 days. */
export function recordLoadFlakes(dir, flakes, now = Date.now()) {
  const counts = new Map()
  try {
    mkdirSync(dir, { recursive: true })
    const target = path.join(dir, HISTORY)
    appendFileSync(target, flakes.map(({ file, failures, load }) => `${JSON.stringify({ at: now, file, failures, aloneAtLoad: load, worktree: process.cwd() })}\n`).join(""))
    for (const line of readFileSync(target, "utf8").split("\n")) {
      let entry
      try {
        entry = JSON.parse(line)
      } catch {
        continue // the last line is empty, and a killed check may leave half a line
      }
      if (entry?.at > now - OFTEN_WINDOW_MS) counts.set(entry.file, (counts.get(entry.file) ?? 0) + 1)
    }
  } catch (error) {
    console.error(`run-check: the history of load flakes in ${dir} is not usable: ${error.message}`)
  }
  return counts
}
