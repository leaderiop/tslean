/**
 * The marks of the stores of kept results (T-P6-589). A run that does its work again says so on disk before the work starts, with a
 * MARK on the kept result of the same inputs. A result counts only when the run that made it began after every mark on it. So:
 *
 * - the end of the run does not matter. A run that is red, throws, leaves no report or is killed leaves its mark, and nobody has to clean up;
 * - the run takes its own mark away when it was green and gave what is kept. The kept result then counts as before, with its age;
 * - the mark names its run, and no other run takes it away. A green run that began before the mark leaves a result that does not count,
 *   a run that begins later leaves one that does.
 *
 * The mark is placed at the smallest unit, so an ended run ends only the results of what it was working on. A mark is an empty file: its
 * name says all, so there is no half of one. Each store has a folder of marks, which holds few: those of what runs now, and of red and
 * ended runs until `KEEP_MS`. Then one mark on `ALL` takes their place, since some stores keep a result for as long as it is used. Code from before the marks reads none: the text of this file is in the keys of every store.
 */
import { createHash, randomBytes } from "node:crypto"
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"

const KEEP_MS = 14 * 24 * 3_600_000

/** In the place of a result: the mark is on every result of the store. */
const ALL = "all"

const sha256 = (data) => createHash("sha256").update(data).digest("hex")

/** The text of this module, for the keys of the stores. */
export const marksScript = () => sha256(readFileSync(import.meta.filename))

/** A name for a run that places marks. */
export const newRun = () => `${process.pid}-${randomBytes(6).toString("hex")}`

const namesIn = (marks) => {
  try {
    return readdirSync(marks)
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return []
    throw error
  }
}

const partsOf = (name) => {
  const [result, at, run] = name.split(".")
  return { result, at: Number(at), run }
}

/** Puts one mark on everything up to the last of the marks that are older than `KEEP_MS`, in their place. */
function dropOld(marks, run, now) {
  const old = namesIn(marks).filter((each) => now - partsOf(each).at > KEEP_MS)
  if (!old.some((each) => partsOf(each).result !== ALL)) return
  const last = `${ALL}.${Math.max(...old.map((each) => partsOf(each).at))}.${run}`
  writeFileSync(path.join(marks, last), "")
  for (const each of old) if (each !== last) rmSync(path.join(marks, each), { force: true })
}

/** Marks the kept result `name`: from now on nothing counts that began up to `at`. Throws when it cannot. */
export function mark(marks, name, run, at = Date.now()) {
  mkdirSync(marks, { recursive: true })
  dropOld(marks, run, at)
  writeFileSync(path.join(marks, `${sha256(name)}.${at}.${run}`), "")
}

/** Takes the marks of `run` on `name` away. */
export function unmark(marks, name, run) {
  const result = sha256(name)
  for (const each of namesIn(marks)) if (partsOf(each).result === result && partsOf(each).run === run) rmSync(path.join(marks, each), { force: true })
}

/** Does a result under `name` count whose run began at `startedAt`? */
export function counts(marks, name, startedAt) {
  const result = sha256(name)
  return Number.isFinite(startedAt) && namesIn(marks).map(partsOf).every((each) => (each.result !== result && each.result !== ALL) || startedAt > each.at)
}

const taken = { steps: 0, suites: 0, "test files": 0 }

/** Counts a kept result where it is taken in the place of a run. */
export const noteTaken = (kind) => (taken[kind] += 1)

/** What this process has taken from kept results: `{ steps, suites, "test files" }`. */
export const takenResults = () => ({ ...taken })
