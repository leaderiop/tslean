/**
 * The records of what each test file reads (T-P6-374; the rules are in scripts/lib/test-record.mjs), and the runs that use them
 * (T-P6-375; scripts/lib/test-reuse.mjs).
 *
 *   node scripts/test-record.mjs run [--fresh] [--stage first|second] [--fill] [--project=stress|!stress] <file or folder…>
 *       Runs test files as `npx vitest run` does, but not those that were green with exactly the inputs they have now, here or
 *       in another worktree. The output says for each file whether it ran, or from which commit its result is.
 *       `--look` runs nothing: it ends as the run would when each file has a record that counts, and else with 3 (T-P6-850).
 *       `--stage first` runs only the cheap files and names how many it leaves; `--stage second` runs all but what that one ran green on this tree (scripts/lib/first-stage.mjs).
 *       `--fill`: the first stage also takes dear files, the shortest first, while that makes it at most 3 minutes longer.
 *   node scripts/test-record.mjs on
 *       Turns the reuse on again after a run without reuse found a wrong record, and drops all records.
 *   node scripts/test-record.mjs measure [--jobs N] [--all] [file…]
 *       Runs each test file alone and keeps the list of what it read. Without a file: every one whose key is not that of
 *       its record. Needs a built `.lake` and a clean worktree nobody edits. An hour or more for all; start it through
 *       `node scripts/heavy.mjs --kind suite -- node scripts/test-record.mjs measure`. Exit code 1 when a file was red.
 *   node scripts/test-record.mjs keys
 *       Makes the key of every test file and says how many would be reused now, how many have none and why, and the time.
 *   node scripts/test-record.mjs shadow <from> <to> --log <file>
 *       The shadow report of one check: what a check of commit <to> after a green one of <from> could have skipped, and
 *       whether each of those files was green in the log of the check. One that was not runs again alone when the worktree is at
 *       <to>, and the report names it with that result. Exit code 1 when a file is red again, or did not run again.
 *   node scripts/test-record.mjs replay <from>..<to> [--log <file>] [--logs <folder>]
 *       The same for each merge of main in the range ("<id>: regenerate both trackers (done)"), with the times of the log. A
 *       folder holds the logs of the sentinel, `<9 digits of the commit>.log`, and its `history`: every red check in it is judged too.
 *   node scripts/test-record.mjs prove [--jobs N] [--edits <file.json>] [file…]
 *       Looks for an input the keys miss: runs each test file in a view of the worktree where every committed file that is
 *       not on its list is spoiled, and every folder it did not list has one file more. Red means that the list misses
 *       something. `--edits` gives `[{ file, from, to }]`: these files get that change of one line instead of the spoiling.
 *
 *   node scripts/test-record.mjs edits <number> > <file.json>
 *       That many changes of one line for `prove`, always the same ones for a commit: 45 % in sources, 25 % in fixtures, 20 % in
 *       Lean files and 10 % in settings (fewer when there are not so many), each in another file.
 *
 * A test file runs with a temporary folder in that of this process. Name one in the worktree, as every check does
 * (`TMPDIR=$PWD/.tmp`): a program written there finds the installed packages.
 *
 * Every command takes `--records <folder>` in place of `~/.cache/tslean/test-record`, and `--json <file>` for its full result.
 */
import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { parseArgs } from "node:util"
import { DECLARED, keysOf, measureFile, SPOILED, startViews } from "./lib/declared-inputs.mjs"
import { endWith } from "./lib/end-of-output.mjs"
import { isFirst, keepFirst, readFirst, STAGES, standOf } from "./lib/first-stage.mjs"
import { fitting, redBefore } from "./lib/red-before.mjs"
import { loadKnownFailures } from "./lib/known-failures.mjs"
import "./lib/memory-limit.mjs"
import { freshReason } from "./lib/step-record.mjs"
import { withoutTools } from "./lib/required-tools.mjs"
import { buildTracer, commitOf, committed, dropRecord, git, judge, keepRedOutput, readCheckLog, readRecord, recordDirectory, runAlone, settingsOf, sharedPart, testFiles, withScratch, worktree, writeRecord } from "./lib/test-record.mjs"
import { eachOf, findRecord, listedFiles, resultsOf, startReuse, turnOn, withInputs } from "./lib/test-reuse.mjs"

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { all: { type: "boolean" }, stage: { type: "string" }, fill: { type: "boolean" }, fresh: { type: "boolean" }, look: { type: "boolean" }, project: { type: "string" }, edits: { type: "string" }, jobs: { type: "string" }, json: { type: "string" }, log: { type: "string" }, logs: { type: "string" }, records: { type: "string" } },
})
const [command, ...rest] = positionals
const root = process.cwd()
const directory = values.records ?? recordDirectory()
if (directory === null && command !== "run") {
  console.log("test-record: no records on GitHub Actions and under TSL_CHECK_PROFILE=local")
  await endWith(0)
}
const noTools = directory === null ? null : withoutTools()
if (noTools !== null) {
  console.error(`test-record: ${noTools}`)
  await endWith(2)
}
const jobs = Number(values.jobs ?? process.env.TSL_VITEST_WORKERS ?? 4)
if (!Number.isInteger(jobs) || jobs < 1) throw new Error("--jobs must be an integer from 1")

const share = (part, whole) => (whole === 0 ? "0 %" : `${((100 * part) / whole).toFixed(1)} %`)
const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`
const total = (rows) => rows.reduce((sum, { ms }) => sum + ms, 0)
const groupOf = (file) => (file.startsWith("packages/") ? file.split("/").slice(0, 2).join("/") : file.split("/")[0])

const chosen = (files) => {
  for (const file of rest) if (!files.has(file)) throw new Error(`${file} is not a test file of vitest.config.ts`)
  return rest.length === 0 ? [...files.keys()] : rest
}

function loadRecords(files, now = Date.now()) {
  const records = new Map()
  for (const file of files) {
    const record = readRecord(directory, file, now)
    if (record !== null) records.set(file, record)
  }
  return records
}

const finish = (result, code) => {
  if (values.json !== undefined) writeFileSync(values.json, `${JSON.stringify(result, null, 1)}\n`)
  process.exitCode = code
}

async function measureAll() {
  const texts = settingsOf(worktree(root))
  const files = await testFiles(root)
  const shared = sharedPart(root)
  const tracer = buildTracer(directory)
  const tree = worktree(root)
  const keyOf = keysOf(tree, shared)
  const fresh = (file) => findRecord(directory, file, tree, keyOf).record !== undefined
  const todo = chosen(files).filter((file) => values.all === true || rest.length > 0 || !fresh(file))
  console.log(`test-record: ${todo.length} of ${files.size} test files to measure, ${jobs} at a time`)
  const red = []
  let views = null
  const firstRed = (run) => console.log(`  first try of ${run.file} red after ${seconds(run.ms)} with the date moved ahead, ${keepRedOutput(directory, { ...run, commit: commitOf(root), loads: [os.loadavg()[0]] })}; a second try follows`)
  const measuring = withScratch(root, () => eachOf(todo, jobs, async (file) => {
    const since = Date.now()
    const record = await measureFile({ root, file, settings: files.get(file), shared, texts, tracer, firstRed, views: () => (views ??= startViews(root, directory)) })
    if (record.red !== undefined) {
      dropRecord(directory, file)
      red.push(record)
      const kept = keepRedOutput(directory, { file, commit: commitOf(root), startedAt: since, ms: Date.now() - since, loads: [os.loadavg()[0]], output: record.output, ending: record.ending })
      console.log(`  RED   ${file} ${seconds(record.ms)}, ${kept}\n${record.red.split("\n").slice(-25).join("\n")}`)
      return
    }
    writeRecord(directory, withInputs(record, keyOf))
    console.log(`  ${record.none === null ? "key  " : "none "} ${file} ${seconds(record.ms)}, ${record.looks.length} paths, ${record.lists.length} folders${record.waited?.ms >= 1000 ? `, held ${seconds(record.waited.ms)} before removals and moves` : ""}${record.none === null ? "" : `: ${record.none}`}${record.harmed === undefined ? "" : `, no record: ${record.harmed}`}`)
  }))
  await measuring.finally(() => views?.remove())
  console.log(`test-record: ${todo.length - red.length} measured, ${red.length} red (no record)`)
  finish({ red }, red.length === 0 ? 0 : 1)
}

async function keys() {
  const startedAt = Date.now()
  const files = await testFiles(root)
  const tree = worktree(root)
  const keyOf = keysOf(tree, sharedPart(root))
  const rows = [...files.keys()].map((file) => {
    const { record, none, known } = findRecord(directory, file, tree, keyOf)
    return { file, ms: known?.ms ?? 0, why: record !== undefined ? null : known === undefined ? "no record" : none ?? "changed" }
  })
  const time = Date.now() - startedAt
  const reasons = Map.groupBy(rows, ({ why }) => why ?? "would be reused")
  for (const [why, of] of [...reasons].sort((a, b) => b[1].length - a[1].length)) console.log(`  ${of.length} files, ${seconds(total(of))}: ${why}`)
  console.log(`test-record: the keys of ${files.size} test files took ${seconds(time)}`)
  finish({ time, rows }, 0)
}

function show(name, { skipped, ran, wrong }) {
  const all = total(skipped) + total(ran)
  console.log(`${name}: ${skipped.length} of ${skipped.length + ran.length} files would be skipped, ${share(total(skipped), all)} of the test time; ${wrong.length} wrong`)
  for (const { file } of wrong) console.log(`  WRONG SKIP ${file}`)
}

/** A test file of `tests/known-failures.json` is red in every check. It is never skipped: only a green run leaves a record. */
async function shadow() {
  const [from, to] = rest
  if (to === undefined || values.log === undefined) throw new Error("shadow <from> <to> --log <file>")
  const run = readCheckLog(readFileSync(values.log, "utf8"))
  if (run.size === 0) throw new Error(`${values.log} names no test file: the check did not reach vitest`)
  const result = judge(committed(root, from), committed(root, to), loadRecords(run.keys()), run)
  show(`${from}..${to}`, result)
  // Red without a change that explains it: the load, or a test that is not steady. Only the same commit can tell.
  const here = git(root, ["rev-parse", "HEAD"]) === git(root, ["rev-parse", `${to}^{commit}`]) && git(root, ["status", "--porcelain", "--untracked-files=no"]) === ""
  const files = here && result.wrong.length > 0 ? await testFiles(root) : new Map()
  for (const each of result.wrong) {
    each.again = files.has(each.file) ? (await runAlone({ root, file: each.file, settings: files.get(each.file), clock: false })).green : null
    console.log(`  ${each.file}: ${each.again === null ? `not run again; check out ${to} here and ask again` : each.again ? "green again alone at its commit: no change made it red" : "RED AGAIN ALONE: a wrong skip"}`)
  }
  finish(result, result.wrong.every(({ again }) => again === true) ? 0 : 1)
}

function replay() {
  const [from, to] = (rest[0] ?? "").split("..")
  if (!to || (values.log === undefined) === (values.logs === undefined)) throw new Error("replay <from>..<to> --log <file> | --logs <folder>")
  const trees = new Map()
  const treeOf = (commit) => {
    if (!trees.has(commit)) trees.set(commit, committed(root, commit))
    return trees.get(commit)
  }
  const rows = []
  const add = (name, before, after, run) => {
    const result = judge(treeOf(before), treeOf(after), loadRecords(run.keys()), run)
    show(name, result)
    rows.push({ name, before, after, ...result })
  }
  if (values.log !== undefined) {
    const run = readCheckLog(readFileSync(values.log, "utf8"))
    // Only the times count here: these merges had no check of their own.
    for (const each of run.values()) each.red = false
    const merges = git(root, ["log", "--reverse", "--first-parent", "--format=%H %s", `${from}..${to}`]).split("\n").map((line) => /^(\w+) (T-[\w-]+): regenerate both trackers \(done\)/.exec(line)).filter((match) => match !== null)
    let before = git(root, ["rev-parse", from]).trimEnd()
    for (const [, commit, id] of merges) {
      add(id, before, commit, run)
      before = commit
    }
  } else {
    let green = null
    for (const line of readFileSync(path.join(values.logs, "history"), "utf8").split("\n")) {
      const [, short, exit] = /full (\w+) exit (\d+)$/.exec(line) ?? []
      if (short === undefined) continue
      const log = path.join(values.logs, `${short}.log`)
      const run = existsSync(log) ? readCheckLog(readFileSync(log, "utf8")) : new Map()
      if (green !== null && run.size > 0) add(`${short} (exit ${exit}) after ${green}`, green, short, run)
      else if (exit !== "0") console.log(`${short} (exit ${exit}): no test file ran`)
      if (exit === "0") green = short
    }
  }
  const groups = Map.groupBy(rows.flatMap(({ skipped, ran }) => [...skipped.map((row) => ({ ...row, skip: true })), ...ran.map((row) => ({ ...row, skip: false }))]), ({ file }) => groupOf(file))
  for (const [group, of] of [...groups].sort(([a], [b]) => (a < b ? -1 : 1))) console.log(`  ${group}: ${share(total(of.filter(({ skip }) => skip)), total(of))} of the test time skipped`)
  const skipped = total(rows.flatMap((row) => row.skipped))
  const wrong = rows.flatMap((row) => row.wrong.map(({ file }) => ({ name: row.name, file })))
  console.log(`test-record: ${rows.length} checks, ${share(skipped, skipped + total(rows.flatMap((row) => row.ran)))} of the test time skipped, ${wrong.length} wrong skips`)
  finish({ rows, wrong }, wrong.length === 0 ? 0 : 1)
}

/** The view of the worktree one test file runs in: every file but those on its list is spoiled. Written over it by an overlay file system. */
async function prove() {
  const files = await testFiles(root)
  const tree = worktree(root)
  const keyOf = keysOf(tree, sharedPart(root))
  const looked = new Map(chosen(files).map((file) => [file, findRecord(directory, file, tree, keyOf)]))
  const records = new Map([...looked].flatMap(([file, { record }]) => (record === undefined ? [] : [[file, record]])))
  const stale = [...looked].filter(([, { record, none, known }]) => record === undefined && none === undefined && known !== undefined && known.none === null).map(([file]) => file)
  if (stale.length > 0) throw new Error(`${stale.length} records are not of this tree (${stale[0]}): measure first`)
  const edits = new Map((values.edits === undefined ? [] : JSON.parse(readFileSync(values.edits, "utf8"))).map((edit) => [edit.file, edit]))
  const tracked = git(root, ["ls-files", "-z"]).split("\0").filter((file) => file !== "")
  const textOf = (file) => {
    const edit = edits.get(file)
    if (edit === undefined) return SPOILED
    const text = readFileSync(path.join(root, file), "utf8")
    if (text.split(edit.from).length !== 2) throw new Error(`${file}: the text to change is not there once`)
    return text.replace(edit.from, () => edit.to)
  }
  const views = startViews(root, directory, textOf)
  const results = []
  const todo = [...records.keys()]
  console.log(`test-record: ${todo.length} test files to prove, ${jobs} at a time`)
  try {
    await eachOf(todo, jobs, async (file) => {
      // Of a declared file the declaration counts, also where it says that git is no input.
      const declared = Object.hasOwn(DECLARED, file) ? DECLARED[file] : null
      const { wrap, known, spoiled, whole, remove } = views.view(file, records.get(file), { alone: declared !== null && (declared.reads !== undefined || declared.waives.some((reason) => reason.startsWith("asks git"))) })
      const run = await runAlone({ root, file, settings: files.get(file), wrap, clock: false })
      const kept = whole()
      remove()
      const same = kept && run.green && JSON.stringify(run.counts) === JSON.stringify(records.get(file).counts)
      const applied = [...edits.keys()].filter((name) => !known.has(name)).length
      results.push({ file, same, ms: run.ms, applied, spoiled, output: same ? undefined : run.output.slice(-4000) })
      console.log(`  ${same ? "same" : "MISSED"} ${file} ${seconds(run.ms)}, ${spoiled} files spoiled`)
      if (!same) console.log(run.output.split("\n").slice(-40).join("\n"))
    })
  } finally {
    views.remove()
  }
  const missed = results.filter(({ same }) => !same)
  console.log(`test-record: ${results.length} test files with everything else spoiled, ${missed.length} not the same; ${results.reduce((sum, { applied }) => sum + applied, 0)} skips of a listed edit proved`)
  finish({ results }, missed.length === 0 ? 0 : 1)
}

/** The kinds of files an edit is made in, their part of the whole, and what is changed on the first line that has it. */
const FLIPS = [["===", "!=="], ["!==", "==="], ["&&", "||"], ["||", "&&"], ["true", "false"], ["false", "true"], ["==", "!="], [" + ", " - "], [" < ", " <= "], [" > ", " >= "]]
const EDITED = [
  { part: 0.1, is: (file) => /(?:^|\/)(?:package\.json|tsconfig[\w.-]*\.json|lakefile\.toml|lake-manifest\.json|lean-toolchain|\.gitignore)$|^[\w.-]+\.(?:mjs|ts|json|yaml)$|^\.github\/.*\.yml$|^spec\/.*\.yaml$/.test(file) && !file.includes("fixtures/") },
  { part: 0.25, is: (file) => /(?:^|\/)fixtures\/.*\.(?:ts|json|lean)$/.test(file) },
  { part: 0.2, is: (file) => /^(?:lean|proof)\/.*\.lean$/.test(file) },
  { part: 0.45, is: (file) => /^(?:packages\/[^/]+\/src|scripts)\/.*\.(?:ts|mjs)$/.test(file) && !file.includes("scripts/lib/test-record") },
]

/** One changed line of `text`, or null. The choice follows from the name of the file. */
function editOf(file, text) {
  const lines = text.split("\n")
  const code = lines.filter((line) => line.length < 400 && !/^\s*(?:\/\/|\/?\*|--|\/-|#|$)/.test(line) && lines.indexOf(line) === lines.lastIndexOf(line) && text.split(line).length === 2)
  const change = (line) => {
    const flip = FLIPS.find(([from]) => line.includes(from))
    if (flip !== undefined) return line.replace(flip[0], flip[1])
    if (/\d/.test(line)) return line.replace(/\d/, (digit) => String((Number(digit) + 1) % 10))
    return /"[^"]+"/.test(line) ? line.replace(/"([^"]+)"/, '"$1x"') : null
  }
  const found = code.filter((line) => change(line) !== null)
  const line = found[Number.parseInt(digest(file).slice(0, 8), 16) % found.length]
  return line === undefined ? null : { file, from: line, to: change(line) }
}

const digest = (text) => createHash("sha256").update(text).digest("hex")

function edits() {
  const count = Number(rest[0])
  if (!Number.isInteger(count) || count < 1) throw new Error("edits <number>")
  const files = git(root, ["ls-files", "-z"]).split("\0").filter((file) => file !== "").sort((a, b) => (digest(a) < digest(b) ? -1 : 1))
  const chosenEdits = []
  for (const [index, { part, is }] of EDITED.entries()) {
    const wanted = index === EDITED.length - 1 ? count - chosenEdits.length : Math.round(count * part)
    const made = []
    for (const file of files) {
      if (made.length === wanted) break
      const edit = is(file) ? editOf(file, readFileSync(path.join(root, file), "utf8")) : null
      if (edit !== null) made.push(edit)
    }
    chosenEdits.push(...made)
  }
  console.log(JSON.stringify(chosenEdits, null, 1))
}

/** How `run --look` ends when a test file has to run: nothing ran then. scripts/heavy.mjs asks so while it waits for a place (T-P6-850). */
const HAS_TO_RUN = 3

/** `npx vitest run` over what the arguments name, without the files that have a current record. */
async function run() {
  const names = rest.map((name) => path.relative(root, path.resolve(root, name)))
  const { project, stage } = values
  if (stage !== undefined && !STAGES.includes(stage)) throw new Error(`--stage is ${STAGES.join(" or ")}`)
  const select = (file, of) => names.some((name) => file === name || file.startsWith(`${name}/`)) && (project === undefined || (project.startsWith("!") ? of !== project.slice(1) : of === project))
  const files = [...(await testFiles(root))].filter(([file, settings]) => select(file, settings.project)).map(([file]) => file)
  // Each name counts: a name that is spelt wrong must not look green.
  const empty = names.filter((name) => !files.some((file) => file === name || file.startsWith(`${name}/`)))
  if (files.length === 0 || empty.length > 0) {
    console.error(`test-record: no test file in ${empty.join(" ") || "no argument"}`)
    process.exitCode = 1
    return
  }
  const isFresh = values.fresh ? "--fresh" : freshReason()
  // Nothing says what is dear then, or every file has to run in one vitest: the second stage does it.
  if (stage === "first" && (directory === null || isFresh !== null)) return console.log("test-record: nothing ran: without the records of this machine the second stage runs every file")
  const place = mkdtempSync(path.join(os.tmpdir(), "tsl-test-run-"))
  const interrupt = new AbortController()
  const stop = (signal) => process.once(signal, () => {
    interrupt.abort()
    rmSync(place, { recursive: true, force: true })
    process.kill(process.pid, signal)
  })
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) stop(signal)
  try {
    const list = path.join(root, "tests/known-failures.json")
    const stand = stage === undefined || isFresh !== null ? null : standOf(root)
    const earlier = stage === undefined ? undefined : readFirst(root, names, stand)
    /** How long a file took. With records of its own (other-node.mjs) it is new there, and dear all the same. */
    const usual = (file) => [directory, recordDirectory()].flatMap((dir) => (dir === null ? [] : [readRecord(dir, file)?.ms])).find((ms) => ms > 0)
    const dear = values.fill ? files.map((file) => ({ file, ms: usual(file), times: 1 })).filter(({ file, ms }) => !isFirst(file, ms, earlier?.red)) : []
    const filled = fitting(dear.map((each) => ({ ...each, last: -each.ms })), jobs)
    const suspects = stage === undefined ? { files: new Map(), problem: null } : redBefore(root)
    if (suspects.problem !== null && values.look !== true) console.log(`test-record: of the files that were red in the long checks of the last days: ${suspects.problem}`)
    const reuse = await startReuse({ root, directory, jobs, select, likely: suspects.files, look: values.look === true, before: earlier?.green, only: stage === "first" ? (file, ms) => filled.has(file) || isFirst(file, Number.isFinite(ms) ? ms : usual(file), earlier.red) : undefined, always: existsSync(list) ? listedFiles(loadKnownFailures(list)) : new Set(), fresh: isFresh, signal: interrupt.signal })
    if (reuse === null) return void (process.exitCode = HAS_TO_RUN)
    // Without records nothing says what is dear, and the second stage runs every file.
    const left = reuse.vitest ?? (stage === "first" ? [] : files)
    let code = 0
    let ended = 0 // vitest itself
    let results = new Map()
    if (left.length > 0) {
      const report = path.join(place, "report.json")
      const child = spawn("npx", ["vitest", "run", "--reporter=default", `--reporter=${path.join(import.meta.dirname, "lib/live-reporter.mjs")}`, "--reporter=json", `--outputFile.json=${report}`, ...left], { cwd: root, stdio: "inherit", env: { ...process.env, ...reuse.env } })
      code = await new Promise((resolve, reject) => child.on("error", reject).on("exit", (status) => resolve(status ?? 1)))
      ended = code
      results = existsSync(report) ? resultsOf(JSON.parse(readFileSync(report, "utf8")), root) : null
    }
    const problems = await reuse.settle(results, { red: code !== 0 })
    for (const problem of problems) {
      console.error(`test-record: ${problem}`)
      code ||= 1
    }
    if (stage === "first" && reuse.vitest !== null) {
      // With an error outside the tests, or a dead worker, vitest ends red and calls each file green: then none of its files has a result.
      const ofVitest = ended === 0 ? [...(results ?? [])].filter(([, { green }]) => green).map(([file, { counts }]) => [file, counts]) : []
      const green = problems.every((problem) => / is red: /.test(problem)) ? [...reuse.reused, ...reuse.alone, ...ofVitest] : []
      const without = new Set([...green.map(([file]) => file), ...reuse.later])
      keepFirst(root, names, stand, green, files.filter((file) => !without.has(file)))
    }
    if (code === 0) {
      const counts = [...reuse.reused.values(), ...reuse.alone.values(), ...[...results.values()].map((each) => each.counts)]
      const sum = (state) => counts.reduce((all, each) => all + (each[state] ?? 0), 0)
      const [passed, skipped] = [sum("passed"), sum("skipped")]
      // The lines of vitest, for all of it: `greenCounts` of scripts/lib/suite-record.mjs reads the last ones.
      console.log(`\n Test Files  ${counts.length} passed (${counts.length})\n      Tests  ${passed} passed${skipped > 0 ? ` | ${skipped} skipped` : ""} (${passed + skipped})`)
      console.log(`test-record: ${reuse.reused.size} of the files reused, not run`)
    }
    process.exitCode = code
  } finally {
    rmSync(place, { recursive: true, force: true })
  }
}

function on() {
  turnOn(directory)
  console.log("test-record: the reuse is on again, without any record")
}

const commands = { run, on, measure: measureAll, keys, shadow, replay, prove, edits }
if (!Object.hasOwn(commands, command)) {
  console.error("usage: node scripts/test-record.mjs run|on|measure|keys|shadow|replay|prove|edits … (see the head of the file)")
  await endWith(2)
}
await commands[command]()
