/**
 * What the net under the records has compared, and when (T-P6-749). The net is: every test file whose record is in use runs once in `FULL_MS` with nothing kept
 * and no shared work (`FRESH_TESTS` of test-reuse.mjs), and gives what its record says. A file counts from the run that compared it. A new record alone does not
 * count: the run that made it may have used what was kept. The time belongs to the file and not to its record: when a file changes, its new record keeps the time
 * of the last comparison, and is compared itself when the file is due again.
 *
 * `scripts/net.mjs` runs the net in parts. When it has not been full for `LATE_MS`, the next check of a commit of main is the complete one.
 */
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"

const HOUR = 3_600_000
/** A file that was compared so long ago is in the next parts. */
export const DUE_MS = 23 * HOUR
/** The net is full when no comparison is older. */
export const FULL_MS = 30 * HOUR
/** So long after the net was full, the check of main compares everything; and a file that waits so long goes before that check. */
export const LATE_MS = 36 * HOUR
/** A complete check that found no records to compare leaves the net open. The checks after it reuse for so long, and write the records. */
export const AGAIN_MS = 6 * HOUR
/**
 * So many files may have no usable record while the net is full. Such a file runs in every check (`noteFull`), so it has nothing to compare; but were there many, the records would save little and nobody
 * would see why. The number is the most that the net counted on 2026-12-31 (T-P6-791): raise it only with the reason that the net gives for each file.
 */
export const MAX_WITHOUT_RECORD = 46
const KEPT_MIXES = 100

const place = (directory) => path.join(directory, "net.json")
const isTime = (value) => value === undefined || Number.isFinite(value)

/** `{ files: { <file>: { at?, since?, wrong?, runs? } }, steps?, full?, tried? }`: `at` is the last comparison, `since` when the file was first missed, `wrong` when its record was wrong, until one of it held, and `runs` when the net had none of it (`noteFull`). What cannot be read is empty: then it is all compared again. */
export function readNet(directory) {
  try {
    const net = JSON.parse(readFileSync(place(directory), "utf8"))
    const times = [net.steps, net.full, net.tried, ...Object.values(net.files).flatMap(({ at, since, wrong, runs }) => [at, since, wrong, runs])]
    if (times.every(isTime)) return net
  } catch {
    // none yet, or damaged
  }
  return { files: {} }
}

/**
 * Two at once can lose the notes of one of them: these files are compared once more.
 *
 * @param {string} directory @param {(net: any) => unknown} change
 */
export function writeNet(directory, change) {
  const net = readNet(directory)
  change(net)
  mkdirSync(directory, { recursive: true })
  const next = `${place(directory)}.${process.pid}`
  writeFileSync(next, JSON.stringify(net))
  renameSync(next, place(directory))
  return net
}

export const noteCompared = (directory, files, at) =>
  writeNet(directory, (net) => {
    for (const file of files) net.files[file] = { at }
  })

/** The record of `file` was wrong and is gone. Without this note it would only be a file without a record, which holds nothing open. */
export const noteWrong = (directory, file, now) =>
  writeNet(directory, (net) => {
    const { runs } = net.files[file] ?? {}
    net.files[file] = { since: now, wrong: now, ...(runs === undefined ? {} : { runs }) }
  })

/**
 * Notes in `net` that it is full, and in the same step `without`, the files that it had no usable record of: no check of any worktree reuses a record of such a file (`mustRun`) until a comparison
 * of one held (`noteCompared`). A record can count in one worktree and not in that of the net: the file that `pnpm install` leaves in node_modules differs between them (T-P6-791). While the net is
 * not full nothing has to be noted: the complete check comes.
 */
export function noteFull(net, without, now) {
  net.full = now
  for (const file of without) net.files[file] = { ...net.files[file], runs: now }
}
/** The files that every check has to run, whatever is on record. When net.json cannot be read there are none, and the net is open. */
export const mustRun = (directory) => new Set(Object.entries(readNet(directory).files).filter(([, { runs }]) => runs !== undefined).map(([file]) => file))

const age = (at, now) => (at !== undefined && now >= at ? now - at : Infinity)

/**
 * How the net stands for the files `inUse`, whose records a check would use now. `unknown` are those without a record of this tree that could have one (`withoutRecord` in
 * ./test-reuse.mjs). They run in every check, since the note that the net is full names them (`noteFull`), so they do not keep it open (T-P6-791), unless something is wrong with the record that they had: `holds`, or a note of `noteWrong`.
 * More than `MAX_WITHOUT_RECORD` of the others, `without`, keep it open too. `open` has the files and "the check-steps" that nobody compared within `FULL_MS`; `oldest` is the longest wait, of a file that was never compared since it was first missed.
 *
 * @param {any} net @param {{ inUse: string[], unknown?: { file: string, why: string, holds: boolean }[] }} files @param {number} now
 */
export function stateOf(net, { inUse, unknown = [] }, now) {
  const ageOf = (file) => age(net.files[file]?.at, now)
  const waits = (file) => Math.min(ageOf(file), age(net.files[file]?.since, now))
  const steps = age(net.steps, now)
  const held = unknown.filter(({ file, holds }) => holds || net.files[file]?.wrong !== undefined)
  const without = unknown.filter((each) => !held.includes(each))
  const open = [...inUse.filter((file) => ageOf(file) > FULL_MS), ...held.map(({ file }) => file)]
  const waiting = inUse.map(waits).filter(Number.isFinite)
  return {
    compared: inUse.filter((file) => ageOf(file) <= FULL_MS).length,
    open,
    without,
    steps,
    oldest: Math.max(0, ...waiting),
    isFull: inUse.length > 0 && open.length === 0 && without.length <= MAX_WITHOUT_RECORD && steps <= FULL_MS,
    isLate: waiting.some((ms) => ms >= LATE_MS) || (Number.isFinite(steps) && steps >= LATE_MS),
  }
}

/** Must the next check of main compare everything? */
export function isOverdue(directory, now) {
  const { full, tried } = readNet(directory)
  return age(full, now) >= LATE_MS && age(tried, now) >= AGAIN_MS
}

/** The files of the next part, about `budgetMs` of test time and at least one: first those that hold the net open, the longest wait first, then by `draw`, numbers from 0 to 1, among those that are due, so that others meet each day.
 *
 * With `atOnce` the part stands beside a landing and can be asked to stop at any time. Then it is what is late, the longest wait first, and no more than begins at once, so that each of
 * these files is compared: vitest has an order of its own, and runs the files of `features/` after all others, one at a time (`groupOrder` in vitest.config.ts). */
export function nextPart(net, inUse, { now, draw, budgetMs, msOf, atOnce = 0 }) {
  const ageOf = (file) => age(net.files[file]?.at, now)
  const waits = (file) => Math.min(ageOf(file), age(net.files[file]?.since, now))
  const drawn = new Map([...inUse].sort().map((file) => [file, draw()]))
  const late = inUse.filter((file) => ageOf(file) > FULL_MS).sort((a, b) => waits(b) - waits(a) || drawn.get(a) - drawn.get(b))
  // One that every check runs until it is compared costs the most while it waits.
  const runs = (file) => (net.files[file]?.runs === undefined ? 1 : 0)
  const due = inUse.filter((file) => (ageOf(file) >= DUE_MS || runs(file) === 0) && ageOf(file) <= FULL_MS).sort((a, b) => runs(a) - runs(b) || drawn.get(a) - drawn.get(b))
  if (atOnce > 0) {
    const isAlone = (file) => file.startsWith("features/")
    const longest = late.filter((file) => waits(file) >= LATE_MS)
    if (longest.length > 0) return isAlone(longest[0]) ? [longest[0]] : longest.filter((file) => !isAlone(file)).slice(0, atOnce)
  }
  const part = []
  let ms = 0
  for (const file of [...late, ...due]) {
    if (part.length > 0 && ms + msOf(file) > budgetMs) continue
    part.push(file)
    ms += msOf(file)
  }
  return part
}

// Which files shared a process, in the order in which they ran there: a red that comes from such a neighbour can be made again.

/** Keeps `text`, a line `<process> <file>` for each file, and returns where; null for nothing. */
export function keepMix(directory, text, at) {
  if (text === "") return null
  const folder = path.join(directory, "mixes")
  mkdirSync(folder, { recursive: true })
  const kept = path.join(folder, `${new Date(at).toISOString().replaceAll(":", "-")}.${process.pid}.txt`)
  writeFileSync(kept, text)
  for (const old of readdirSync(folder).sort().slice(0, -KEPT_MIXES)) rmSync(path.join(folder, old), { force: true })
  return kept
}

/** The files that ran in the process of `file` up to it, in their order. */
export function neighbours(text, file) {
  const lines = text.split("\n").filter((line) => line !== "").map((line) => [line.slice(0, line.indexOf(" ")), line.slice(line.indexOf(" ") + 1)])
  const at = lines.findLastIndex(([, name]) => name === file)
  return at === -1 ? [] : lines.slice(0, at + 1).filter(([pid]) => pid === lines[at][0]).map(([, name]) => name)
}
