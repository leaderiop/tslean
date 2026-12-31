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
 * `--jobs <n>` sets how many threads run the front end (default: 8, or 3 at a low `CPUWeight`; never more than the cores), `--directory <dir>` reads and writes
 * another directory of recordings (the test of `--check` plants its faults in a copy).
 *
 * A test file that is new here, or that asks for another program, goes through the second form once. After an edit of a
 * program the first form is enough: a list names a program by its tsconfig, not by its content.
 *
 * `--check` is what makes a recording as good as the front end: it runs the front end on every program again and compares
 * the texts. It runs in every full check (`tests/recorded-tsir-fresh-*.test.ts`, one share each) and before the merge of every change of
 * `packages/front`, `packages/tsir` or the TypeScript version. The command keeps one TypeScript process for many programs
 * (`scripts/lib/kept-typescript.mjs`), and the full check starts one for each, so it also compares the two ways. When it reports stale recordings, look at what changed in
 * them before `--all`: that is the change of the front end as the translator will see it.
 */
import "./lib/memory-limit.mjs"
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads"
import { RECORDED_DIR, RECORD_COMMAND, REPO, askedKey, below, decodeRecording, packRecording, packageHolding, programInputs, recordingFile, recordingName, recordingText, requestsFile, testOfRequests, unpackRecording } from "../packages/translate/test/support/recorded-program.ts"
import { atLowWeight } from "./lib/check-slots.mjs"
import { onKept, shareKeys } from "./lib/kept-typescript.mjs"
import { writeProgram } from "./lib/written-program.mjs"

const SELF = fileURLToPath(import.meta.url)

/** The files TypeScript loaded for a program, without those of its own library. */
export const loadedFiles = ({ program }) => program.getSourceFileNames().filter((name) => program.getSourceFileMetadata(name)?.isDefaultLibrary !== true)

/** The name of a recording holds what `programInputs` found without TypeScript. A program that read more would keep its
 * name when that is edited, and its recording would answer for a program it was not made from. So each file TypeScript
 * loaded is one of the program's, or of a package that is named with its version. */
function checkInputs(request, root, loaded) {
  const { files, packages } = programInputs(request.tsconfig, root)
  const own = new Set(request.files === undefined ? files.keys() : Object.keys(request.files))
  const unseen = loaded.filter((file) => !own.has(below(root, file)) && !packages.includes(packageHolding(file)))
  if (unseen.length > 0) throw new Error(`${request.tsconfig}: TypeScript read ${unseen.map((file) => `${file}${packageHolding(file) === undefined ? "" : ` of ${packageHolding(file)}`}`).join(", ")}, which programInputs (recorded-program.ts) does not find: teach it that form first`)
}

/** Where temporary files go when TMPDIR is no {@link emptyPlace}. */
export const TEMP_ROOTS = ["/tmp", "/var/tmp", "/dev/shm"]

/** The first of the temporary directories `candidates` for the programs that are not in the repository. TypeScript looks for
 * packages and for a `package.json` in every directory above a file, and TMPDIR may be in a checkout: a program that finds
 * one there is another program. */
export function emptyPlace(...candidates) {
  const found = (dir) => ["node_modules", "package.json"].some((name) => existsSync(path.join(dir, name))) || (dir !== path.dirname(dir) && found(path.dirname(dir)))
  const place = candidates.filter((dir) => existsSync(dir)).map((dir) => realpathSync(dir)).find((dir) => !found(dir))
  if (place === undefined) throw new Error(`each of ${candidates.join(", ")} has a node_modules or a package.json in it or above it, and a program recorded there would read it: set TMPDIR to a directory without`)
  return place
}

/** Runs the front end on `request` and gives the text of its recording. Throws when the recording would not be faithful.
 * `home` is the repository, where a program without files of its own is found (another one in the test of this). */
export async function record(request, home = REPO) {
  const { ProjectErrors, extractProgram, extractTypeValid } = await import("../packages/front/src/extract.ts")
  const { ProjectRefusal, withProject } = await import("../packages/front/src/project.ts")
  const scratch = request.files === undefined ? undefined : mkdtempSync(path.join(emptyPlace(os.tmpdir(), ...TEMP_ROOTS), "record-tsir-"))
  try {
    const root = scratch === undefined ? home : path.join(scratch, "program")
    if (scratch !== undefined) writeProgram(request, root)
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
      // A refused project stops before `onLoaded`: open it once more for what it read. One the loader gives nothing of is
      // refused for the file it names.
      try {
        loaded = withProject({ tsconfig: request.tsconfig, repoRoot: root }, loadedFiles)
      } catch (error) {
        if (!(error instanceof ProjectRefusal)) throw error
        loaded = [path.join(root, error.refusal.span.file)]
      }
    }
    checkInputs(request, root, loaded)
    return recordingText(request, recording, { root, repository: scratch === undefined ? root : REPO })
  } finally {
    if (scratch !== undefined) rmSync(scratch, { recursive: true, force: true })
  }
}

/** `record`, with the program opened in the TypeScript process that this thread keeps for `key`. A process that was ended meanwhile, by
 * hand or because the memory ran out, is no answer: the program is recorded again in a process of its own, and `restarted` says why. `home` as in `record`. */
export async function recordKept(request, key, home = REPO) {
  const tsapi = await import("../packages/front/src/tsapi.ts")
  try {
    return { text: await onKept(tsapi, key, () => record(request, home)) }
  } catch (error) {
    if (key === undefined || !(error instanceof tsapi.CheckerEndedError)) throw error
    return { text: await record(request, home), restarted: String(error.cause ?? error) }
  }
}

if (!isMainThread && workerData?.recordTsir === true) {
  parentPort.on("message", async ({ id, request, key }) => {
    try {
      parentPort.postMessage({ id, ...(await recordKept(request, key)) })
    } catch (error) {
      parentPort.postMessage({ id, error: error instanceof Error ? (error.stack ?? error.message) : String(error) })
    }
  })
}

/** `record` of every request, in `jobs` threads that each take the next one when they are done. With `keep` a thread keeps its TypeScript
 * process for the next program with the same key, and the programs of one key come one after the other. One with files of its own has
 * a root of its own, so it shares with none. `thread` is the script of a thread (another one in the test of this).
 * @param {readonly any[]} requests @param {number} jobs @param {{ readonly keep?: boolean, readonly thread?: string }} [options] */
export async function recordAll(requests, jobs, { keep = false, thread = SELF } = {}) {
  const answers = new Array(requests.length)
  const keys = keep ? shareKeys(await import("../packages/front/src/tsapi.ts"), REPO, requests.filter(({ files }) => files === undefined).map(({ tsconfig }) => tsconfig)) : new Map()
  const rows = requests.map((request, id) => ({ id, request, key: request.files === undefined ? keys.get(request.tsconfig) : undefined, tries: 0 }))
  if (keep) rows.sort((a, b) => ((a.key ?? "") < (b.key ?? "") ? -1 : (a.key ?? "") > (b.key ?? "") ? 1 : a.id - b.id))
  const restarted = ({ request }, why) => console.error(`record-tsir: ${request.tsconfig}: ${why}. It is recorded again in a new process`)
  const lane = () =>
    new Promise((resolve) => {
      let row
      const start = () => {
        const worker = new Worker(thread, { workerData: { recordTsir: true } })
        const give = (again) => {
          row = again ?? rows.shift()
          if (row === undefined) return void worker.terminate().then(resolve)
          worker.postMessage({ id: row.id, request: row.request, key: row.key })
        }
        worker.on("message", ({ id, ...answer }) => {
          if (answer.restarted !== undefined) restarted(row, `its TypeScript process ended (${answer.restarted})`)
          answers[id] = answer
          give()
        })
        // The thread itself is gone, for example because it ran out of memory. Its program is tried once more, alone in its process.
        worker.on("error", (error) => {
          if (row.tries++ > 0) {
            answers[row.id] = { error: error instanceof Error ? (error.stack ?? error.message) : String(error) }
            row = undefined
          } else {
            restarted(row, `its thread ended (${error?.message ?? error})`)
            row.key = undefined
          }
          start()(row)
        })
        return give
      }
      start()()
    })
  await Promise.all(Array.from({ length: Math.min(jobs, requests.length) }, lane))
  return answers
}

const readList = (directory, file) => JSON.parse(readFileSync(path.join(directory, file), "utf8"))
/** Does the test file still read recordings? */
const reads = (test) => existsSync(path.join(REPO, test)) && /\brecordings\(\s*import\.meta\.url\s*\)/.test(readFileSync(path.join(REPO, test), "utf8"))

/** The share, 1 to `of`, that an entry of a list falls on: by the path of its tsconfig, which an edit of the program does not change. */
export const shareOf = (entry, of) => 1 + (createHash("sha256").update(entry.tsconfig ?? entry.recording).digest().readUInt32BE() % of)

/** What the lists ask for, those of `only` or all, and what the directory holds: `wanted` by recording name, with the
 * tests that ask. With a `share` (`{ number, of }`) only the programs that fall on it, and no other one is looked at: what is
 * `unused` is then not known, and empty. */
export function survey(directory, only, share) {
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
    if (only !== undefined && !only.includes(test)) continue
    if (!reads(test)) {
      deadLists.push(file)
      continue
    }
    for (const entry of readList(directory, file)) {
      if (share !== undefined && shareOf(entry, share.of) !== share.number) continue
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
  if (share !== undefined) {
    const missing = [...wanted].filter(([name]) => !existsSync(path.join(directory, recordingFile(name)))).map(([name, row]) => ({ name, ...row }))
    return { wanted, unused: [], missing, deadLists, broken }
  }
  const present = existsSync(directory) ? readdirSync(directory).filter((file) => file !== "requests").sort() : []
  const unused = present.filter((file) => !wanted.has(file.replace(/\.json\.gz$/, "")) || !file.endsWith(".json.gz"))
  const missing = [...wanted].filter(([name]) => !present.includes(recordingFile(name))).map(([name, row]) => ({ name, ...row }))
  return { wanted, unused, missing, deadLists, broken }
}

const readText = (directory, name) => unpackRecording(readFileSync(path.join(directory, recordingFile(name))))
/** The text of the recording `name` with its request. Throws when it cannot be read, or is that of another program. */
function readRecording(directory, name) {
  const text = readText(directory, name)
  const { request } = decodeRecording(text)
  // The name is made of the whole request, so equal names are equal requests.
  if (recordingName(request) !== name) throw new Error("it is the recording of another program")
  return { text, request }
}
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
 * every program that is asked for, or on those of one `share` (see `survey`).
 * Each program has a TypeScript process of its own, unless `keep` is set: the full check calls this without it.
 * @param {string} [directory] @param {number} [jobs] @param {{ readonly number: number, readonly of: number }} [share] @param {{ readonly keep?: boolean, readonly thread?: string }} [options] */
export async function check(directory = path.join(REPO, RECORDED_DIR), jobs = defaultJobs(), share, options = {}) {
  const { wanted, unused, missing, deadLists, broken } = survey(directory, undefined, share)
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
    // Only the test that writes a program knows it when its recording does not tell.
    const again = `Make it again with\n    ${RECORD_COMMAND} ${request === undefined ? tests[0] : "--all"}`
    try {
      const { text, request: own } = readRecording(directory, name)
      held.push({ name, tests, request: own, text, again })
    } catch (error) {
      problems.push(`stale recording ${inDirectory(directory, recordingFile(name))} for ${tests.join(", ")}: ${error.message}. ${again}`)
    }
  }
  const answers = await recordAll(held.map((row) => row.request), jobs, options)
  held.forEach(({ name, tests, request, text, again }, i) => {
    const answer = answers[i]
    if (answer.error !== undefined) problems.push(`${request.tsconfig} for ${tests.join(", ")} cannot be recorded any more: ${answer.error}. When that is put right:\n    ${RECORD_COMMAND} ${tests[0]}`)
    else if (answer.text !== text) problems.push(`stale recording ${inDirectory(directory, recordingFile(name))} of ${request.tsconfig} for ${tests.join(", ")}: the front end now gives another document, first at ${firstDifference(JSON.parse(text), JSON.parse(answer.text)) ?? "the order of its keys"}. Make it again with\n    ${RECORD_COMMAND} --all`)
  })
  return { problems, recordings: held.length }
}

/** At low weight the run is to give way to others, so it takes less memory too. */
const defaultJobs = () => Math.max(1, Math.min(atLowWeight() ? 3 : 8, os.availableParallelism()))

/** Writes the recordings of `requests` (name → request). A text that did not change keeps its file. */
async function write(directory, requests, jobs) {
  const rows = [...requests]
  const answers = await recordAll(rows.map(([, request]) => request), jobs, { keep: true })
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
  const listOf = (test) => (existsSync(path.join(directory, requestsFile(test))) ? readList(directory, requestsFile(test)) : [])
  // A recording that cannot be read is made again like a missing one.
  for (const [name] of survey(directory, tests).wanted) {
    try {
      readRecording(directory, name)
    } catch {
      rmSync(path.join(directory, recordingFile(name)), { force: true })
    }
  }
  try {
    for (let round = 0; ; round++) {
      if (round === ROUNDS) return [`the tests ask for new programs in every one of ${ROUNDS} runs: a program that differs from run to run has no recording`]
      const collect = path.join(scratch, String(round))
      mkdirSync(collect)
      const run = spawnSync(process.execPath, [path.join(REPO, "node_modules/vitest/vitest.mjs"), "run", "--maxWorkers=4", "--cache=false", ...tests], { cwd: REPO, encoding: "utf8", env: { ...process.env, TSL_RECORD_TSIR: collect, TSL_RECORD_TSIR_DIRECTORY: directory }, maxBuffer: 1 << 28 })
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
        if (run.status !== 0) for (const entry of listOf(test)) entries.set(askedKey(entry), entry)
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
    const { problems, recordings } = await check(directory, jobs, undefined, { keep: true })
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
      try {
        requests.set(name, request ?? readRecording(directory, name).request)
      } catch {
        failures.push(`the program of ${recordingFile(name)} is written by ${askers.join(", ")}: ${RECORD_COMMAND} ${askers[0]}`)
      }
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
