/**
 * The shadow mode of T-P6-520: for each test file that runs because only sources of the front end changed, would its noted extractions have stood for it, and was that right?
 * Nothing is skipped by it. The answer costs no extraction, since the file has just run: what it noted now is compared with what its record noted before.
 *
 * One line of JSON for each such file goes to `extractions.jsonl` beside the records, and one for each check to `extraction-checks.jsonl` (T-P6-580): what of all it ran, and how
 * long, also when no file qualified. `node scripts/test-record.mjs extractions` reads them.
 */
import { appendFileSync, readFileSync } from "node:fs"
import path from "node:path"
import { besidesFront, FRONT, nothingKnown, seenBeside } from "./front-doors.mjs"
import { committed } from "./test-record.mjs"

const placeOf = (directory) => path.join(directory, "extractions.jsonl")
const checksOf = (directory) => path.join(directory, "extraction-checks.jsonl")

/**
 * What decides whether a file is ever skipped (T-P6-580). Written down on 2026-12-29, before the first row was there; the task file says why. A miss ends it at once. The share is
 * looked at once, when `changes` changes of the front end and `hours` hours are there: `extractions` prints no share before.
 */
export const DECISION = {
  changes: 50,
  hours: 24,
  /** What has to be left of the test time of the changes, after all that the skipping costs. */
  share: 0.05,
  /** The look-up extracts each program once for a change. Its seconds count double: the checker is a process beside it. */
  lookUp: 2,
  /** The notes cost this part of the test time of every check, with or without a change of the front end (measured for T-P6-520: 0.1 to 0.7 %). */
  notes: 0.007,
}

/** Is each request of `before` answered in `after` as it was? `{ same: true }`, `{ other }` with the first that is not, or `{ unknown }` when the run does not say. */
function answers(before, after) {
  if (after?.requests === undefined) return { unknown: after?.none ?? "this run did not load the front end" }
  const now = new Map(after.requests.map(({ name, hash }) => [name, hash]))
  const other = before.requests.find(({ name, hash }) => now.has(name) && now.get(name) !== hash)
  if (other !== undefined) return { other: other.name }
  return before.requests.every(({ name }) => now.has(name)) ? { same: true } : { unknown: "this run asked for other programs" }
}

/**
 * What the shadow mode says of one file that ran, or null when something else than the front end changed, or no record can be compared. `records` are those from before the run, the newest
 * first, and their `rest` is the key of all their inputs but the sources of the front end (`keyOf` makes it for `tree`, the one that ran); `run` is `{ red, counts, asked }`; `treeOf` gives
 * the tree of a commit, or null; `known` is what was read of `tree` for the files before. `loose` and `strict` say why the extractions could not stand for it by either rule, or null.
 */
export function shadowOf({ file, records, run, tree, keyOf, treeOf, known = nothingKnown() }) {
  for (const record of records) {
    if (record.asked === undefined || record.rest === undefined || record.none !== null || record.commit === null || / with changes$/.test(record.commit)) continue
    if (record.rest !== keyOf(besidesFront(record))) continue
    const before = treeOf(record.commit)
    if (before === null) continue
    const changed = record.looks.filter((name) => name.startsWith(FRONT) && before.state(name) !== tree.state(name))
    if (changed.length === 0) continue
    const by = (options = {}) => record.asked.none ?? seenBeside(tree, record.looks, changed, { ...options, known, lists: record.lists })
    const counts = ["passed", "failed", "skipped"].every((state) => (record.counts[state] ?? 0) === (run.counts?.[state] ?? 0))
    return { file, from: record.commit, changed, loose: by(), strict: by({ allowed: new Set() }), ...(record.asked.none === undefined ? answers(record.asked, run.asked) : {}), red: run.red === true, counts, ms: record.ms, extractions: record.asked.ms ?? 0, programs: (record.asked.requests ?? []).map(({ name, ms }) => [name, ms]) }
  }
  return null
}

/** The trees of the commits of `root`, each read once; null for a commit that is not there. */
export function treesOf(root) {
  const trees = new Map()
  return (commit) => {
    if (!trees.has(commit)) {
      let tree = null
      try {
        tree = committed(root, commit)
      } catch {} // Its branch is gone.
      trees.set(commit, tree)
    }
    return trees.get(commit)
  }
}

export const noteShadow = (directory, rows) => rows.length > 0 && appendFileSync(placeOf(directory), rows.map((row) => `${JSON.stringify(row)}\n`).join(""))

/** `files` gives for each test file of the check the milliseconds it ran alone, 0 when it was reused, and null when it went to vitest, which says no time here. */
export const noteCheck = (directory, check) => appendFileSync(checksOf(directory), `${JSON.stringify(check)}\n`)

const linesOf = (place) => {
  try {
    return readFileSync(place, "utf8").split("\n").filter((line) => line !== "").map((line) => JSON.parse(line))
  } catch (error) {
    if (error.code === "ENOENT") return []
    throw error
  }
}
export const readShadow = (directory) => linesOf(placeOf(directory))
export const readChecks = (directory) => linesOf(checksOf(directory))

/**
 * What the skipping would have saved, by `DECISION`, in milliseconds. A change is a state of the front end that no check saw before; the state of the first check is none. A file counts
 * once for a change, with its first run: a later one has another reason. A file that went to vitest counts with the mean of the others, and saves nothing.
 */
export function savingOf(rows, checks) {
  const [first] = checks
  const changes = new Map()
  let all = 0
  for (const { front, files } of checks) {
    for (const ms of Object.values(files)) all += ms ?? 0
    if (front === first.front) continue
    if (!changes.has(front)) changes.set(front, new Map())
    for (const [file, ms] of Object.entries(files)) if (!changes.get(front).has(file)) changes.get(front).set(file, ms)
  }
  let [test, saved, lookUp] = [0, 0, 0]
  for (const [front, files] of changes) {
    const known = [...files.values()].filter((ms) => ms > 0)
    const mean = known.length === 0 ? 0 : known.reduce((sum, ms) => sum + ms, 0) / known.length
    for (const ms of files.values()) test += ms ?? mean
    const programs = new Map()
    const stood = new Set()
    for (const row of rows) {
      if (row.front !== front || row.loose !== null || row.same !== true || stood.has(row.file)) continue
      stood.add(row.file)
      saved += files.get(row.file) ?? 0
      for (const [name, ms] of row.programs ?? []) programs.set(name, Math.max(ms, programs.get(name) ?? 0))
    }
    for (const ms of programs.values()) lookUp += ms
  }
  const net = saved - DECISION.lookUp * lookUp - DECISION.notes * all
  return { changes: changes.size, test, saved, lookUp, all, net, share: test === 0 ? 0 : net / test }
}

/** What the evidence says: `ended` by a miss, `ask` when a red file does not say, `collecting` (without a share), or `decided` with it. */
export function decide(rows, checks) {
  const { misses, open } = judgeShadow(rows, "loose")
  if (misses.length > 0) return { state: "ended", why: `${misses.length} files would have been skipped wrongly` }
  if (open.length > 0) return { state: "ask", why: `${open.length} red files do not say what their programs give: ask them again` }
  // Only changes whose check is on record: the share is over these.
  const measured = new Set(checks.map(({ front }) => front).filter((front) => front !== checks[0].front))
  const { changes } = judgeShadow(rows.filter(({ front }) => measured.has(front)), "loose")
  const hours = checks.length === 0 ? 0 : (Date.parse(checks.at(-1).at) - Date.parse(checks[0].at)) / 3_600_000
  if (changes < DECISION.changes || hours < DECISION.hours) return { state: "collecting", why: `${changes} of ${DECISION.changes} changes, ${Math.floor(hours)} of ${DECISION.hours} hours, no miss` }
  const saving = savingOf(rows, checks)
  const enough = saving.share >= DECISION.share
  return { state: "decided", enough, saving, why: `${(saving.share * 100).toFixed(1)} % of the test time of ${saving.changes} changes would be saved, ${enough ? "enough" : "too little"}: ${DECISION.share * 100} % decide` }
}

/**
 * The report over `rows`, by the rule `loose` or `strict`. A file counts when nothing stands against it and all answers were the same. It is a miss when it was red then, or had other counts.
 * A red file whose run does not say is `open`: somebody has to ask its programs again. `changes` are the different states of the front end for which at least one file counts.
 */
export function judgeShadow(rows, rule) {
  const asked = rows.filter((row) => row[rule] === null)
  const counts = asked.filter((row) => row.same === true)
  const wrong = (row) => row.red || !row.counts
  return {
    changes: new Set(counts.map(({ front }) => front)).size,
    asked: asked.length,
    counts: counts.length,
    misses: counts.filter(wrong),
    open: asked.filter((row) => row.unknown !== undefined && wrong(row)),
    ms: counts.reduce((sum, row) => sum + row.ms - row.extractions, 0),
  }
}
