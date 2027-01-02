/**
 * Does the gate before a merge choose every test file that reads a data file (T-P6-480), or that lists the test files (T-P6-494)? And do the checks of the
 * plan have every test that reads a task file or the protocol (T-P6-601)?
 *
 * `scripts/lib/gate-rules.mjs` says which checks a changed path asks for. When a rule for a golden, a report or another data file leaves a
 * reader out, that test can turn red on `main` and no gate has said so. The records of the tests hold what each of them reads (T-P6-374), so
 * this compares the two. The full check runs it after its tests, when each has a record that fits the tree.
 *
 * A record counts when its key fits this tree, or when its test can have no key and has the text it was measured with. A list from another
 * branch says nothing here. It says how many it compared: a reader without a record is not seen.
 *
 *   node scripts/check-gate-readers.mjs [--any] [--since <ms>] [<test file>...]
 *
 * `--any` also takes the newest record of a test that another tree made, when the test has the same text here. So a gate can judge a change of
 * the table before the full check has run. What it finds may come from a helper that only the other tree has.
 *
 * `--since` looks only at the tests with a record written since that time, in milliseconds as the files have it: the gate asks so after each suite
 * (T-P6-595).
 *
 * The test files are those that a change brings or edits (T-P6-494). Each is judged by a record of this tree. The suites of the gate have just made
 * one for most; those without one run now, in the queue. A test that runs always, because it asks git or the load, has a list of what it read like the
 * others. One whose reads nobody can list is named, with the reason. One that could have a list and has none is red.
 *
 * Exit code 1: a reader is not chosen, or a changed test has no record. 0: none is known, also where there are no records (GitHub Actions, TSL_CHECK_PROFILE=local).
 */
import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { checkProfile, excludedTests } from "./lib/check-profile.mjs"
import { keysOf } from "./lib/declared-inputs.mjs"
import { CHECKS, DATA_READERS, DOCUMENT_READERS, isPlanDocument, matchesAny, pick, PLAN_READERS, SOURCE_ROWS, unknownPaths } from "./lib/gate-rules.mjs"
import { loadKnownFailures } from "./lib/known-failures.mjs"
import { belowGate } from "./lib/memory-scope.mjs"
import { freshReason } from "./lib/step-record.mjs"
import { committed, git, readRecords, recordDirectory, settingsOf, sharedPart, testFiles, worktree, writtenAt } from "./lib/test-record.mjs"
import { findRecord, listedFiles, offReason } from "./lib/test-reuse.mjs"
import { BROKEN_LOG } from "./tests-of-packages.mjs"

/** Sources, tests and the plan: their rules are of folders, and what they leave to the sentinel is said by `leftToTheSentinel`. */
const NO_DATA = /^(?:packages\/[^/]+\/(?:src|test)|scripts|lean|proof|tests|features|\.plan|\.tasks)\//

/** These see the names of the files, or ask git whether one changed, and nothing in their answer depends on what is in it; but for the one that says so. */
export const NAMES_ONLY = new Map([
  ["tests/check-plan.test.ts", "git compares the whole worktree for it"],
  ["tests/load-flakes.test.ts", "git compares the whole worktree for it"],
  ["tests/gate-table.test.ts", "it asks whether the paths of the table are there"],
  // The one that reads them: a file with an import of a form that no made-up text of it has would be new, and the full check finds it.
  ["tests/import-reader.test.ts", "its made-up texts have each form of an import, whatever the files of the repository say"],
  ["tests/step-record.test.ts", "it makes a hash of what the check-steps declare, and compares it with itself"],
])

/**
 * Whether the gate runs a test file when `file` changes. A command with `-t` counts only in a check that the path asked for: there somebody
 * chose the rows that read it. In a check that always runs it is about something else. A `--part` of a suite does not count.
 */
export function chosenFor(file, choose = pick) {
  const words = choose([file]).flatMap(({ check, paths, everything }) =>
    (typeof check.run === "function" ? check.run({ paths, tasks: [], everything }) : check.run).filter((command) =>
      (command.includes("vitest") || command.includes("--tests-only") || command.includes("scripts/test-record.mjs")) && !command.includes("--part") && (paths.length > 0 || !command.includes("-t")))).flat()
  const folders = words.filter((word) => /^(?:packages\/[^/.]+|features\/|tests\/)$/.test(word)).map((word) => (word.endsWith("/") ? word : `${word}/`))
  return (test) => words.includes(test) || folders.some((folder) => test.startsWith(folder))
}

/** The readers that no rule chooses: `[{ file, tests }]`. `records` is `Map<test file, { looks }>`. */
export function leftOut(tracked, records, { choose = pick, unknown = unknownPaths, ignore = NAMES_ONLY, judges = (file) => !NO_DATA.test(file) } = {}) {
  const readers = new Map()
  for (const [test, { looks }] of records) if (!ignore.has(test)) for (const file of looks) (readers.get(file) ?? readers.set(file, []).get(file)).push(test)
  return tracked.filter((file) => judges(file) && readers.has(file) && unknown([file]).length === 0).flatMap((file) => {
    const chosen = chosenFor(file, choose)
    const tests = readers.get(file).filter((test) => !chosen(test))
    return tests.length === 0 ? [] : [{ file, tests }]
  })
}

/** These run, record or choose every test file alike. A change of one asks for the tests of the tools, and not for the scenarios. */
const RUNS_EVERY_TEST = /^scripts\/(?:lib\/(?:check-profile|end-of-output|marks|shared-modules-plugin|shared-modules-run|stress-lane|test-record|test-record-clock|test-record-run|test-reuse)|record-tsir)\.mjs$/

/**
 * No scenario reads these, and the record of one can name them all the same (T-P6-872): one run translates the modules that many test files share (scripts/lib/shared-modules.mjs), and what it looked at stands on
 * the list of each file that took one. In a full check helpers of other tests are among these modules, and each of these files is imported by such a helper. In the gate the scenarios run by themselves, so no record of it names them.
 */
export const IN_SHARED_MODULES_ONLY = ["scripts/lib/file-time.mjs", "scripts/lib/memory-scope.mjs", "tests/support/removed-at-end.mjs"]

/** The files that a scenario of `features/` reads and whose change does not start it, sources and helpers too: the scenarios run the whole program, so nothing of it is left to the sentinel (T-P6-754). */
export const scenariosLeftOut = (tracked, records, options = {}) =>
  leftOut(tracked, new Map([...records].filter(([test]) => test.startsWith("features/"))), { judges: (file) => !isPlanDocument(file) && !RUNS_EVERY_TEST.test(file) && !IN_SHARED_MODULES_ONLY.includes(file), ...options })

/** The tests that read a task file, a tracker or the protocol and are not among the checks of the plan: `[{ test, file }]`. A push of tasks alone would be green, and the next one of code red. */
export const planLeftOut = (records, { readers = PLAN_READERS, ignore = NAMES_ONLY } = {}) =>
  [...records].filter(([test]) => !readers.includes(test) && !ignore.has(test)).flatMap(([test, { looks }]) => {
    const file = looks.find(isPlanDocument)
    return file === undefined ? [] : [{ test, file }]
  })

/** These look at most test files of a folder, and what they judge there is judged in the gate by something else. */
export const LISTS_ELSEWHERE = new Map([
  ["packages/front/test/front-hygiene.test.ts", "step 70-front-hygiene, which every gate runs, holds the same files against the same rules"],
  ...[...SOURCE_ROWS.keys()].map((test) => [test, "`source-rows`, which every gate runs first, has its rows that read them (tests/source-rows-guard.test.ts)"]),
  ["tests/import-reader.test.ts", "its rows of made-up texts hold the reader of imports, and a change of that reader starts them; its row on the files here is for the full check"],
  ...[1, 2, 3, 4].map((share) => [`tests/recorded-tsir-fresh-${share}.test.ts`, "tests/recorded-tsir-shares.test.ts says which recordings the tests ask for; what is in one depends on the front end"]),
])

const folderOf = (file) => file.split("/").slice(0, file.startsWith("packages/") ? 3 : 1).join("/")

/** The checks before all others: a suite runs a test too, but only after an hour (T-P6-645). */
const pickFirst = (paths) => pick(paths).filter(({ check }) => check.first === true)

/** The tests that looked at half of the test files of a folder, or more, and that no first check starts when one of these changes: `[{ test, folders }]`. */
export function listers(files, records, { choose = pickFirst, ignore = LISTS_ELSEWHERE } = {}) {
  const folders = Map.groupBy(files, folderOf)
  const chosen = new Map()
  const startedBy = (file) => chosen.get(file) ?? chosen.set(file, chosenFor(file, choose)).get(file)
  return [...records].filter(([test]) => !ignore.has(test)).flatMap(([test, { looks }]) => {
    const seen = new Set(looks)
    const left = [...folders].filter(([, all]) => {
      const others = all.filter((file) => file !== test)
      const looked = others.filter((file) => seen.has(file))
      return looked.length > 0 && 2 * looked.length >= others.length && !startedBy(looked[0])(test)
    })
    return left.length === 0 ? [] : [{ test, folders: left.map(([folder]) => folder) }]
  })
}

/** These list the source folder of a package, and are too long for the first checks: each with the reason. */
export const LISTS_SOURCES_LATER = new Map([
  ...[...SOURCE_ROWS.keys()].map((test) => [test, "`source-rows` has its rows that read sources"]),
  ["packages/front/test/construct-coverage.test.ts", "it extracts a program for each code that the sources name"],
  ["packages/front/test/lower-panic-fixtures.test.ts", "it extracts the fixtures once for each place of the sources, for minutes"],
  ["packages/cli/test/oracle-build.test.ts", "it copies the folder to run the command from there, and judges no list of its files"],
  ["tests/stryker-lean-skip.test.ts", "it works out the keys of the mutation runs; `test-lists` has its row on this repository"],
])

/**
 * The tests that listed the source folder of a package, by whatever helper, and that no first check starts when a file is added there: `[{ test, folders }]` (T-P6-724). tests/import-layers.test.ts
 * was one: a new file without a layer was red after 19 minutes of a gate. tests/source-rows-guard.test.ts finds such a test by its text, and does not see a read in a helper.
 */
export function sourceListers(records, { choose = pickFirst, ignore = LISTS_SOURCES_LATER } = {}) {
  return [...records].filter(([test]) => !ignore.has(test)).flatMap(([test, { lists = [] }]) => {
    const folders = lists.filter((folder) => /^packages\/[^/]+\/src$/.test(folder) && !chosenFor(`${folder}/a-new-file.ts`, choose)(test))
    return folders.length === 0 ? [] : [{ test, folders }]
  })
}

/**
 * Of the changed test files: `missing`, those that could have a record of this tree and have none, and `excused`, `[test, reason]`, those whose reads nobody
 * can list: no run measures it, or it is green only without the tracer, and its record names nothing but the test itself, or the log of its run broke off.
 * `files` are the test files that run here, `never` gives the reason for one that no run measures.
 *
 * `keyless`, `[test, reason]`: a test that can have no key, as one that starts a program with mounts of its own, may have inputs that are never the same
 * twice, so its record fits no tree. When it `speaks` for this one, it is judged by what it read all the same. A test that could have a key and has none is missing.
 */
export function unmeasured(changed, files, records, never = new Map(), speaks = () => false) {
  const missing = []
  const excused = []
  const keyless = []
  for (const test of changed) {
    const record = records.get(test)
    if (!files.includes(test)) excused.push([test, "no run of this check profile has it"])
    else if (never.has(test)) excused.push([test, never.get(test)])
    else if (record?.fits !== true && ((record?.none ?? null) === null || !speaks(record))) missing.push(test)
    else if ((record.none ?? null) !== null && (record.none === BROKEN_LOG || record.looks.every((file) => file === test))) excused.push([test, record.none])
    else if ((record.none ?? null) !== null) keyless.push([test, record.none])
  }
  return { missing, excused, keyless }
}

/** Where to name a reader of `file`: the row it has, or that it needs one. */
export function rowFor(file) {
  for (const [name, table] of Object.entries({ DATA_READERS, DOCUMENT_READERS })) {
    const row = table.find(([pattern]) => matchesAny([pattern], file))
    if (row !== undefined) return `the row "${row[0]}" of ${name}`
  }
  return "a new row of DATA_READERS, or of DOCUMENT_READERS when the test starts no Lean"
}

/** Code that decides which data a test reads. */
const DECIDES = /^(?:packages\/[^/]+\/(?:src|test)|scripts|spec\/scripts|src|tests|features)\//

/**
 * Whether what a record says was read is what this tree reads: the record fits this tree, or it was made at a commit whose code is the same.
 * One of another branch can name a file that only the code there reads. `commitTree(commit)` gives the files of a commit, or null.
 * @typedef {{ state: (file: string) => string }} Files
 * @param {{ fits?: boolean, commit: string | null, looks: readonly string[] }} record
 * @param {Files} tree
 * @param {(commit: string) => Files | null} commitTree
 */
export function speaksForTree({ fits, commit, looks }, tree, commitTree) {
  if (fits) return true
  const there = /^[0-9a-f]{40}$/.test(commit ?? "") ? commitTree(commit) : null
  return there !== null && looks.filter((file) => DECIDES.test(file)).every((file) => there.state(file) === tree.state(file))
}

/**
 * The last line of a run that found nothing red. `owed` are the tests that a record of other code accuses: that is no fault of this tree, so the exit is 0,
 * and no `ok` either. A gate that runs such a test makes its record here, and is red then if the code here reads the same.
 */
export function lastLine(owed, compared) {
  const tests = [...new Set(owed)].sort()
  if (tests.length === 0) return `check-gate-readers: ok: the gate chooses every known reader of a data file and every test that lists the others (${compared})`
  return `check-gate-readers: OWED: ${tests.length} test files are named above. Each needs its row, or a gate that runs them will be red, unless the code here reads something else. Ask now: node scripts/test-record.mjs run ${tests.join(" ")}, then this check again (${compared})`
}

/**
 * Of the records of one test file, the newest first, where none fits this tree: the newest that `speaks` for it, else the newest. Another worktree can
 * have measured the same test since, with other code. `self` is the test file as it is here; without `any` only a record that says why there is no key.
 */
export function recordFor(all, self, speaks, any = false) {
  const usable = all.filter((record) => record.self === self && (any || record.none !== null))
  return usable.find(speaks) ?? usable[0]
}

/** The records of the test files of `root` that say what they read in this tree. `fits`: made with every input as it is now. `since`: only of the tests
 * with a record that was written then or later (`writtenAt`). */
export async function recordsHere(root, directory, any = false, commitTree = () => null, since = 0) {
  const tree = worktree(root)
  const keyOf = keysOf(tree, sharedPart(root), settingsOf(tree))
  // Those the profile leaves out run in no check, so the gate cannot choose them either.
  const excluded = excludedTests(checkProfile())
  const files = [...(await testFiles(root)).keys()].filter((file) => !excluded.includes(file))
  const records = new Map()
  for (const file of files) {
    if (writtenAt(directory, file) < since) continue
    const { record, none, known } = findRecord(directory, file, tree, keyOf)
    const other = record !== undefined || none !== undefined ? { ...(record ?? known), fits: true } : recordFor(readRecords(directory, file), tree.state(file), (each) => speaksForTree(each, tree, commitTree), any)
    if (other !== undefined) records.set(file, other)
  }
  return { files, tree, records }
}

/**
 * What a list by hand of a check lacks (`trial` in the table, T-P6-853): `{ check, test, file, record }` for each tracked file that a record of one of its tests has read, and for each folder whose names it has read,
 * that neither the list nor the paths that ask for the check name. So nobody has to trust that list. `records`: pairs of a test and a record, all that are kept: what a test reads only now and then is in few of them.
 */
export function trialLeftOut(tracked, records, checks = CHECKS) {
  const files = new Set(tracked)
  return checks.flatMap(({ name: check, when, trial }) => {
    if (trial === undefined) return []
    const has = (file) => matchesAny([...(Array.isArray(when) ? when : []), ...trial.reads, ...trial.tests], file)
    const holds = (folder) => tracked.some((file) => file.startsWith(`${folder}/`))
    return [...records].filter(([test]) => matchesAny(trial.tests, test)).flatMap(([test, record]) =>
      [...record.looks.filter((file) => files.has(file) && !has(file)), ...record.lists.filter((folder) => holds(folder) && !has(`${folder}/a-new-file`)).map((folder) => `${folder}/`)].map((file) => ({ check, test, file, record })))
  })
}

/** Runs these test files as a suite of the gate does, so that each has a record; before the runs of others only where a gate waits for it. */
const measure = (root, tests) => spawnSync("node", ["scripts/heavy.mjs", "--kind", "suite", ...(belowGate() ? ["--train"] : []), "--", "node", "scripts/test-record.mjs", "run", ...tests], { cwd: root, stdio: "inherit" }).status ?? 1

/** The records of this tree after a look at the changed tests, or null when that look was red. */
async function measured(root, directory, any, changed, commitTree, since) {
  let here = await recordsHere(root, directory, any, commitTree, since)
  const list = path.join(root, "tests/known-failures.json")
  const never = new Map([...(existsSync(list) ? listedFiles(loadKnownFailures(list)) : [])].map((test) => [test, "it is in the list of known failures"]))
  const judge = () => unmeasured(changed, here.files, here.records, never, (record) => speaksForTree(record, here.tree, commitTree))
  let { missing, excused, keyless } = judge()
  const off = offReason(directory) ?? freshReason() ?? (process.env.TSL_VITEST_SERIAL === "1" ? "TSL_VITEST_SERIAL=1" : null)
  if (missing.length > 0 && off !== null) {
    excused.push(...missing.map((test) => [test, `no records are made now: ${off}`]))
    missing = []
  }
  if (missing.length > 0) {
    console.log(`check-gate-readers: no record yet of ${missing.join(", ")}: measured now`)
    const status = measure(root, missing)
    if (status !== 0) {
      console.error("check-gate-readers: a changed test is not green, so nobody can say what it reads")
      process.exitCode = status // that of a full disk too, which the gate knows
      return null
    }
    here = await recordsHere(root, directory, any, commitTree)
    ;({ missing, excused, keyless } = judge())
  }
  for (const [test, why] of excused) console.log(`check-gate-readers: NOT JUDGED: nobody can say what ${test} reads: ${why}`)
  for (const [test, why] of keyless) console.log(`check-gate-readers: ${test} can have no key, so it runs in every check; judged by what it read: ${why.length > 200 ? `${why.slice(0, 200)}…` : why}`)
  for (const test of missing) {
    console.error(`check-gate-readers: ${test} ran and left no record, so nobody can say what it reads: run the gate again`)
    process.exitCode = 1
  }
  return here
}

async function main(root, directory, args) {
  const trees = new Map()
  const commitTree = (commit) => {
    try {
      if (!trees.has(commit)) trees.set(commit, committed(root, commit))
    } catch {
      trees.set(commit, null) // not in this repository any more
    }
    return trees.get(commit)
  }
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { any: { type: "boolean" }, since: { type: "string", default: "0" } } })
  // With changed tests it would call one of them without a record that is older.
  if (!/^\d+(\.\d+)?$/.test(values.since) || (values.since !== "0" && positionals.length > 0)) throw new Error("--since is a time in milliseconds, and goes without test files")
  const here = await measured(root, directory, values.any === true, positionals, commitTree, Number(values.since))
  if (here === null) return
  const { files, records, tree } = here
  const owed = []
  /** Says it of a record that speaks for this tree, and keeps the others for the last line. */
  const isRed = (test, said, record = records.get(test)) => {
    if (speaksForTree(record, tree, commitTree)) {
      console.error(`check-gate-readers: ${test} ${said}`)
      return true
    }
    owed.push(test)
    console.log(`check-gate-readers: NOT JUDGED: in ${record.root} at ${record.commit} ${test} ${said}. The code there is not the code here: see the last line`)
    return false
  }
  const tracked = git(root, ["ls-files", "-z"]).split("\0").filter(Boolean)
  const byTest = new Map()
  for (const { file, tests } of leftOut(tracked, records)) for (const test of tests) byTest.set(test, [...(byTest.get(test) ?? []), file])
  const scenarios = scenariosLeftOut(tracked, records).filter(({ file, tests }) => tests.some((test) => isRed(test, `reads ${file}, and the gate does not run it when that changes. Name the file in the row \`features\`, or in RUNS_EVERY_TEST here when it runs every test alike`)))
  const readers = [...byTest].filter(([test, read]) => isRed(test, `reads ${read.slice(0, 3).join(", ")}${read.length > 3 ? ` and ${read.length - 3} more` : ""}, and the gate does not run it when they change. Name it in ${[...new Set(read.map(rowFor))].join(" and in ")}`))
  const lists = listers(files, records).filter(({ test, folders }) => isRed(test, `lists the test files of ${folders.join(", ")}, and no first check of the gate runs it when one of them changes. Name its rows that judge them in SOURCE_ROWS`))
  const sources = sourceListers(records).filter(({ test, folders }) => isRed(test, `lists the sources of ${folders.join(", ")}, and no first check of the gate runs it when a file is added there. Name it in the check \`source-readers\`, or its rows in SOURCE_ROWS`))
  const plan = planLeftOut(records).filter(({ test, file }) => isRed(test, `reads the task file ${file}, and scripts/plan-checks.mjs does not run it. Name it in PLAN_READERS`))
  const onTrial = CHECKS.flatMap(({ trial }) => trial?.tests ?? [])
  const kept = files.filter((file) => matchesAny(onTrial, file)).flatMap((file) => readRecords(directory, file).map((record) => [file, record]))
  const trial = trialLeftOut(tracked, kept).filter(({ check, test, file, record }) => isRed(test, `reads ${file}, and the list \`trial\` of the check ${check} does not name it`, record))
  const compared = `${records.size} of ${files.length} test files have a record that counts`
  const red = readers.length + scenarios.length + lists.length + sources.length + plan.length + trial.length
  if (red > 0) {
    console.error(`check-gate-readers: ${red} findings. The tables are in scripts/lib/gate-rules.mjs. Files without a rule there ask for every check; a test that something else stands for goes into NAMES_ONLY, LISTS_ELSEWHERE or LISTS_SOURCES_LATER of this script, with the reason (${compared}).`)
    process.exitCode = 1
  }
  if (owed.length > 0 || process.exitCode === undefined) console.log(lastLine(owed, compared))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const directory = recordDirectory()
  if (directory === null) console.log("check-gate-readers: nothing compared: there are no records here")
  else await main(path.resolve(import.meta.dirname, ".."), directory, process.argv.slice(2))
}
