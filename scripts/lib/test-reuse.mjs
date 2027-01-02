/**
 * What a check runs of its test files, and what it takes from a record (T-P6-375, D-33). Used by the full check
 * (`scripts/run-check.mjs`) and by the package suites of the pre-merge gate (`scripts/test-record.mjs run`, which
 * `scripts/heavy.mjs --kind suite` starts). Each test file goes one of three ways, and the output says which:
 *
 * - **reused**: it was green, here or in another worktree, with exactly the inputs it has now (`test-record.mjs`). It does not run.
 * - **alone**: it runs in a process of its own under the tracer. That one run is the test, and the measurement that lets the
 *   next check reuse it. The modules that several of these files import are translated once for all of them (`shared-modules.mjs`); when those are not
 *   as they were made at the end, the check is red and nothing is recorded.
 *   One that was green alone with the inputs it has now and can have no key (it asks git, the load, a network) runs here too, without the tracer
 *   (T-P6-747): vitest begins last, so 21 such files were a second half of the check. A reason that can be chance (no-key.mjs) is measured again.
 *   Such a reason counts for the inputs it was found with; after a change of one of them the file is measured again.
 * - **vitest**: it runs in the ordinary vitest run, after the others: those `tests/known-failures.json` names, and a file that was red alone, when the way it ran
 *   alone can be the reason: another date, the tracer, or a load above the guard of the load flakes (load-flakes.mjs). Vitest and the rules of the caller judge it.
 *
 * Of the files that run alone, the next one starts only when the memory it took the last time fits beside that of those that run (`file-memory.mjs`, T-P6-587).
 *
 * The test files of the tools have a key by a declaration (`declared-inputs.mjs`). It is proved when somebody wants to reuse their green result, or when the full check of main runs the file (`unproved.mjs`).
 *
 * A file that was red alone is RED, and does not run a second time, when none of these can be the reason: with the same text it was green
 * alone before, with a key, and the load stayed below the guard. The next check asks vitest about it all the same: the code it tests may
 * depend on the date since.
 *
 * NOTHING IS REUSED on GitHub Actions, under `TSL_CHECK_PROFILE=local`, with `TSL_CHECK_FRESH=1` or `--fresh`, and in the first full
 * check of a commit of main after the daily net has not been full for `LATE_MS` (./net.mjs, T-P6-749). `scripts/net.mjs` runs that net in parts. Then `FRESH_TESTS` is set too, so that no test takes an answer that was made before. That run is the test of the reuse itself: it finds what no list holds, as what one test
 * file leaves for another in the memory of a shared worker (`isolate: false`; T-P6-379 removed the cases that were known). Every
 * file whose record would have been used must be green with the same number of tests. When one is not, the reuse is
 * turned off for the machine (`<records>/OFF`) and the check is red, until somebody has looked. Each file is judged by itself (T-P6-524): one that
 * is red only with `TSL_TEST_FRESH=1`, and green alone without it with the counts of its record, is no wrong record either (T-P6-583): the check is red for it, and the reuse stays on, but its mark too, so no suite is green from that record. One that
 * had a red test while the load was above the guard of the queue, and is green alone on the same tree with the counts of its record, is no wrong record,
 * whatever else was red in that check. The check stays red for it all the same, unless scripts/lib/load-flakes.mjs explains every failure.
 *
 * WHATEVER ENDS THAT RUN, no record of a file it was working on counts afterwards (T-P6-589, `marks.mjs`): each file gets its marks before
 * its first line runs, from the reporter in the process of vitest (`live-reporter.mjs`), and loses them when it was green with the counts of
 * its record. So a run that is killed ends the records of the files that were running, and of no other. The green records of whole suites on
 * the same commit have a mark as long as one of their files was not seen green. An error that belongs to no file marks every file of the run.
 *
 * A kept answer of Lean that Lean does not give again turns the reuse off too, that of the answers with it (`lean-probe-cache.ts`).
 *
 * `node scripts/test-record.mjs on` turns it on again and drops the records.
 */
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { MAX_START_LOAD } from "./check-slots.mjs"
import { canSpoil, DECLARED, declaredMark, keysOf, measureFile, startViews } from "./declared-inputs.mjs"
import { fitsBeside, limitHere, nextOf, roomOf, sizes, workersFor } from "./file-memory.mjs"
import { editedSince, loadOfFile, loadsDuring, sampleLoad } from "./load-flakes.mjs"
import { noteTaken } from "./marks.mjs"
import { harmSince } from "./memory-scope.mjs"
import { isChance } from "./no-key.mjs"
import { prepareModules, sharedBy } from "./shared-modules.mjs"
import { isOverdue, keepMix, LATE_MS, listOf, LONG_ON_THE_LIST_MS, mayBeListed, noteCompared, noteFull, noteWrong, readNet, stateOf, writeNet } from "./net.mjs"
import { DAYS, EXTRA_MS, fitting, likeliest } from "./red-before.mjs"
import { MARKS, marksFor, sameCounts } from "./run-marks.mjs"
import { greenSuites, marksOf as marksOfSuites, recordDirectory as suiteDirectory } from "./suite-record.mjs"
import { buildTracer, changedParts, commitOf, dropRecord, endingOf, FIRST_RED, keepRedOutput, limitOf, lookUp, markable, marksOf, onlyShared, pruneRecords, readRecords, runAlone, settingsOf, sharedPart, staticImports, testFiles, whyNoRecord, withScratch, worktree, writeRecord, writtenAt } from "./test-record.mjs"
import { clearRuns } from "./temporary-room.mjs"
import { findUnproved, removeUnproved, UNPROVED, writeUnproved } from "./unproved.mjs"

/** Not of a run alone as it is made here: it was green only with another date, or at a later try. Older records say the first in other words. */
const NOT_ALONE = [FIRST_RED, "depends on the date", "a test was green only at a later try"]

/** The state of the list of recordings that the test `file` asks for (`requestsFile` of `packages/translate/test/support/recorded-program.ts`). */
const asksOf = (tree, file) => tree.state(file.replace(/^packages\/([^/]+)\/test\/(.+)\.test\.ts$/, "packages/translate/test/recorded/requests/$1/$2.json"))

const SHARED_LEAN = "tests/support/shared-lean.mjs"
/** Did a measured file take the lock of a build and look into the build folder of the worktree, and never load the helper for that (T-P6-760)? A repository without the helper has no such rule.
 * Not seen: a file that has the helper from `lean-probe.ts`, which asks for `TsLean`, and builds another target. */
const buildsUnshared = (root, { looks = [] }) =>
  looks.some((name) => name.endsWith("/flock")) && looks.some((name) => name.startsWith(".lake/build/")) && !looks.includes(SHARED_LEAN) && existsSync(path.join(root, SHARED_LEAN))

/**
 * The looks of the run that translates the shared modules, without the helpers in JavaScript that one of `files` can reach by imports. `prepareModules` leaves out the
 * shared modules themselves for the same reason: the list of each test file has those it can reach (`completeList`), so here they would only go on the lists of the others. With
 * them a helper of two packages was read by every scenario of `features/`, by these lists (T-P6-885). Only code: a package.json that one file imports still says for each run what a name leads to.
 * One that a file can reach only by an `import("x")` stays for all: whether that file has it on its list is known when it has run.
 * It is here and not in shared-modules.mjs, whose text is in every key: a list that has them is longer than it must be, so the records that are there stay right.
 */
export function withoutHelpers(tree, files, looks) {
  const known = new Map()
  const given = new Set()
  const late = new Set()
  for (const file of files) {
    const sure = staticImports(tree, file, known, new Set())
    for (const name of staticImports(tree, file, known)) (sure.has(name) ? given : late).add(name)
  }
  return looks.filter((name) => !/\.[cm]?jsx?$/.test(name) || !given.has(name) || late.has(name))
}

/** Begins the line of a run that reuses nothing at all and leaves no record. scripts/gate.mjs looks for it and says it in its own lines. */
const NOTHING_REUSED = "test-reuse: every test file runs in vitest: "

const KEEP_MS = 60_000

/** So often at most the old records are removed: that reads every folder of the store, and each call did it (T-P6-849). */
export const CLEAR_MS = 3_600_000
/** Whether that is due now. The moment is noted before the work, so that of two calls one does it. */
function isClearing(directory, now = Date.now()) {
  const note = path.join(directory, "cleared")
  const age = now - (statSync(note, { throwIfNoEntry: false })?.mtimeMs ?? 0)
  if (age >= 0 && age < CLEAR_MS) return false
  writeFileSync(note, "")
  return true
}

/** With fewer files to run than this, making the shared modules takes longer than they save. */
export const MIN_FOR_MODULES = 8

/** Why a record has no key: the check that wrote it called the file red after its run alone. */
const RED_ALONE = "red alone"

/** Why such a file has no key. In the check of main this reason is no answer: that check asks again and stays red until the list is right. */
const LIST_REFUTED = "green in vitest, red with every file outside its declared list spoiled"
/** Begins the line about a list whose proof was red while vitest called the file green. scripts/gate.mjs looks for it and says it in its own lines. */
const LIST_IS_WRONG = "test-reuse: A LIST BY HAND IS WRONG: "

const OFF = "OFF"
/**
 * The variables that tell the tests to take no answer that was made before: the shared extractions and the checkers that stay open
 * (`packages/front/test/support/reuse.ts`, T-P6-393), and the kept answers of Lean (`packages/translate/test/support/lean-probe-cache.ts`,
 * T-P6-114: Lean runs, and what is kept must be the same). A new store of answers for the tests gets its switch here.
 */
export const FRESH_TESTS = { TSL_TEST_FRESH: "1", TSL_LEAN_PROBE_CACHE: "again" }
/** Does a test file that took `now` MiB, and `before` the last time (or undefined), have to be named (T-P6-444)? */
export const hasGrown = (now, before) => now >= 1024 && before !== undefined && now >= 2 * before

/** A record without a key also names the inputs that its reason was found with. */
export const withInputs = (record, keyOf) => (record.none === null ? record : { ...record, inputs: keyOf(record) })

/**
 * `lookUp`, but the reason why a file can have no key counts only as long as its inputs are the same: the reason may be in any of them, not
 * in the text of the test. After a change the file is tried alone again. So is one whose record names no inputs (before T-P6-417).
 */
export function findRecord(directory, file, tree, keyOf, now = Date.now()) {
  const found = lookUp(directory, file, tree, keyOf, now)
  return found.none !== undefined && found.known.inputs !== keyOf(found.known) ? { known: found.known } : found
}

/** Why a file runs although it has a record that counts here (`noteFull` of ./net.mjs). */
export const NOT_COMPARED = "the net had no record of it to compare"
/** What `whyNoRecord` says of a record whose key was run again without a green end. */
const NOT_GREEN_AGAIN = "a run that did it again has not ended green"
/**
 * A file without a usable record of this tree: `why`, and whether it `holds` the net open (./net.mjs). A file that has none because it is new, or because an input changed, runs in every check
 * from then on (`noteFull`), and has nothing that could be wrong. One whose records are all too old, or whose record was run again and did not end green, holds it: there something waits for a comparison.
 */
export function withoutRecord(directory, file, known, keyOf) {
  if (known === undefined && writtenAt(directory, file) > 0) return { file, why: "its record is too old, or cannot be read", holds: true }
  const why = whyNoRecord(directory, known, keyOf)
  return { file, why, holds: why === NOT_GREEN_AGAIN }
}

const readJson = (place) => {
  try {
    return JSON.parse(readFileSync(place, "utf8"))
  } catch (error) {
    // A file that is there and says nothing readable is not the same as none.
    return error.code === "ENOENT" ? null : { unreadable: true }
  }
}

/** The kept answers of Lean (`packages/translate/test/support/lean-probe-cache.ts`), beside the records of the same user. */
const answersOf = (directory) => path.join(path.dirname(directory), "lean-probe")

/** The kept answers of Lean that were wrong, as `lean()` noted them, or null. While that note is there it takes none. */
function wrongAnswers(directory) {
  const off = readJson(path.join(answersOf(directory), OFF))
  return off === null ? null : off.unreadable ? `${path.join(answersOf(directory), OFF)} is there` : off.why
}

/** Why the reuse is off on this machine, or null. */
export function offReason(directory) {
  const off = readJson(path.join(directory, OFF))
  if (off === null && wrongAnswers(directory) !== null) return `turned off by a kept answer of Lean: ${wrongAnswers(directory)}`
  if (off === null) return null
  return off.unreadable ? `${path.join(directory, OFF)} is there` : `turned off at ${off.at} by the check of ${off.commit}: ${off.differences.join("; ")}`
}

/** Turns the reuse on again. The records are dropped: one of them was wrong. So are the answers of Lean when it was one of those. */
export function turnOn(directory) {
  if (wrongAnswers(directory) !== null) for (const name of readdirSync(answersOf(directory)).sort()) if (/\.json$/.test(name)) rmSync(path.join(answersOf(directory), name), { force: true })
  rmSync(path.join(answersOf(directory), OFF), { force: true })
  for (const name of readdirSync(directory)) if (/\.test\.ts$/.test(name)) rmSync(path.join(directory, name), { recursive: true, force: true })
  rmSync(path.join(directory, OFF), { force: true })
}

/** The test files that a list of known failures names: vitest runs them always, so that the list is judged. */
export const listedFiles = (list) => new Set(list.map(({ id }) => id.split(" > ")[0]))

/** Is the commit of this worktree one of main? A folder inside a worktree is none: the scratch projects of the tests lie in the one that the check runs in. */
export const isOfMain = (root) => {
  const top = spawnSync("git", ["rev-parse", "--show-prefix"], { cwd: root, encoding: "utf8" })
  return top.status === 0 && top.stdout.trim() === "" && spawnSync("git", ["merge-base", "--is-ancestor", "HEAD", "main"], { cwd: root }).status === 0
}

const MOST_REASONS = 5
export const NET_IS_OPEN = `the daily net has not been full for ${LATE_MS / 3_600_000} hours, so this check of main reuses nothing`

/** Why the full check that starts now reuses nothing at all, neither test files nor check-steps, or null: it is one of a commit of main, and the net (./net.mjs) is overdue. */
export function dailyReason({ root, directory, now = Date.now() }) {
  return directory !== null && offReason(directory) === null && isOverdue(directory, now) && isOfMain(root) ? NET_IS_OPEN : null
}

/**
 * The files of a vitest JSON report: `Map<file, { green, counts, during? }>`. `during` is when the tests ran, of a file with a red test: for
 * one that failed outside its tests the report gives the start of the whole run instead.
 */
export function resultsOf(report, root) {
  return new Map(report.testResults.map(({ name, status, assertionResults, startTime, endTime }) => {
    const counts = { passed: 0, failed: 0, skipped: 0 }
    for (const { status: each } of assertionResults) counts[each === "passed" || each === "failed" ? each : "skipped"] += 1
    return [path.relative(root, name), { green: status === "passed", counts, ...(counts.failed > 0 && startTime !== undefined ? { during: [startTime, endTime] } : {}) }]
  }))
}

const describe = ({ passed, failed, skipped }) => [`${passed} passed`, ...(failed > 0 ? [`${failed} failed`] : []), ...(skipped > 0 ? [`${skipped} skipped`] : [])].join(", ")
const testsIn = (counts) => Object.values(counts).reduce((sum, count) => sum + count, 0)

/** The first lines of a red run that say what failed. */
const failureIn = ({ red: output, ending = "" }) => {
  const lines = output.replace(/\x1b\[[0-9;]*m/g, "").split("\n").map((line) => line.trim()).filter((line) => line !== "")
  const named = lines.filter((line) => /^FAIL |^\w*Error\b/.test(line))
  // A run that did not start has only its reason. The first line of one that broke off later is of a test that passed (T-P6-693).
  const said = named.length > 0 ? named.slice(0, 2) : lines.some((line) => /^[✓×❯↓] /.test(line)) ? [] : lines.slice(0, 1)
  return [...(ending.includes("BROKE OFF") || said.length === 0 ? [ending] : []), ...said].join(" | ")
}

/**
 * Runs `work` over `items`, `jobs` at a time. `fits(item, running)` says whether an item may start now beside those that run; it must say yes when none runs. The first that
 * fits starts, and one that waited long enough goes before all others (file-memory.mjs). Rejects with the first error, and starts nothing after it.
 *
 * @template T
 * @param {Iterable<T>} items @param {number} jobs @param {(item: T) => unknown} work @param {(item: T, running: T[]) => boolean} [fits]
 */
export async function eachOf(items, jobs, work, fits = () => true) {
  const waiting = [...items].map((item) => ({ item, passed: 0 }))
  const running = new Set()
  await new Promise((resolve, reject) => {
    let failed = false
    const fail = (error) => {
      failed = true
      reject(error)
    }
    const next = () => {
      while (!failed && waiting.length > 0 && running.size < jobs) {
        const at = nextOf(waiting, (item) => fits(item, [...running]))
        if (at === -1) return
        const [{ item }] = waiting.splice(at, 1)
        running.add(item)
        Promise.resolve().then(() => work(item)).then(() => {
          running.delete(item)
          next()
        }).catch(fail)
      }
      if (!failed && running.size === 0 && waiting.length === 0) resolve()
    }
    next()
  })
}

/**
 * Decides over the test files of `root` that `select(file, project)` takes, and runs those that go alone. Resolves to
 *
 * - `vitest`: the files for the ordinary run of vitest, or null for all of them, without a list;
 * - `env`: the variables that run of vitest gets beside those of the caller, with a smaller number of workers when its largest files do not fit together (T-P6-587);
 * - `later`: the files that `only` leaves to another run;
 * - `reused`, `alone`: `Map<file, counts>` of the green files that vitest does not have to run;
 * - `settle(results, { excused, red })`: to call with what vitest did (`resultsOf`, or null when it left no report). `red` says that the caller
 *   calls that run red, for whatever reason; `excused` that every failure was a load flake, and each of these files was green again alone. Resolves to the reasons why the check is red although its tests may be green.
 * - `endsGreen()`: of a run without reuse, to call when the whole check ends with 0. Only then does a complete check of main fill the net (T-P6-817).
 *
 * `sayMs`: how often the log names what runs; `loadNow` and `kills`: another load and another count of the processes ended for memory, for the tests. `memoryLimit`: the GiB this run may take, or null. `fresh` is why nothing may be reused, or null; `ofMain` that this is the check of a commit of main; `always` are files that go to vitest.
 * `prove`: each file with a list by hand that has to run makes the proof of its list, and its result is a record at once; that is so in a check of main. Without it such a file runs once, as in vitest, and the next who finds that result makes the proof (`unproved.mjs`).
 *
 * `likely`: files that were red in the long checks of the last days (`red-before.mjs`), each with `times` and `last`. Those that have to run go before all others, and with `only` those that fit into its stage run there.
 *
 * @typedef {{ passed: number, failed: number, skipped: number }} Counts
 * @param {{
 *   root: string, directory: string | null, jobs: number, env?: NodeJS.ProcessEnv, select?: (file: string, project: string) => boolean, fresh?: string | null,
 *   ofMain?: boolean, prove?: boolean, always?: Set<string>, signal?: AbortSignal, now?: number, log?: (line: string) => unknown, sayMs?: number, loadNow?: () => number,
 *   declared?: typeof DECLARED, kills?: () => { group: string, count: number } | null, leastForModules?: number, memoryLimit?: number | null,
 * }} options
 * @returns {Promise<{
 *   vitest: string[] | null, env: Record<string, string>, reused: Map<string, Counts>, alone: Map<string, Counts>,
 *   settle: (results: Map<string, { green: boolean, counts: Counts }> | null, how?: { excused?: boolean, red?: boolean }) => Promise<string[]>,
 *   endsGreen?: () => void,
 * }>}
 */
export async function startReuse({ root, directory, jobs, env = process.env, select = () => true, fresh = null, ofMain = false, always = new Set(), signal, now = Date.now(), log = console.log, sayMs = 60_000, loadNow, declared = DECLARED, kills, leastForModules = MIN_FOR_MODULES, memoryLimit = limitHere(), stop = null, before = new Map(), only = null, likely = new Map(), prove = ofMain, look = false }) {
  const beganAt = Date.now() // before the keys: an edit after them is an edit
  const harm = harmSince(kills)
  let whole = () => {}
  const everything = (reason, more = {}, settle = async () => [], gaveWay = () => false) => {
    if (look) return null
    log(`${NOTHING_REUSED}${reason}`)
    return { vitest: null, later: [], env: more, reused: new Map(), alone: new Map(), settle, gaveWay, endsGreen: () => whole() }
  }
  if (directory === null) return everything("there are no records on GitHub Actions and under TSL_CHECK_PROFILE=local")
  if (env.TSL_VITEST_SERIAL === "1") return everything("TSL_VITEST_SERIAL=1 asks for their order")
  const off = offReason(directory)
  if (off !== null) return everything(`THE REUSE IS OFF, tell the owner. It was ${off}`)
  const clear = (what, how) => {
    try {
      how()
    } catch (error) {
      log(`test-reuse: ${what} could not be cleared up, which changes nothing else: ${error.message}`)
    }
  }
  clear("what killed runs left", () => clearRuns(path.join(root, ".tmp"), (line) => log(`test-reuse: ${line}`)))
  let files, tree, shared, keyOf, texts, tracer
  const room = roomOf(memoryLimit)
  const size = sizes()
  /** The variables by which the vitest of these files has as many at a time as the runs alone, or fewer to stay under the limit. Without them it takes what the caller asked for, or four. */
  const fewer = (names) => {
    const workers = workersFor(names.map(size.of), jobs, memoryLimit)
    return workers < jobs || workers > (Number(env.TSL_VITEST_WORKERS) || 4) ? { TSL_VITEST_WORKERS: String(workers), TSL_VITEST_SPAWN_WORKERS: String(workers) } : {}
  }
  try {
    texts = settingsOf(worktree(root))
    files = new Map([...(await testFiles(root))].filter(([file, { project }]) => select(file, project)))
    mkdirSync(directory, { recursive: true })
    clear("old records", () => isClearing(directory) && pruneRecords(directory))
    tracer = buildTracer(directory)
    shared = sharedPart(root, env)
    tree = worktree(root)
    if (JSON.stringify(settingsOf(tree)) !== JSON.stringify(texts)) throw new Error("the settings changed while they were read")
    keyOf = keysOf(tree, shared, texts, declared)
  } catch (error) {
    return everything(`no key can be made: ${error.message}`)
  }
  const found = new Map([...files.keys()].map((file) => [file, always.has(file) ? { none: "it is in the list of known failures" } : findRecord(directory, file, tree, keyOf, now)]))
  const peakOf = (file) => readRecords(directory, file, now).filter(({ memory }) => memory !== undefined).sort((a, b) => b.endedAt - a.endedAt)[0]?.memory
  for (const file of files.keys()) size.learn(file, peakOf(file))
  const known = [...found].filter(([, { record }]) => record !== undefined)
  /** Of each file without a record that counts, and without a reason to have none. */
  const unknown = [...found].filter(([, { record, none }]) => record === undefined && none === undefined).map(([file, { known: newest }]) => withoutRecord(directory, file, newest, keyOf))
  const why = new Map(unknown.map(({ file, why: reason }) => [file, reason]))
  // Said at once: it is the shell, the packages or a tool of this run that ends them, and no change of the code (T-P6-737).
  for (const [parts, those] of Map.groupBy([...why.keys()], (file) => onlyShared(directory, file, keyOf, now)))
    if (parts !== null) log(`test-reuse: ONLY ${parts} differs: ${those.length} files have a green record with the same inputs`)
  /** The most frequent reasons first. */
  const sayWhy = () => {
    if (why.size === 0) return
    const counts = Map.groupBy(why.values(), (reason) => reason)
    const reasons = [...counts].sort(([, a], [, b]) => b.length - a.length).map(([reason, { length }]) => `${length} × ${reason}`)
    log(`test-reuse: no record counts for ${why.size} files: ${reasons.slice(0, MOST_REASONS).join("; ")}${reasons.length > MOST_REASONS ? `; and ${reasons.length - MOST_REASONS} other reasons` : ""}`)
  }

  // Decided at the start of the check, by `dailyReason`. One that gets overdue between its steps and its tests took records of its steps: it is an ordinary one, and the next is complete (T-P6-817).
  const daily = ofMain && fresh !== null && isOverdue(directory, now)
  if (fresh !== null) {
    const load = sampleLoad(loadNow)
    const suites = suiteDirectory(env)
    const commit = commitOf(root)
    const marks = marksFor({
      root,
      files: [...files.keys()],
      marks: marksOf(directory),
      places: (file) => markable(directory, file, tree, keyOf),
      suites: greenSuites(suites, root).map((suite) => ({ ...suite, marks: marksOfSuites(suites) })),
      stop,
    })
    return everything(fresh, { ...FRESH_TESTS, ...fewer([...files.keys()]), [MARKS]: marks.folder }, async (results, { excused = false, red = false } = {}) => {
      load.stop()
      const gaveWay = marks.gaveWay()
      const ran = new Set(marks.seen())
      if (gaveWay) {
        results = new Map([...(results ?? [])].filter(([file]) => ran.has(file)))
        log(`test-reuse: GAVE WAY after ${ran.size} of ${files.size} test files: the others did not run`)
      }
      // An answer of Lean ends the reuse also when the run left no report.
      const answers = wrongAnswers(directory)
      const turnOff = (differences) => writeFileSync(path.join(directory, OFF), JSON.stringify({ at: new Date().toISOString(), commit: commitOf(root), differences }))
      const isWrong = (what) => `A RECORD WAS WRONG, the reuse is now OFF on this machine, tell the owner: ${what}`
      const failed = [...(results ?? [])].filter(([, result]) => !result.green).map(([file]) => file)
      // Nobody can say which file it was. One in the list of known failures is red without being the reason.
      const unexplained = marks.stray() || (results !== null && red && !excused && !failed.some((file) => !always.has(file)))
      if (unexplained) {
        log("test-reuse: the run is red for a reason that belongs to no test file: no record of a file that ran counts")
        marks.markAgain(results === null ? marks.seen() : [...results.keys()])
      } else if (!excused) marks.markAgain(failed)
      if (results === null) {
        marks.end({ keepSuites: true })
        if (answers === null) return []
        turnOff([answers])
        return [isWrong(answers)]
      }
      const differences = answers === null ? [] : [answers]
      const sharing = []
      const held = []
      /** What is green only in the repeat has no fault in its record. It is not noted as compared: the time of its last comparison stays (T-P6-817). */
      const isRight = (file, onlyAgain = false) => {
        if (unexplained) return
        marks.clear(file)
        if (!onlyAgain) held.push(file)
      }
      for (const [file, { record }] of known) {
        if (gaveWay && !ran.has(file)) continue
        const result = results.get(file)
        const is = result === undefined ? "did not run" : describe(result.counts)
        if (result?.green === true && sameCounts(result.counts, record.counts)) {
          isRight(file)
          continue
        }
        const what = `${file}: recorded ${describe(record.counts)} at ${record.commit}, now ${is}`
        if (result !== undefined && !result.green && excused) {
          log(`test-reuse: NO DIFFERENCE, red under load and green when it ran again alone: ${what}`)
          isRight(file, true)
          continue
        }
        marks.markAgain([file])
        const again = await withScratch(root, () => runAlone({ root, file, settings: files.get(file), env: { ...env, ...FRESH_TESTS }, clock: false, signal }))
        const both = `${what}; again alone ${again.green ? "green" : "red"}${again.counts === null ? "" : ` (${describe(again.counts)})`}`
        // Its record is from a run whose tests may use the work of another, and says nothing about one without. The answers of Lean stay fresh: a kept one could hide a fault.
        const shared = again.green ? null : await withScratch(root, () => runAlone({ root, file, settings: files.get(file), env: { ...env, ...FRESH_TESTS, TSL_TEST_FRESH: undefined }, clock: false, signal }))
        // The record says what the file does with its inputs, and it did just that again. A test that is missing, or one more, no load explains.
        // Also a file of the plan counts: a test may read it.
        const edited = editedSince(beganAt, root, /$^/)
        // An unknown load, or an unknown time, explains nothing.
        const lowest = result === undefined || result.green ? null : loadOfFile(load.samples, result.during)
        if (lowest !== null && lowest > MAX_START_LOAD && edited === null && again.green && again.retried === 0 && sameCounts(again.counts, record.counts)) {
          log(`test-reuse: NO DIFFERENCE, red under load and green when it ran again alone: ${both}; the load was ${lowest.toFixed(1)} or more while it ran, the guard is ${MAX_START_LOAD}`)
          isRight(file, true)
          continue
        }
        if (shared !== null && shared.green && shared.retried === 0 && sameCounts(shared.counts, record.counts) && edited === null) {
          sharing.push(`RED ONLY WHERE THE TESTS SHARE NO WORK (TSL_TEST_FRESH=1): ${both}; without the variable green, as recorded. The record is right and the reuse stays on, but this file is measured again. One of its tests needs the work of another, or it is about that reuse and has to set the variable itself`)
          continue
        }
        differences.push(edited === null ? both : `${both}; ${edited} changed during the check`)
        dropRecord(directory, file)
        noteWrong(directory, file, now)
      }
      log(`test-reuse: ${known.length} records would have been used, ${differences.length} of them wrong`)
      const mix = keepMix(directory, marks.mix(), now)
      if (mix !== null) log(`test-reuse: which files shared a process is in ${mix}`)
      const harmed = harm()
      // What a process that was ended for its memory did not see is not compared.
      const net = noteCompared(directory, harmed === null ? held : [], now)
      log(`test-reuse: ${harmed === null ? held.length : 0} files compared with their records`)
      sayWhy()
      marks.end({ keepSuites: red || unexplained || differences.length + sharing.length > 0 })
      if (differences.length > 0) {
        turnOff(differences)
        return [...differences.map(isWrong), ...sharing]
      }
      if (sharing.length > 0) return sharing
      if (daily && harmed !== null) log(`test-reuse: ${harmed}: the next check of main compares again`)
      else if (daily) {
        // This check makes all the check-steps again, and has done so when it ends green. Until then nobody knows: `whole` is for that end.
        const missing = [...found].filter(([file, { record }]) => record === undefined && !always.has(file)).map(([file]) => file)
        const left = [...files.keys()].filter((file) => !results.has(file))
        const moved = commitOf(root) !== commit
        const state = stateOf({ ...net, steps: now }, { inUse: known.map(([file]) => file), unknown, all: files.size, complete: true }, now)
        writeNet(directory, (next) => Object.assign(next, { tried: now }))
        const isFull = state.isFull && !red && !moved && left.length === 0
        if (isFull)
          whole = () => {
            // A part of the net beside this check may have found a wrong record since.
            const wrong = Object.entries(readNet(directory).files).filter(([file, note]) => files.has(file) && note.wrong !== undefined).map(([file]) => file)
            if (wrong.length > 0 || offReason(directory) !== null) {
              log(`test-reuse: the net is NOT FULL: a record was wrong, seen while this check ended${wrong.length === 0 ? "" : `: ${wrong.join(", ")}`}`)
              return
            }
            writeNet(directory, (next) => {
              next.steps = now
              noteFull(next, missing, now)
            })
            log(`test-reuse: the net is FULL: ${held.length} files were compared, and ${missing.length} without a usable record run in every check until a comparison held`)
          }
        else log(`test-reuse: the net is NOT FULL: ${[...(red ? ["the run is red"] : []), ...(moved ? ["the commit changed while it ran"] : []), ...(left.length > 0 ? [`${left.length} files did not run`] : []), `${state.open.length} files were not compared, or something was wrong with their record`, `${state.listed} have none that was compared, and ${mayBeListed(files.size)} may`].join("; ")}. The next checks of main reuse, and write the records`)
      }
      return []
    }, marks.gaveWay)
  }

  // The net had no record of these to compare, here or in another worktree.
  const listed = [...listOf(directory)].filter(([file]) => found.has(file) && found.get(file).none === undefined)
  for (const [file] of listed) {
    const record = found.get(file).record
    if (record === undefined) continue
    found.set(file, { known: record })
    why.set(file, NOT_COMPARED)
  }
  if (listed.length > 0) log(`test-reuse: ${listed.length} of these files are on the list of the net: they run in every check until a comparison held`)
  for (const [file, since] of listed) if (now - since > LONG_ON_THE_LIST_MS) log(`test-reuse: ON THE LIST FOR ${Math.floor((now - since) / 3_600_000)} h: ${file}: ${why.get(file)}`)

  // What the first stage of this gate ran green on this tree (first-stage.mjs): it has a result, with a key or without.
  const earlier = [...before].filter(([file]) => found.has(file))
  for (const [file] of earlier) found.delete(file)

  const reused = new Map()
  const alone = new Map()
  const vitest = []
  /** `plain`: why it can have no key. It was green alone with these inputs, so the tracer has nothing to tell. */
  const todo = []
  const line = (file, counts, how) => log(` ${how.startsWith("reused") ? "=" : "✓"} |${files.get(file).project}| ${file} (${testsIn(counts)} tests) ${how}`)
  /** A run alone of these can be red for the way it ran: no such run with this text was ever green. */
  const unproven = new Set()
  const inView = (file) => Object.hasOwn(declared, file) && declared[file].reads !== undefined
  const spoils = [...files.keys()].some(inView) && canSpoil()
  for (const [file, counts] of earlier) {
    reused.set(file, counts)
    line(file, counts, "reused from the first stage of this gate")
  }
  const later = []
  const timeOf = (newest) => newest?.aloneMs || newest?.ms || Infinity
  const suspects = [...likely].flatMap(([file, how]) => (found.has(file) && found.get(file).record === undefined ? [{ file, ms: timeOf(found.get(file).known), ...how }] : [])).sort(likeliest)
  const asked = only === null ? [] : suspects.filter(({ file, ms }) => !only(file, ms))
  const fit = fitting(asked, jobs)
  if (suspects.length > 0) {
    const named = (those) => those.map(({ file, times }) => `${file} (${times} ×)`).join(", ")
    log(`test-reuse: red for a real cause in a long check of the last ${DAYS} days, and an input changed: ${named(suspects)}`)
    if (fit.size > 0) log(`test-reuse: of these the first stage takes, beside its own: ${named(asked.filter(({ file }) => fit.has(file)))}`)
    if (fit.size < asked.length) log(`test-reuse: these would make it more than ${EXTRA_MS / 1000} s longer, and run first in the second stage: ${named(asked.filter(({ file }) => !fit.has(file)))}`)
  }
  for (const [file, { record, none, known: newest }] of found) {
    if (record === undefined && only !== null && !fit.has(file) && !only(file, timeOf(newest))) {
      later.push(file)
      why.delete(file)
    } else if (record !== undefined) {
      reused.set(file, record.counts)
      noteTaken("test files")
      line(file, record.counts, `reused from ${record.commit}`)
    } else if (none !== undefined && newest?.ms > 0 && none !== RED_ALONE && !inView(file) && !none.split("; ").some((reason) => NOT_ALONE.includes(reason))) {
      // Red now, it is as red as one with a key: the way it runs alone is no reason.
      todo.push({ file, ms: newest.ms, ...(isChance(none) ? {} : { plain: none }) })
    } else if (none !== undefined && none !== RED_ALONE && !(ofMain && spoils && none.startsWith(LIST_REFUTED))) {
      vitest.push(file)
      log(` > |${files.get(file).project}| ${file} runs in vitest: ${none}`)
    } else if (inView(file) && !spoils) {
      vitest.push(file)
      log(` > |${files.get(file).project}| ${file} runs in vitest: its declared list cannot be proved here, there is no bwrap`)
    } else {
      todo.push({ file, ms: newest?.aloneMs ?? newest?.ms ?? Infinity, half: inView(file) ? findUnproved(directory, file, keyOf, now) : null })
      if (newest === undefined || newest.none !== null || newest.self !== tree.state(file) || inView(file)) unproven.add(file)
    }
  }
  if (look && vitest.length + todo.length > 0) return null
  if (later.length > 0) log(`test-reuse: ${later.length} dear test file(s) are left to the second stage`)
  /** Was no run of `file` recorded with the text that it has now, and the list of recordings that it asks for? A red one says nothing. */
  const hasChanged = (file) => !readRecords(directory, file).some(({ none, self, asks }) => none !== RED_ALONE && self === tree.state(file) && (asks === undefined || asks === asksOf(tree, file)))
  const longestOf = (file) => readRecords(directory, file).filter(({ ms, none }) => ms > 0 && none !== RED_ALONE).map(({ ms }) => ms).sort((a, b) => b - a)[0]
  /** Of each file that was red alone and goes to vitest: `kept`, where its output is, `took`, how long it ran, and `read`, what the run read with the inputs it had (`declared-inputs.mjs`). */
  const redAlone = new Map()
  const red = []
  const unshared = []
  /** The results of first runs that this check has proved: records now, or about to be. */
  const proved = []
  const load = sampleLoad(loadNow)
  // The key of a record names the packages and tools found at the start. Records are kept only after a second look, at most KEEP_MS
  // later, says that these are still the same: `pnpm install` beside a check must leave no record of a mixture.
  const waiting = []
  /** How long the second runs of declared files took. */
  const proofs = []
  let modules = null
  let broken = false
  /** Not as they were made: some run may have taken code that is not that of its sources, so no result of this check counts. */
  const spoiled = () => (broken ||= modules !== null && !modules.intact())
  let keptAt = Date.now()
  let steady = true
  const keep = () => {
    const records = waiting.splice(0)
    let moved
    keptAt = Date.now()
    if (records.length === 0 || !steady) return
    try {
      moved = changedParts(shared, sharedPart(root, env))
    } catch (error) {
      moved = [`a part of every key (${error.message})`]
    }
    steady = moved.length === 0
    if (spoiled()) return
    if (steady) for (const { unproved, ...record } of records) {
      if (unproved !== true) writeRecord(directory, withInputs(record, keyOf))
      else if (record.harmed === undefined) {
        // Without its inputs in the record, so that no reader takes the reason for one that ends the trying.
        writeRecord(directory, { ...record, none: UNPROVED, key: null })
        writeUnproved(directory, record)
      }
    }
    else log(`test-reuse: ${moved.join(", ")} changed during the run: no record is kept`)
    // Only once the record is there: who looks between the two finds one of them.
    for (const half of steady ? proved.splice(0) : []) removeUnproved(directory, half)
  }
  // The caller ends this process right after the signal: what was green until then stays.
  signal?.addEventListener("abort", keep, { once: true })
  const running = new Map()
  let views = null
  /** A run without the tracer, in the form that `measureFile` gives. It leaves no record: the one that says why there is no key stays. */
  const runPlain = async (file, none) => {
    const { green, output, spent, ms, counts, retried, memory, ended } = await runAlone({ root, file, settings: files.get(file), env, signal, clock: declared[file]?.clock !== true, limitMs: limitOf(longestOf(file)) })
    return { file, ms, counts, memory, none: retried > 0 ? `${none}; a test was green only at a later try` : none, ...(green ? {} : { red: output.slice(-4000), output, spent, ending: endingOf({ ended, counts }) }) }
  }
  const firstRed = (red) => {
    const kept = keepRedOutput(directory, { ...red, commit: commitOf(root), loads: loadsDuring(load.samples, [red.startedAt, red.startedAt + red.ms]) })
    log(` > |${files.get(red.file).project}| ${red.file} was red after ${red.ms}ms with the date moved ahead, ${kept}; a second try follows`)
  }
  const run = async ({ file, plain, half = null }) => {
    running.set(file, Date.now())
    const once = plain !== undefined ? () => runPlain(file, plain).catch((error) => ({ red: error.message })) : () => measureFile({ root, file, settings: files.get(file), shared, texts, tracer, env, signal, kills, again: false, firstRed, limitMs: limitOf(longestOf(file)), declared, modules, prove: prove || half !== null, real: half?.counts, twice: ofMain || half !== null, views: () => (views ??= startViews(root, directory)) }).catch((error) => ({ red: error.message }))
    const record = await once()
    const since = running.get(file)
    const took = Date.now() - since
    running.delete(file)
    if (front.delete(file) && front.size === 0) log(`test-reuse: the changed files at the front had their results ${Math.round((Date.now() - firstAt) / 1000)} s after the first file began`)
    signal?.throwIfAborted()
    const { output = record.red } = record
    if (record.red !== undefined && half !== null) removeUnproved(directory, half)
    if (record.red !== undefined) {
      // It says nothing about the green runs on record: those had other inputs, or this one would not have run.
      const loads = loadsDuring(load.samples, [since, since + took])
      const kept = `, ${keepRedOutput(directory, { file, commit: commitOf(root), startedAt: since, ms: took, loads, output, ending: record.ending })}`
      // What it left alive, or that it did not end, vitest would not see (T-P6-452): no second try there.
      if ((record.spent ?? null) !== null || (!unproven.has(file) && loads.length > 0 && Math.max(...loads) <= MAX_START_LOAD)) {
        red.push(file)
        log(` × |${files.get(file).project}| ${file} RED after ${took}ms alone${kept}: ${record.spent?.split("\n")[0] ?? failureIn(record)}\n${record.red}`)
        writeRecord(directory, { file, counts: {}, ms: took, startedAt: since, endedAt: Date.now(), root, commit: commitOf(root), self: tree.state(file), none: RED_ALONE, key: null, looks: [file], lists: [] })
        return
      }
      redAlone.set(file, { kept, took, read: record.read ?? null, unlisted: record.unlisted, half })
      vitest.push(file)
      log(` > |${files.get(file).project}| ${file} runs in vitest: it was red alone after ${took}ms${kept}${record.unlisted !== undefined ? ", with every file outside its declared list spoiled" : ""}: ${failureIn(record)}`)
      return
    }
    if (buildsUnshared(root, record)) {
      unshared.push(file)
      log(` × |${files.get(file).project}| ${file} RED: it builds in the Lean folder of the worktree without \`await sharedLean(...)\` of ${SHARED_LEAN}, so its rows wait there for other builds in their own time limits`)
      return
    }
    // A key that is lost by chance each time costs a traced run in every check: the count shows it.
    const last = found.get(file)?.known
    if (record.none !== null && isChance(record.none)) record.lost = 1 + (last !== undefined && last.none !== null && isChance(last.none) ? (last.lost ?? 1) : 0)
    if (half !== null && record.none === null) proved.push(half)
    if (plain === undefined) waiting.push(Object.assign(record, { asks: asksOf(tree, file) }))
    if (record.provedMs !== undefined) proofs.push(record.provedMs)
    if (Date.now() - keptAt > KEEP_MS) keep()
    alone.set(file, record.counts)
    const before = peakOf(file)
    size.learn(file, record.memory)
    if (hasGrown(record.memory, before)) log(`test-reuse: MEMORY: ${file} took ${record.memory} MiB at its peak, ${before} MiB the last time`)
    line(file, record.counts, `${Math.round(record.ms)}ms alone${record.provedMs === undefined ? "" : `, and ${Math.round(record.provedMs)}ms a second time with nothing but its declared list`}${record.memory === undefined ? "" : `, ${record.memory} MiB`}${record.none === null ? "" : `, no key: ${record.none}${record.lost > 1 ? ` (${record.lost} runs in a row have lost it for such a reason)` : ""}`}${record.harmed === undefined ? "" : `, no record: ${record.harmed}`}`)
  }
  const traced = todo.filter(({ plain }) => plain === undefined)
  const prepare = async () => {
    const made = await prepareModules({ root, modules: sharedBy(tree, traced.map(({ file }) => file)), settings: files.get(traced[0].file), tracer, env, signal })
    if (signal?.aborted) made.remove?.()
    signal?.throwIfAborted()
    if (made.none !== undefined) return log(`test-reuse: each file translates its modules itself: ${made.none}`)
    modules = { ...made, looks: withoutHelpers(tree, traced.map(({ file }) => file), made.looks) }
    log(`test-reuse: ${made.files.size} modules translated once for all, in ${made.ms}ms`)
  }
  // The longest first, so that none is left running at the end.
  todo.sort((a, b) => (a.ms === b.ms ? 0 : b.ms - a.ms))
  // Before them those that changed themselves, so that a fault of the change is seen early (T-P6-765): no more than there are places. In a check of main nothing has changed, and when each file has a place at once there is no order.
  const front = new Set(ofMain || todo.length <= jobs ? [] : todo.filter(({ file }) => hasChanged(file)).slice(0, jobs).map(({ file }) => file))
  if (front.size > 0) log(`test-reuse: first, because they changed: ${[...front].join(", ")}`)
  // Before all of them those that a gate leaves to the check of main, so that main is red early (T-P6-668).
  // Then those that were red in a long check of the last days, the likeliest first (T-P6-885).
  const rank = new Map(suspects.map(({ file }, at) => [file, at]))
  const place = ({ file }) => (inView(file) ? 0 : rank.has(file) ? 1 : front.has(file) ? 2 : 3)
  todo.sort((a, b) => place(a) - place(b) || (rank.get(a.file) ?? 0) - (rank.get(b.file) ?? 0))
  const saying = setInterval(() => {
    if (running.size > 0) log(`test-reuse: running alone: ${[...running].map(([file, since]) => `${file} (${Math.round((Date.now() - since) / 1000)} s)`).join(", ")}`)
  }, sayMs)
  const firstAt = Date.now()
  try {
    // Also the gherkin files, which vitest.config.ts runs one at a time: each has a process and a temporary folder of its own here.
    await withScratch(root, async () => {
      if (traced.length >= leastForModules) await prepare()
      try {
        await eachOf(todo, jobs, run, ({ file }, beside) => fitsBeside(beside.map((one) => size.of(one.file)), size.of(file), room))
        spoiled()
      } finally {
        modules?.remove()
        modules = null
      }
    })
  } finally {
    views?.remove()
    clearInterval(saying)
    load.stop()
  }
  keep()
  sayWhy()
  if (proofs.length > 0) log(`test-reuse: ${proofs.length} of the files ran a second time to prove their declared lists, in ${Math.round(proofs.reduce((sum, ms) => sum + ms, 0) / 1000)} s of the places together`)
  log(`test-reuse: ${files.size} test files: ${reused.size} reused, ${alone.size} ran alone, ${vitest.length} run in vitest${red.length + unshared.length === 0 ? "" : `, ${red.length + unshared.length} RED`}`)
  return {
    vitest,
    later,
    env: fewer(vitest),
    reused,
    alone,
    settle: async (results) => {
      const refuted = []
      // Not red twice: a run alone is no measure for this file until something changes that it read.
      for (const [file, { kept, took, read, unlisted, half }] of redAlone) {
        // A file whose worker died is "passed" in the report of vitest, without a test that ran.
        if (read === null || results?.get(file)?.green !== true || !(results.get(file).counts.passed > 0)) continue
        if (unlisted !== undefined) {
          const says = `${file} is green in vitest, and red where nothing but its declared list is as it is: its output names ${unlisted ?? "no file that the list does not have"}${unlisted === null ? "" : ", not on the list"}`
          if (ofMain) refuted.push(`${says}. The list is in scripts/lib/declared-inputs.mjs`)
          log(`${LIST_IS_WRONG}${says}. Nobody reuses a result of it with these inputs${half === null ? "" : `; who asked had the one of ${half.commit} in ${half.root}`}`)
        }
        writeRecord(directory, { file, counts: results.get(file).counts, ms: 0, aloneMs: took, startedAt: now, endedAt: Date.now(), root, commit: commitOf(root), self: tree.state(file), none: `${unlisted !== undefined ? `${LIST_REFUTED}: scripts/lib/declared-inputs.mjs` : "red alone, green in vitest"}${kept}`, key: null, ...read, ...declaredMark(file, declared) })
      }
      if (broken) return ["the shared modules changed during the run, so no result of a file that ran alone counts: run it again"]
      return [...refuted, ...red.map((file) => `${file} is red: it failed alone, see above`), ...unshared.map((file) => `${file} is red: it does not use ${SHARED_LEAN}, see above`)]
    },
  }
}
