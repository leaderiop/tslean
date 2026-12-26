#!/usr/bin/env node
/**
 * The recorded TSIR of the translator's tests (T-P6-363, D-33): the only writer of `packages/translate/test/recorded/`.
 * A test reads a recording through `packages/translate/test/support/recorded-tsir.ts` and never starts the front end.
 *
 *   node scripts/record-tsir.mjs                    make what is missing, drop what nobody asks for
 *   node scripts/record-tsir.mjs <test file> ...    run these test files, record what they ask for, and write their lists
 *   node scripts/record-tsir.mjs --all              make every recording again (after a change of the front end)
 *   node scripts/record-tsir.mjs --check            write nothing; exit 1 when a recording is stale, missing or unused
 *
 * `--jobs <n>` sets how many threads run the front end (default: 8, never more than the cores), `--directory <dir>` reads and writes
 * another directory of recordings (the test of `--check` plants its faults in a copy).
 *
 * A test file that is new here, or that asks for another program, goes through the second form once. After an edit of a
 * program the first form is enough: a list names a program by its tsconfig, not by its content.
 *
 * `--check` is what makes a recording as good as the front end: it runs the front end on every program again and compares
 * the texts. It runs in every full check (`tests/recorded-tsir-fresh.test.ts`) and before the merge of every change of
 * `packages/front`, `packages/tsir` or the TypeScript version. When it reports stale recordings, look at what changed in
 * them before `--all`: that is the change of the front end as the translator will see it.
 */
import { spawnSync } from "node:child_process"
import { existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { isDeepStrictEqual } from "node:util"
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads"
import { RECORDED_DIR, RECORD_COMMAND, REPO, askedKey, below, decodeRecording, packRecording, programInputs, recordingFile, recordingName, recordingText, requestsFile, testOfRequests, unpackRecording } from "../packages/translate/test/support/recorded-program.ts"

const SELF = fileURLToPath(import.meta.url)

/** The files TypeScript loaded for a program: those of the project, and whether any came from an installed package. */
const loadedFiles = ({ program, sourceFiles }) => ({
  own: sourceFiles.map((file) => file.fileName),
  installed: program.getSourceFileNames().some((name) => name.includes("/node_modules/") && !sourceFiles.some((file) => file.fileName === name) && !program.isSourceFileDefaultLibrary(program.getSourceFile(name))),
})

/** The name of a recording holds what `programInputs` found without TypeScript. A program that read more would keep its
 * name when that file is edited, and its recording would answer for a program it was not made from. */
function checkInputs(request, root, loaded) {
  const { files, packages } = request.files === undefined ? programInputs(request.tsconfig, root) : { files: new Map(Object.entries(request.files)), packages: [] }
  const unseen = loaded.own.filter((file) => !files.has(below(root, file) ?? file))
  if (unseen.length > 0) throw new Error(`${request.tsconfig}: TypeScript read ${unseen.join(", ")}, which programInputs (recorded-program.ts) does not find: teach it that form first`)
  if (request.files === undefined && loaded.installed && packages.length === 0) throw new Error(`${request.tsconfig}: TypeScript read an installed package that programInputs (recorded-program.ts) does not name: teach it that form first`)
}

/** Runs the front end on `request` and gives the text of its recording. Throws when the recording would not be faithful.
 * `home` is the repository, where a program without files of its own is found (another one in the test of this). */
export async function record(request, home = REPO) {
  const { ProjectErrors, extractProgram, extractTypeValid } = await import("../packages/front/src/extract.ts")
  const { ProjectRefusal, withProject } = await import("../packages/front/src/project.ts")
  const scratch = request.files === undefined ? undefined : mkdtempSync(path.join(os.tmpdir(), "record-tsir-"))
  try {
    const root = scratch === undefined ? home : path.join(scratch, "program")
    for (const [file, text] of Object.entries(request.files ?? {})) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
      writeFileSync(path.join(root, file), text)
    }
    let loaded
    const options = {
      repoRoot: root,
      ...(request.onlyModule === undefined ? {} : { onlyModule: request.onlyModule }),
      ...(request.keepReceiverMutation === undefined ? {} : { keepReceiverMutation: request.keepReceiverMutation }),
      onLoaded: (project) => void (loaded = loadedFiles(project)),
    }
    const answer = async (extract) => {
      try {
        return { result: await extract(request.tsconfig, options) }
      } catch (error) {
        if (!(error instanceof ProjectErrors)) throw error
        return { refused: error.errors }
      }
    }
    let recording = await answer(extractTypeValid)
    if (request.illTyped === true) {
      if (recording.refused === undefined) throw new Error(`${request.tsconfig} is asked for as ill-typed, and TypeScript accepts it: drop \`illTyped\``)
      recording = await answer(extractProgram)
    }
    if (loaded === undefined) {
      // A refused project stops before `onLoaded`: open it once more for what it read. One the loader cannot open read nothing.
      try {
        loaded = withProject({ tsconfig: request.tsconfig, repoRoot: root }, loadedFiles)
      } catch (error) {
        if (!(error instanceof ProjectRefusal)) throw error
      }
    }
    if (loaded !== undefined) checkInputs(request, root, loaded)
    const text = recordingText(request, recording)
    // The document stands for the front end's own objects in a test, so nothing may be lost on the way.
    if (!isDeepStrictEqual(decodeRecording(text), { request, recording })) throw new Error(`${request.tsconfig}: the recording does not read back as what the front end gave`)
    return text
  } finally {
    if (scratch !== undefined) rmSync(scratch, { recursive: true, force: true })
  }
}

if (!isMainThread && workerData?.recordTsir === true) {
  parentPort.on("message", async ({ id, request }) => {
    try {
      parentPort.postMessage({ id, text: await record(request) })
    } catch (error) {
      parentPort.postMessage({ id, error: error instanceof Error ? (error.stack ?? error.message) : String(error) })
    }
  })
}

/** `record` of every request, in `jobs` threads that each take the next one when they are done. */
async function recordAll(requests, jobs) {
  const answers = new Array(requests.length)
  let next = 0
  const lane = () =>
    new Promise((resolve, reject) => {
      const worker = new Worker(SELF, { workerData: { recordTsir: true } })
      const give = () => {
        if (next >= requests.length) return void worker.terminate().then(resolve, reject)
        const id = next++
        worker.postMessage({ id, request: requests[id] })
      }
      worker.on("message", ({ id, ...answer }) => {
        answers[id] = answer
        give()
      })
      worker.on("error", reject)
      give()
    })
  await Promise.all(Array.from({ length: Math.min(jobs, requests.length) }, lane))
  return answers
}

const readList = (directory, file) => JSON.parse(readFileSync(path.join(directory, file), "utf8"))
/** Does the test file still read recordings? */
const reads = (test) => existsSync(path.join(REPO, test)) && /\brecordings\(\s*import\.meta\.url\s*\)/.test(readFileSync(path.join(REPO, test), "utf8"))

/** What the lists ask for, and what the directory holds: `wanted` by recording name, with the tests that ask. */
export function survey(directory) {
  const wanted = new Map()
  const deadLists = []
  const broken = []
  const want = (name, test, request) => {
    const row = wanted.get(name) ?? { tests: [], request }
    row.tests.push(test)
    row.request ??= request
    wanted.set(name, row)
  }
  for (const file of globSync("requests/**/*.json", { cwd: directory }).sort()) {
    const test = testOfRequests(file)
    if (!reads(test)) {
      deadLists.push(file)
      continue
    }
    for (const entry of readList(directory, file)) {
      if ("recording" in entry) want(entry.recording, test, undefined)
      else {
        try {
          want(recordingName(entry), test, entry)
        } catch (error) {
          broken.push(`${test} asks for ${entry.tsconfig}: ${error.message}. Bring its list up to date with\n    ${RECORD_COMMAND} ${test}`)
        }
      }
    }
  }
  const present = existsSync(directory) ? readdirSync(directory).filter((file) => file !== "requests").sort() : []
  const unused = present.filter((file) => !wanted.has(file.replace(/\.json\.gz$/, "")) || !file.endsWith(".json.gz"))
  const missing = [...wanted].filter(([name]) => !present.includes(recordingFile(name))).map(([name, row]) => ({ name, ...row }))
  return { wanted, unused, missing, deadLists, broken }
}

const readText = (directory, name) => unpackRecording(readFileSync(path.join(directory, recordingFile(name))))
const inDirectory = (directory, file) => path.relative(REPO, path.join(directory, file))

/** The path of the first place where two JSON values differ, with both. */
function firstDifference(a, b, at = "") {
  if (Object.is(a, b)) return undefined
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return `${at || "."}: ${short(a)} is now ${short(b)}`
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const found = firstDifference(a[key], b[key], `${at}.${key}`)
    if (found !== undefined) return found
  }
  return undefined
}
const short = (value) => {
  const text = JSON.stringify(value) ?? "absent"
  return text.length > 160 ? `${text.slice(0, 160)}…` : text
}

/** Everything wrong with the recordings of `directory`, each with the command that puts it right. Runs the front end on
 * every program that is asked for. */
export async function check(directory = path.join(REPO, RECORDED_DIR), jobs = defaultJobs()) {
  const { wanted, unused, missing, deadLists, broken } = survey(directory)
  const problems = [
    ...broken,
    ...missing.map(({ name, tests, request }) =>
      request === undefined
        ? `missing recording ${recordingFile(name)} of a program that ${tests.join(", ")} writes itself. Make it with\n    ${RECORD_COMMAND} ${tests[0]}`
        : `missing recording of ${request.tsconfig} for ${tests.join(", ")} (the program is new or was edited). Make it with\n    ${RECORD_COMMAND}`,
    ),
    ...unused.map((file) => `unused recording ${inDirectory(directory, file)}: no test asks for it. Drop it with\n    ${RECORD_COMMAND}`),
    ...deadLists.map((file) => `unused list ${inDirectory(directory, file)}: ${testOfRequests(file)} reads no recording. Drop it with\n    ${RECORD_COMMAND}`),
  ]
  const held = []
  for (const [name, { tests, request }] of wanted) {
    if (missing.some((row) => row.name === name)) continue
    try {
      const text = readText(directory, name)
      const own = JSON.parse(text).request
      // The document names its own request: it is the one that is asked for, or the file was put under a wrong name.
      if (recordingName(own) !== name || (request !== undefined && !isDeepStrictEqual(own, request))) throw new Error("it is the recording of another program")
      held.push({ name, tests, request: own, text })
    } catch (error) {
      problems.push(`stale recording ${inDirectory(directory, recordingFile(name))} for ${tests.join(", ")}: ${error.message}. Make it again with\n    ${RECORD_COMMAND} --all`)
    }
  }
  const answers = await recordAll(held.map((row) => row.request), jobs)
  held.forEach(({ name, tests, request, text }, i) => {
    const answer = answers[i]
    if (answer.error !== undefined) problems.push(`${request.tsconfig} for ${tests.join(", ")} cannot be recorded any more: ${answer.error}`)
    else if (answer.text !== text) problems.push(`stale recording ${inDirectory(directory, recordingFile(name))} of ${request.tsconfig} for ${tests.join(", ")}: the front end now gives another document, first at ${firstDifference(JSON.parse(text), JSON.parse(answer.text)) ?? "the order of its keys"}. Make it again with\n    ${RECORD_COMMAND} --all`)
  })
  return { problems, recordings: held.length }
}

const defaultJobs = () => Math.max(1, Math.min(8, os.availableParallelism()))

/** Writes the recordings of `requests` (name → request). A text that did not change keeps its file. */
async function write(directory, requests, jobs) {
  const rows = [...requests]
  const answers = await recordAll(rows.map(([, request]) => request), jobs)
  let written = 0
  const failures = []
  mkdirSync(directory, { recursive: true })
  rows.forEach(([name, request], i) => {
    const { text, error } = answers[i]
    if (error !== undefined) return void failures.push(`${request.tsconfig}: ${error}`)
    const file = path.join(directory, recordingFile(name))
    let old
    try {
      old = existsSync(file) ? readText(directory, name) : undefined
    } catch {
      // damaged: written again
    }
    if (old === text) return
    writeFileSync(file, packRecording(text))
    written++
  })
  return { written, failures }
}

/** Drops what nobody asks for. */
function prune(directory) {
  const { unused, deadLists } = survey(directory)
  for (const file of [...unused, ...deadLists]) rmSync(path.join(directory, file), { recursive: true })
  return unused.length + deadLists.length
}

/** A test stops at its first missing recording, so each run finds the next program of each test. No test has this many. */
const ROUNDS = 30

/** Runs the test files until they find every recording they ask for, making those that are missing, and writes their lists. */
async function recordTests(directory, tests, jobs) {
  const scratch = mkdtempSync(path.join(os.tmpdir(), "record-tsir-run-"))
  try {
    for (let round = 0; ; round++) {
      if (round === ROUNDS) return [`the tests ask for new programs in every one of ${ROUNDS} runs: a program that differs from run to run has no recording`]
      const collect = path.join(scratch, String(round))
      mkdirSync(collect)
      const run = spawnSync(process.execPath, [path.join(REPO, "node_modules/vitest/vitest.mjs"), "run", "--maxWorkers=4", ...tests], { cwd: REPO, encoding: "utf8", env: { ...process.env, TSL_RECORD_TSIR: collect }, maxBuffer: 1 << 28 })
      const requests = new Map(globSync("*.request.json", { cwd: collect }).map((file) => [file.replace(/\.request\.json$/, ""), JSON.parse(readFileSync(path.join(collect, file), "utf8"))]))
      if (requests.size > 0) {
        const { written, failures } = await write(directory, requests, jobs)
        console.log(`record-tsir: made ${written} recording(s)`)
        if (failures.length > 0) return failures
        continue
      }
      const log = path.join(collect, "asked.jsonl")
      const rows = existsSync(log) ? readFileSync(log, "utf8").trimEnd().split("\n").map((line) => JSON.parse(line)) : []
      // A list is what a whole green run asked for: after a red one the old entries stay, they may be behind the failure.
      if (run.status !== 0) console.error(`${run.stdout}${run.stderr}`)
      for (const test of tests) {
        const file = path.join(directory, requestsFile(test))
        const entries = new Map(rows.filter((row) => row.test === test).map((row) => [askedKey(row.entry), row.entry]))
        if (run.status !== 0 && existsSync(file)) for (const entry of readList(directory, requestsFile(test))) entries.set(askedKey(entry), entry)
        mkdirSync(path.dirname(file), { recursive: true })
        writeFileSync(file, `[\n${[...entries].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, entry]) => `  ${JSON.stringify(entry)}`).join(",\n")}\n]\n`)
        console.log(`record-tsir: ${test} asks for ${entries.size} program(s)`)
      }
      return run.status === 0 ? [] : [`the recordings are made, but the tests are red (exit ${run.status}, output above)`]
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

async function main(argv) {
  const value = (flag) => (argv.includes(flag) ? argv.splice(argv.indexOf(flag), 2)[1] : undefined)
  const directory = path.resolve(value("--directory") ?? path.join(REPO, RECORDED_DIR))
  const jobs = Number(value("--jobs") ?? defaultJobs())
  const flags = argv.filter((arg) => arg.startsWith("--"))
  const tests = argv.filter((arg) => !arg.startsWith("--")).map((file) => below(REPO, path.resolve(file)) ?? file)
  if (!Number.isInteger(jobs) || jobs < 1 || flags.length > 1 || (flags.length === 1 && !["--all", "--check"].includes(flags[0])) || (flags.length > 0 && tests.length > 0)) {
    console.error(`usage: ${RECORD_COMMAND} [<test file> ... | --all | --check] [--jobs <n>] [--directory <dir>]`)
    return 2
  }
  const started = performance.now()
  const seconds = () => `${((performance.now() - started) / 1000).toFixed(1)} s, ${jobs} jobs`
  if (flags[0] === "--check") {
    const { problems, recordings } = await check(directory, jobs)
    for (const problem of problems) console.error(`record-tsir --check: ${problem}`)
    console.log(`record-tsir --check: ${problems.length === 0 ? `${recordings} recording(s) are what the front end gives` : `${problems.length} problem(s)`} (${seconds()})`)
    return problems.length === 0 ? 0 : 1
  }
  const strangers = tests.filter((test) => !reads(test))
  if (strangers.length > 0) {
    console.error(`record-tsir: ${strangers.join(", ")}: no such test file, or it does not call recordings(import.meta.url)`)
    return 2
  }
  let failures = tests.length > 0 ? await recordTests(directory, tests, jobs) : []
  let written = 0
  if (tests.length === 0) {
    const { wanted, missing, broken } = survey(directory)
    const rows = flags[0] === "--all" ? [...wanted].map(([name, row]) => ({ name, ...row })) : missing
    const requests = new Map()
    failures = [...broken]
    for (const { name, tests: askers, request } of rows) {
      const file = path.join(directory, recordingFile(name))
      if (request !== undefined) requests.set(name, request)
      else if (existsSync(file)) requests.set(name, JSON.parse(readText(directory, name)).request)
      else failures.push(`the program of ${recordingFile(name)} is written by ${askers.join(", ")}: ${RECORD_COMMAND} ${askers[0]}`)
    }
    const done = await write(directory, requests, jobs)
    written = done.written
    failures.push(...done.failures)
  }
  const dropped = prune(directory)
  for (const failure of failures) console.error(`record-tsir: ${failure}`)
  console.log(`record-tsir: ${tests.length === 0 ? `${written} recording(s) written, ` : ""}${dropped} dropped (${seconds()})`)
  return failures.length === 0 ? 0 : 1
}

if (isMainThread && import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = await main(process.argv.slice(2))
