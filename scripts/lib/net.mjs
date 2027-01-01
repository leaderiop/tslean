/**
 * What the net under the records has compared, and when (T-P6-749). The net is: every test file whose record is in use runs once in `FULL_MS` with nothing kept
 * and no shared work (`FRESH_TESTS` of test-reuse.mjs), and gives what its record says. A file counts from the run that compared it. A new record alone does not
 * count: the run that made it may have used what was kept. The time belongs to the file and not to its record: when a file changes, its new record keeps the time
 * of the last comparison, and is compared itself when the file is due again.
 *
 * `scripts/net.mjs` runs the net in parts. When it has not been full for `LATE_MS`, the next check of a commit of main is the complete one. THAT ONE FILLS THE NET WHEN IT IS GREEN (T-P6-817):
 * each test file ran in it with nothing kept, so the files without a usable record hold nothing open, however many they are, up to `mayBeListed`. Three such checks in a row had missed the limit of the
 * parts, one of them by a single file, and each time the next one came 6 hours later, for 34,000 s of processor time.
 *
 * No round of a landing stands for the complete check, not even one that runs every test file again (T-P6-855):
 * - In a round the tests share extractions, a kept checker and kept answers of Lean. Here they share nothing.
 * - In a round the throw-free files of a suite compare one small program each, and only the check `throw-free` compares them all. Here the files do it themselves.
 * - In a round a test file runs alone. Here the files share the processes of vitest, which shows what one leaves for another.
 * - After a change of the recorder a round has no older record to compare its results with.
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
/** Who has been on the list of `mustRun` for so long is named with the reason: a complete check has passed since, and had nothing of it to compare. */
export const LONG_ON_THE_LIST_MS = 48 * HOUR
/** So many of `all` files may be on that list while the net is full, or the net would grow empty without a word. */
export const mayBeListed = (all) => Math.max(MAX_WITHOUT_RECORD, Math.floor(all / 10))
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
  for (const file of without) net.files[file] = { ...net.files[file], runs: net.files[file]?.runs ?? now }
}
/** The list: the files that every check has to run, whatever is on record, each with the time since when. When net.json cannot be read there are none, and the net is open. */
export const listOf = (directory) => new Map(Object.entries(readNet(directory).files).filter(([, { runs }]) => runs !== undefined).map(([file, { runs }]) => [file, runs]))
export const mustRun = (directory) => new Set(listOf(directory).keys())

const age = (at, now) => (at !== undefined && now >= at ? now - at : Infinity)

/**
 * How the net stands for the files `inUse`, whose records a check would use now. `unknown` are those without a record of this tree that could have one (`withoutRecord` in
 * ./test-reuse.mjs). They run in every check, since the note that the net is full names them (`noteFull`), so they do not keep it open (T-P6-791), unless something is wrong with the record that they had: `holds`, or a note of `noteWrong`.
 * More than `MAX_WITHOUT_RECORD` of the others, `without`, keep it open too. `open` has the files and "the check-steps" that nobody compared within `FULL_MS`; `oldest` is the longest wait, of a file that was never compared since it was first missed.
 *
 * With `complete` it is asked at the end of a green check in which every test file ran with nothing kept: then that number has no limit of its own. `listed` counts those that every check runs or will run, and no
 * more than `mayBeListed` of `all` files may be there.
 *
 * It is late, and a part starts beside a landing, when something has waited for `LATE_MS`; or when something is open `FULL_MS` after the net was full, since at `LATE_MS` the complete check is due (T-P6-817).
 *
 * @param {any} net @param {{ inUse: string[], unknown?: { file: string, why: string, holds: boolean }[], all?: number, complete?: boolean }} files @param {number} now
 */
export function stateOf(net, { inUse, unknown = [], all = inUse.length + unknown.length, complete = false }, now) {
  const ageOf = (file) => age(net.files[file]?.at, now)
  const waits = (file) => Math.min(ageOf(file), age(net.files[file]?.since, now))
  const steps = age(net.steps, now)
  const held = unknown.filter(({ file, holds }) => holds || net.files[file]?.wrong !== undefined)
  const without = unknown.filter((each) => !held.includes(each))
  const open = [...inUse.filter((file) => ageOf(file) > FULL_MS), ...held.map(({ file }) => file)]
  const waiting = inUse.map(waits).filter(Number.isFinite)
  const listed = new Set([...without.map(({ file }) => file), ...inUse.filter((file) => net.files[file]?.runs !== undefined)]).size
  const isOpen = steps > FULL_MS || inUse.some((file) => ageOf(file) > FULL_MS)
  return {
    compared: inUse.filter((file) => ageOf(file) <= FULL_MS).length,
    open,
    without,
    listed,
    steps,
    oldest: Math.max(0, ...waiting),
    isFull: inUse.length > 0 && open.length === 0 && (complete || without.length <= MAX_WITHOUT_RECORD) && listed <= mayBeListed(all) && steps <= FULL_MS,
    isLate: waiting.some((ms) => ms >= LATE_MS) || (Number.isFinite(steps) && steps >= LATE_MS) || (isOpen && age(net.full, now) >= FULL_MS),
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
    if (late.length > 0) return isAlone(late[0]) ? [late[0]] : late.filter((file) => !isAlone(file)).slice(0, atOnce)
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
