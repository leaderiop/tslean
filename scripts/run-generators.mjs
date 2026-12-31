/**
 * Runs the generators that the changes since <base> (main) ask for, in the order of `MAKERS` (scripts/lib/gate-rules.mjs), and takes one place in the queue
 * of heavy runs for all of them (T-P6-670, PROTOCOL §9.2):
 *
 *   node scripts/run-generators.mjs [<base>]          those that take seconds: before the gate
 *   node scripts/run-generators.mjs --long [<base>]   those that take minutes: when a round is prepared, while the gate before it runs
 *   node scripts/run-generators.mjs --long --known [<base>]   runs nothing: is there a result of each of them for this tree? Names those without one, with exit code 1
 *
 * What counts as changed is asked again before each one, since one reads what another wrote. When none is asked for at the start, no place is taken.
 * One that moved nothing when all that it reads was the same does not run again (T-P6-718), here or in the gate; when that is so of all of them, no place is taken.
 * The first one that is red ends the command with its exit code. Nothing is committed: the caller reads what has moved.
 *
 * The long ones are check-steps that make files and compare them (T-P6-684), and the gate runs them anyway, beside its other checks. `--long` runs them before that at a
 * low weight, and gives way to a landing. A step that is green here is recorded, and the gate takes the record while no input of the step has changed. When a file is old, the
 * new one takes its place in the worktree (scripts/take-made.mjs) and the step runs once more: it is recorded only when its own run is equal to the file.
 * When nothing is left to commit then, `--long` goes on with `node scripts/gate.mjs --prepare`: that belongs to the preparation too (T-P6-794). scripts/gate-together.mjs asks `--known` before
 * its first gate, and refuses without these results.
 */
import "./lib/handed-over.mjs"
import { spawnSync } from "node:child_process"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { heldAdmission } from "./lib/check-slots.mjs"
import { asksFor, insideSlot, MAKERS } from "./lib/gate-rules.mjs"
import { ALL_GENERATORS } from "./lib/generators.mjs"
import { leftFiles } from "./lib/left-files.mjs"
import { madeAnswers, recorded } from "./lib/made-record.mjs"
import { hasRecord, recordDirectory } from "./lib/step-record.mjs"

const say = (text) => console.log(`run-generators: ${text}`)
function fail(code, message) {
  console.error(`run-generators: ${message}`)
  process.exit(code)
}

const long = process.argv[2] === "--long"
const asks = long && process.argv[3] === "--known"
const argv = process.argv.slice(asks ? 4 : long ? 3 : 2)
const makers = MAKERS.filter(({ step }) => (step !== undefined) === long)
if (argv.length > 1 || argv[0]?.startsWith("-")) fail(2, `usage: ${ALL_GENERATORS.join(" ")} [--long [--known]] [<base>]`)
const base = argv[0] ?? "main"

function git(...args) {
  const { status, stdout, stderr } = spawnSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 })
  if (status !== 0) fail(2, `git ${args[0]} failed: ${(stderr ?? "").trim()}`)
  return stdout
}
/** Ends as the command did, also when a signal ended it. */
function run([program, ...args], env = {}) {
  const { status, signal, error } = spawnSync(program, args, { stdio: "inherit", env: { ...process.env, ...env } })
  if (error !== undefined) fail(127, `cannot start "${program}": ${error.message}`)
  if (signal !== null) say(`${signal} ended ${[program, ...args].join(" ")}`)
  return status ?? 1
}

process.chdir(git("rev-parse", "--show-toplevel").trimEnd())
const from = git("merge-base", base, "HEAD").trimEnd()
const names = (...args) => git(...args, "-z").split("\0").filter(Boolean)
const changed = () => [...names("diff", "--name-only", "--no-renames", from), ...names("ls-files", "--others", "--exclude-standard")]

/** The end of `--long`: the check that the gate would have to run first, on what is committed. Below a place in the queue it cannot take one of its own. */
function prepare() {
  if (!long || heldAdmission() !== null) return 0
  if (names("status", "--porcelain").length > 0) {
    say("commit what has moved, and give the same command again: it goes on with what the gate would have to run first")
    return 0
  }
  return run([process.execPath, "scripts/gate.mjs", "--prepare"])
}

const first = changed()
if (asks) {
  const without = []
  for (const { step } of makers.filter((maker) => asksFor(maker, first))) {
    const file = path.resolve("scripts/check-steps", `${step}.mjs`)
    if (!hasRecord({ ...(await import(pathToFileURL(file).href)), file: path.basename(file), path: file }, { root: process.cwd() })) without.push(step)
  }
  if (without.length > 0 && recordDirectory() === null) fail(1, `no result of ${without.join(", ")} can be kept here, so no preparation helps: the records need HOME or XDG_CACHE_HOME with a whole path, and no GITHUB_ACTIONS`)
  if (without.length > 0) fail(1, `no result for this tree of ${without.join(", ")}`)
  process.exit(0)
}
if (!makers.some((maker) => asksFor(maker, first))) {
  say(`no ${long ? "long " : ""}generator is asked for by the ${first.length} files changed since ${from.slice(0, 9)}, so no place in the queue is taken`)
  process.exit(prepare())
}
const movesNothing = madeAnswers(process.cwd())
const isKnown = (maker) => !long && movesNothing(maker) !== undefined
const known = (maker) => say(`not run, it moved nothing when all that it reads was the same: ${insideSlot(maker.run).join(" ")}`)
// What moves nothing asks for no other one: when each has its answer, they all have.
const asked = makers.filter((maker) => asksFor(maker, first))
if (asked.every(isKnown)) {
  asked.forEach(known)
  say("green: no generator has to run, so no place in the queue is taken")
  process.exit(0)
}
// Without a place yet: the queue starts this script again, and knows it for a generator by its words.
if (heldAdmission() === null) process.exit(run([process.execPath, "scripts/heavy.mjs", "--kind", "suite", "--", ...ALL_GENERATORS, ...(long ? ["--long"] : []), ...argv]) || prepare())

const ran = []
for (const maker of makers) {
  if (!asksFor(maker, changed())) continue
  if (isKnown(maker)) {
    known(maker)
    continue
  }
  const command = long ? ["node", "scripts/run-check.mjs", "--step", "--kept", maker.step] : recorded(maker, true)
  const words = (long ? command : insideSlot(maker.run)).join(" ")
  say(`RUNS ${words}`)
  const startedAt = Date.now()
  let code = run(command, long ? { TSL_PARTIAL_OK: "1" } : {})
  const moved = long && code !== 0 ? leftFiles(process.cwd(), maker.step) : []
  if (moved.length > 0) code = run(["node", "scripts/take-made.mjs", maker.step]) || run(command, { TSL_PARTIAL_OK: "1" })
  const seconds = Math.round((Date.now() - startedAt) / 1000)
  if (code !== 0) fail(code, `RED: ${words} ended with exit code ${code} after ${seconds} s; the generators behind it did not run`)
  ran.push(`${words} (${seconds} s${moved.length > 0 ? `, MOVED ${moved.join(", ")}: read and commit` : ""})`)
}
say(`green: ${ran.length === 0 ? "no generator had to run" : ran.join(", ")}`)
const later = long ? [] : MAKERS.filter((maker) => maker.step !== undefined && asksFor(maker, changed()))
if (later.length > 0) say(`the gate makes and compares ${later.map(({ step }) => step).join(", ")} itself; to have that before: ${ALL_GENERATORS.join(" ")} --long`)
