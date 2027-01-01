/**
 * The net under the records, in parts (T-P6-749, PROTOCOL §9.2, scripts/lib/net.mjs). For the watcher of main, on a commit of main whose check was green: that check
 * has just written the records that are compared here.
 *
 *   node scripts/net.mjs                         runs the next part, about `BUDGET_MS` of test time, or all check-steps
 *   node scripts/net.mjs --state                 says how the net stands, and runs nothing
 *   node scripts/net.mjs --again <mix> <file>    runs the files that shared a process with <file> up to it, in one process, as in the part that wrote <mix>
 *
 * A part is `run-check.mjs --tests-only` with nothing kept and no shared work. A file that differs from its record runs once more alone in the same way; a record that is
 * wrong is reported with both values and dropped, and the reuse is off. A test that ran out of time under load and is green alone is no difference (scripts/lib/load-flakes.mjs).
 *
 * A landing that waits longer than 60 s ends a part in the same way (`yieldToLandings` in scripts/heavy.mjs), unless the part has been there for 30 minutes.
 *
 * To give way is not to start the next part: while a landing or a full check runs or waits there is none, but when something has waited for `LATE_MS`, or is open `FULL_MS` after the net was full (T-P6-817). Then the part goes into the heavy queue at once, as a run
 * that stands back: at a low weight, and beside the landings after 30 minutes there at the latest.
 *
 * It runs in a worktree of its own, beside the watcher of main, so no commit waits for it. When main gets a commit that needs a full check, the test files that run then end, no other begins, and what
 * was compared counts. A part that still waits in the queue ends at once; but one that is late keeps its place, or a day with many landings would leave it no turn. A commit of plan documents alone
 * (`isPlanDocument`) changes nothing: 90 of 100 commits come within 4 minutes of the one before, nearly all of them such ones.
 * When the check-steps were red and main then gets a commit, the second try can end before the red step runs again: the part ends with 3, the step stays open, and the next part reports it.
 *
 * Exit codes: 0 the net is full; 3 it is open, and the part was green, or gave way; 6 it is open, and no part started; 5 no result: nothing was compared, no record counts here, or the reuse is off; 1 red; 2 usage, or not a commit of main.
 * With `--state`: 0 full, 3 open, 4 it is late, and the next part starts beside a landing too.
 */
import { spawn, spawnSync } from "node:child_process"
import { randomInt } from "node:crypto"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { readRecords, recordDirectory, settingsOf, sharedPart, testFiles, worktree } from "./lib/test-record.mjs"
import { keysOf } from "./lib/declared-inputs.mjs"
import { landingIsHere } from "./lib/check-slots.mjs"
import { DUE_MS, FULL_MS, LATE_MS, MAX_WITHOUT_RECORD, mayBeListed, neighbours, nextPart, noteFull, readNet, stateOf, writeNet } from "./lib/net.mjs"
import { FRESH_TESTS, findRecord, isOfMain, listedFiles, offReason, withoutRecord } from "./lib/test-reuse.mjs"
import { isPlanDocument } from "./lib/plan-paths.mjs"
import { begunOf, doneOf, STOP } from "./lib/run-marks.mjs"
import { NO_ROOM } from "./lib/temporary-room.mjs"
import { fractions } from "../tests/support/random.ts"
import "./lib/handed-over.mjs"

const ROOT = path.resolve(import.meta.dirname, "..")
/** So many test files run at once in a part. */
const AT_ONCE = 4
/** Of the time that the files take alone. */
const BUDGET_MS = 20 * 60_000
const WATCH_MS = 2_000
const [FULL, RED, USAGE, OPEN, LATE, NO_PART] = [0, 1, 2, 3, 4, 6]
/** What `run-check.mjs` leaves out here is no step of the net: vitest and what judges the records after it. */
const NO_STEP = ["vitest", "gate-readers"]

const say = (line) => console.log(`net: ${line}`)
const fail = (code, line) => {
  console.error(`net: ${line}`)
  process.exit(code)
}
const hours = (ms) => (Number.isFinite(ms) ? `${(ms / 3_600_000).toFixed(1)} h` : "never")
const first = (files, most = 5) => `${files.slice(0, most).join(", ")}${files.length > most ? ` and ${files.length - most} more` : ""}`

/** The files whose record a check would use now, and those without one that could have one. */
async function filesNow(directory, now) {
  const tree = worktree(ROOT)
  const keyOf = keysOf(tree, sharedPart(ROOT), settingsOf(tree))
  const always = listedFiles(JSON.parse(readFileSync(path.join(ROOT, "tests/known-failures.json"), "utf8")))
  const found = [...(await testFiles(ROOT)).keys()].filter((file) => !always.has(file)).map((file) => [file, findRecord(directory, file, tree, keyOf, now)])
  return {
    inUse: found.filter(([, { record }]) => record !== undefined).map(([file]) => file),
    /** The variables of this shell are in every key: with others than those of the check, no record counts. */
    unknown: found.filter(([, { record, none }]) => record === undefined && none === undefined).map(([file, { known }]) => withoutRecord(directory, file, known, keyOf)),
    never: found.filter(([, { none }]) => none !== undefined).map(([file]) => file),
    all: found.length,
  }
}

const describe = ({ compared, open, without, listed, steps, oldest }, { inUse, never, all }) =>
  `${compared} of ${inUse.length} files compared within ${hours(FULL_MS)}, ${open.length} open${open.length > 0 ? ` (${first(open)})` : ""}; ${without.length} have no record of this tree and run in every check, and ${MAX_WITHOUT_RECORD} may; ${listed} run in every check until a comparison held, and ${mayBeListed(all)} may; ` +
  `the longest wait is ${hours(oldest)}; ${never.length} files can have no key, and run in every check; the check-steps ran ${Number.isFinite(steps) ? `${hours(steps)} ago` : "never"}`

const commitOf = (name) => spawnSync("git", ["rev-parse", name], { cwd: ROOT, encoding: "utf8" }).stdout.trim()
/** What this part is about. Main may have moved on since the watcher looked, so it is not asked of main. */
const HEAD = commitOf("HEAD")
const folder = mkdtempSync(path.join(os.tmpdir(), "tsl-net-"))
process.on("exit", () => rmSync(folder, { recursive: true, force: true }))
/** The newest main when it holds more than `base` and plan documents, else null. What git cannot compare counts as more. */
let looked = { main: HEAD, base: HEAD, code: false }
const newerThan = (base) => {
  const main = commitOf("main")
  if (main !== looked.main || base !== looked.base) {
    const { status, stdout } = spawnSync("git", ["diff", "--name-only", "--no-renames", "-z", base, main, "--"], { cwd: ROOT, encoding: "utf8" })
    looked = { main, base, code: main !== base && (status !== 0 || !stdout.split("\0").every((name) => name === "" || isPlanDocument(name))) }
  }
  return looked.code ? main : null
}
/** This file asks the part to give way. */
const stop = path.join(folder, "stop")

/** Runs `args` of run-check.mjs in the queue, with nothing kept: its exit code, or null when it was ended before a test or a step began. */
async function check(args, late) {
  const command = ["scripts/heavy.mjs", "--kind", "suite", "--", "node", "scripts/run-check.mjs", ...args]
  const child = spawn(process.execPath, command, { cwd: ROOT, stdio: "inherit", env: { ...process.env, TSL_CHECK_FRESH: "1", TSL_PARTIAL_OK: "1", TSL_CHECK_PROFILE: "ci", [STOP]: stop } })
  let ended = false
  let base = HEAD
  const watch = setInterval(() => {
    const main = existsSync(stop) ? null : newerThan(base)
    if (main === null) return
    ended = !existsSync(begunOf(stop))
    if (ended && late) {
      // Once it has begun, only a commit after this one ends it.
      ;[base, ended] = [main, false]
      say("main has a new commit: the part is late, and keeps its place in the queue")
      return
    }
    writeFileSync(stop, "")
    say(`main has a new commit: ${ended ? "the part has not begun, and ends" : "the part ends after what runs now"}`)
    if (ended) child.kill("SIGTERM")
  }, WATCH_MS)
  try {
    return await new Promise((resolve) => {
      child.on("error", () => resolve(127))
      child.on("exit", (status, signal) => resolve(ended ? null : (status ?? 128 + os.constants.signals[signal])))
    })
  } finally {
    clearInterval(watch)
  }
}

function again([mix, file, ...rest]) {
  if (file === undefined || rest.length > 0) fail(USAGE, "--again takes the file of a mix, and a test file in it")
  const files = neighbours(readFileSync(mix, "utf8"), file)
  if (files.length === 0) fail(USAGE, `${file} is not in ${mix}`)
  say(`${files.length} files in one process: ${files.join(" ")}`)
  const command = ["scripts/heavy.mjs", "--kind", "suite", "--", "npx", "vitest", "run", "--maxWorkers=1", ...files]
  process.exit(spawnSync(process.execPath, command, { cwd: ROOT, stdio: "inherit", env: { ...process.env, ...FRESH_TESTS, TSL_VITEST_WORKERS: "1", TSL_VITEST_SPAWN_WORKERS: "1" } }).status ?? RED)
}

const [mode, ...rest] = process.argv.slice(2)
if (mode === "--again") again(rest)
if ((mode !== undefined && mode !== "--state") || rest.length > 0) fail(USAGE, "usage: node scripts/net.mjs [--state | --again <mix> <file>]")

const directory = recordDirectory()
if (directory === null) fail(USAGE, "there are no records here")
if (!isOfMain(ROOT)) fail(USAGE, "this is no commit of main, and the net is for its records")
const off = offReason(directory)
if (off !== null) fail(NO_ROOM, `NO RESULT: the reuse is off, and every check runs everything. It was ${off}`)

const now = Date.now()
const files = await filesNow(directory, now)
/** No record of them counts here, so none was compared: every check has to run them. */
const notHere = [...files.unknown.map(({ file }) => file), ...files.never]
/** Notes since when a file is missed, and forgets those that are gone. */
const missed = (net) => {
  const known = new Set([...files.inUse, ...notHere])
  for (const file of files.inUse) net.files[file] ??= { since: now }
  for (const [file, { at }] of Object.entries(net.files)) if (!known.has(file) && !(now - at <= LATE_MS)) delete net.files[file]
}
/** Says how it stands, and notes when it is full. */
const conclude = () => {
  const at = Date.now()
  let state
  writeNet(directory, (net) => {
    state = stateOf(net, files, at)
    if (state.isFull) noteFull(net, notHere, at)
  })
  say(`${state.isFull ? "FULL" : "OPEN"}: ${describe(state, files)}`)
  // Not for the history of the watcher, which takes the lines that begin with `net:`.
  for (const { file, why, holds } of files.unknown) console.log(`  no record: ${file}: ${why}${holds ? " (holds the net open)" : ""}`)
  return state
}

const net = writeNet(directory, missed)
if (mode === "--state") {
  const { isFull, isLate } = conclude()
  if (isLate) say(`LATE: something waits for ${hours(LATE_MS)}, or is open ${hours(FULL_MS)} after the net was full. The next part starts beside a landing too`)
  process.exit(isLate ? LATE : isFull ? FULL : OPEN)
}

if (newerThan(HEAD) !== null) {
  conclude()
  say("no part: main has a newer commit")
  process.exit(NO_PART)
}
if (files.inUse.length === 0) {
  conclude()
  fail(NO_ROOM, `NO RESULT: no file has a record that counts here, so there is nothing to compare${files.unknown.length === 0 ? "" : `. Of the first one: ${files.unknown[0].why}`}`)
}
const late = stateOf(net, files, now).isLate
const beside = landingIsHere()
if (beside && !late) {
  conclude()
  say("no part: a landing or a full check runs or waits")
  process.exit(NO_PART)
}
if (beside) say(`LATE: something waits for ${hours(LATE_MS)}, or is open ${hours(FULL_MS)} after the net was full, so this part starts beside a landing, at a low weight`)

if (!(now - net.steps < DUE_MS)) {
  const { status, stdout } = spawnSync(process.execPath, ["scripts/run-check.mjs", "--list"], { cwd: ROOT, encoding: "utf8", env: { ...process.env, TSL_CHECK_PROFILE: "ci" } })
  const all = stdout.split("\n").filter((name) => name !== "" && !NO_STEP.includes(name))
  // A part that gave way has made some of them.
  const kept = net.done !== undefined && now - net.done.at < DUE_MS && net.done.at <= now ? net.done : { at: now, names: [] }
  const left = () => {
    const done = new Set([...kept.names, ...(existsSync(doneOf(stop)) ? readFileSync(doneOf(stop), "utf8").split("\n") : [])])
    return all.filter((name) => !done.has(name))
  }
  const steps = left()
  if (status !== 0 || all.length === 0) fail(RED, "run-check.mjs --list names no step")
  say(`a part: ${steps.length} of ${all.length} check-steps`)
  let code = steps.length === 0 ? 0 : await check(["--step", ...steps], late)
  if (code !== null && code !== 0 && code !== NO_ROOM) {
    say(`the check-steps were red (exit code ${code}); once more`)
    code = await check(["--step", ...left()], late)
  }
  if (code === NO_ROOM) fail(NO_ROOM, "NO RESULT: read above")
  if (code !== null && code !== 0) fail(RED, `RED: the check-steps with nothing kept, twice (exit code ${code})`)
  const open = left()
  writeNet(directory, (next) => (open.length > 0 ? (next.done = { at: kept.at, names: all.filter((name) => !open.includes(name)) }) : (Object.assign(next, { steps: kept.at }), delete next.done)))
  if (open.length > 0) say(`${all.length - open.length} of the ${all.length} check-steps were green; the next part goes on there`)
} else {
  const seed = randomInt(2 ** 31)
  const msOf = (file) => Math.max(...readRecords(directory, file).map(({ ms }) => ms ?? 0), 0)
  const part = nextPart(net, files.inUse, { now, draw: fractions(seed), budgetMs: BUDGET_MS, msOf, atOnce: beside ? AT_ONCE : 0 })
  if (part.length === 0) {
    const { isFull } = conclude()
    say("nothing is due")
    process.exit(isFull ? FULL : NO_PART)
  }
  say(`a part: ${part.length} files, drawn with the seed ${seed}: ${part.join(" ")}`)
  const code = await check(["--tests-only", ...part], late)
  const after = readNet(directory)
  const compared = part.filter((file) => after.files[file]?.at >= now)
  const left = part.filter((file) => !compared.includes(file))
  say(`${compared.length} of the ${part.length} files compared${left.length > 0 ? `; not compared: ${first(left, 20)}` : ""}`)
  if (code !== null && code !== 0 && code !== NO_ROOM) fail(RED, `RED: a part of the net (exit code ${code}). Read above; --again makes the files that shared a process run together`)
  if (compared.length === 0 && !existsSync(stop)) fail(NO_ROOM, "NO RESULT: 0 files were compared, so this part says nothing")
}
process.exit(conclude().isFull ? FULL : OPEN)
