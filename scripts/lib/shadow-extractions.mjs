/**
 * The shadow mode of T-P6-520: for each test file that runs because only sources of the front end changed, would its noted extractions have stood for it, and was that right?
 * Nothing is skipped by it. The answer costs no extraction, since the file has just run: what it noted now is compared with what its record noted before.
 *
 * One line of JSON for each such file goes to `extractions.jsonl` beside the records, and one for each check to `extraction-checks.jsonl` (T-P6-580): what of all it ran, and how
 * long, also when no file qualified. `node scripts/test-record.mjs extractions` reads them.
 */
import { appendFileSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { besidesFront, FRONT, nothingKnown, seenBeside } from "./front-doors.mjs"
import { committed, git } from "./test-record.mjs"

const placeOf = (directory) => path.join(directory, "extractions.jsonl")
const decisionOf = (directory) => path.join(directory, "extraction-decision.json")
const checksOf = (directory) => path.join(directory, "extraction-checks.jsonl")

/**
 * What decides whether a file is ever skipped (T-P6-580). Written down on 2026-12-29, before the first row was there; the task file says why. A miss ends it at once. The share is
 * computed once, when `changes` changes of the front end and `hours` hours are there, and kept: `extractions` prints nothing of a saving before.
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

/** Are these the counts of the record? */
export const sameCounts = (was, now) => ["passed", "failed", "skipped"].every((state) => (was[state] ?? 0) === (now?.[state] ?? 0))

const isWrong = (row) => row.red || !row.counts
/** Would the extractions have stood for the file, or can nobody say? */
const stoodOrUnknown = (row, rule) => row[rule] === null && (row.same === true || row.unknown !== undefined)
/**
 * Has this file to run again, twice, before it is called a miss? A red one, for the load of the machine can have made it red; and one that does not say what its programs give. The
 * check does it on the same tree and notes in `again` how each run ended.
 */
export const hasToRunAgain = (row) => stoodOrUnknown(row, "loose") && isWrong(row) && (row.red || row.unknown !== undefined)
const AGAIN = 2
const clearedBy = (again) => again?.length === AGAIN && again.every((run) => !run.red && run.counts)

/** Runs the file of `row` twice again with `once`, and notes it in the row at once: a check that is broken off between leaves a miss. */
export async function runAgain(row, once) {
  row.again = []
  while (row.again.length < AGAIN) {
    const { red, counts } = await once()
    row.again.push({ red: red !== undefined, counts: sameCounts(row.was, counts), ...(red === undefined ? {} : { output: red.slice(-4000) }) })
  }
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
    const counts = sameCounts(record.counts, run.counts)
    return { file, from: record.commit, changed, loose: by(), strict: by({ allowed: new Set() }), ...(record.asked.none === undefined ? answers(record.asked, run.asked) : {}), red: run.red === true, counts, was: record.counts, ms: record.ms, extractions: record.asked.ms ?? 0, programs: (record.asked.requests ?? []).map(({ name, ms }) => [name, ms]) }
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

/**
 * `files` gives for each test file of the check the milliseconds it ran alone, 0 when it was reused, and null when it went to vitest, which says no time here. A check that was broken
 * off leaves out the files that did not run. `began` is when it looked for the records: a record it used was made by a check that began before.
 */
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

/** The decision that was made, or null. It is made once and never again. */
export function readDecision(directory) {
  try {
    return JSON.parse(readFileSync(decisionOf(directory), "utf8"))
  } catch (error) {
    if (error.code === "ENOENT") return null
    throw error
  }
}
export const keepDecision = (directory, decision) => writeFileSync(decisionOf(directory), `${JSON.stringify(decision, null, 1)}\n`, { flag: "wx" })

const timeOf = (text) => Date.parse(text)

/**
 * When the collection began: the date of the commit of main that brought `DECISION`, or null when main does not have it. Before that, and on a branch without it, a check does not run a red
 * file twice again.
 */
export const beginning = (root, branch = "main") => git(root, ["log", "--reverse", "--format=%cI", "-S", "export const DECISION", branch, "--", "scripts/lib/shadow-extractions.mjs"]).split("\n")[0] || null
/** The lines of checks that began since then. The others are kept and shown, and decide nothing; so do all when `begins` is null. A line without `began` is of a check that did not know the rule. */
export const countedSince = (begins, lines) => lines.filter(({ began }) => began !== undefined && timeOf(began) >= timeOf(begins))
const inOrder = (checks) => [...checks].sort((a, b) => timeOf(a.began) - timeOf(b.began))
const wouldBeSkipped = (row) => row.loose === null && row.same === true

/**
 * What the skipping would have saved, by `DECISION`, in milliseconds. A change is a state of the front end that no check saw before; the state of the first check is none. A file counts
 * once for a change, with its first run: a later one has another reason. Checks that ran side by side are read as they began, else a file that one ran and the other reused would have
 * cost nothing. A file that went to vitest counts with the mean of the others, and saves nothing.
 */
export function savingOf(rows, checks) {
  const ordered = inOrder(checks)
  const changes = new Map()
  let all = 0
  for (const { front, files } of ordered) {
    for (const ms of Object.values(files)) all += ms ?? 0
    if (front === ordered[0].front) continue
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
      if (row.front !== front || !wouldBeSkipped(row) || stood.has(row.file)) continue
      stood.add(row.file)
      saved += files.get(row.file) ?? 0
      for (const [name, ms] of row.programs ?? []) programs.set(name, Math.max(ms, programs.get(name) ?? 0))
    }
    for (const ms of programs.values()) lookUp += ms
  }
  const net = saved - DECISION.lookUp * lookUp - DECISION.notes * all
  return { changes: changes.size, test, saved, lookUp, all, net, share: test === 0 ? 0 : net / test }
}

/** How far the evidence is, and `through`: the end of the first check at which there is enough, or null. A state counts as a change once its check and a file that would be skipped are there. */
function progress(rows, checks) {
  if (checks.length === 0) return { changes: 0, hours: 0, through: null }
  const ends = checks.map(({ at }) => timeOf(at)).sort((a, b) => a - b)
  const first = inOrder(checks)[0].front
  const earliest = (lines) => lines.reduce((times, { front, at }) => times.set(front, Math.min(timeOf(at), times.get(front) ?? Infinity)), new Map())
  const checked = earliest(checks)
  const there = [...earliest(rows.filter(wouldBeSkipped))].filter(([front]) => front !== first && checked.has(front)).map(([front, at]) => Math.max(at, checked.get(front))).sort((a, b) => a - b)
  const from = Math.max(there[DECISION.changes - 1] ?? Infinity, ends[0] + DECISION.hours * 3_600_000)
  return { changes: there.length, hours: (ends.at(-1) - ends[0]) / 3_600_000, through: ends.find((end) => end >= from) ?? null }
}

/**
 * What the evidence says: `ended` by a miss, `collecting` without a word of the saving, or `decided`. `kept` is the decision that was made before, or null; only without one is the share
 * computed, over the lines up to the moment at which there was enough.
 */
export function decide(rows, checks, kept = null) {
  const { misses, underLoad } = judgeShadow(rows, "loose")
  const flakes = `${underLoad.length} red under load`
  if (misses.length > 0) return { state: "ended", why: `${misses.length} misses; ${flakes}` }
  if (kept !== null) return { ...kept, why: `${kept.why} (decided ${kept.at}); ${flakes}` }
  const { changes, hours, through } = progress(rows, checks)
  if (through === null) return { state: "collecting", why: `${changes} of ${DECISION.changes} changes, ${Math.floor(hours)} of ${DECISION.hours} hours, no miss; ${flakes}` }
  const until = ({ at }) => timeOf(at) <= through
  const saving = savingOf(rows.filter(until), checks.filter(until))
  const enough = saving.share >= DECISION.share
  return { state: "decided", enough, saving, through: new Date(through).toISOString(), why: `${(saving.share * 100).toFixed(1)} % of the test time of ${saving.changes} changes would be saved, ${enough ? "enough" : "too little"}: ${DECISION.share * 100} % decide; ${flakes}` }
}

/**
 * The report over `rows`, by the rule `loose` or `strict`. A file counts when nothing stands against it and all answers were the same. It is a miss when it was red then, or had other
 * counts; so is a red file whose run does not say. One that had to run again and was twice as its record says is no miss: `underLoad`. `changes` are the different states of the front
 * end for which at least one file counts.
 */
export function judgeShadow(rows, rule) {
  const asked = rows.filter((row) => row[rule] === null)
  const counts = asked.filter((row) => row.same === true)
  const wrong = asked.filter((row) => stoodOrUnknown(row, rule) && isWrong(row))
  return {
    changes: new Set(counts.map(({ front }) => front)).size,
    asked: asked.length,
    counts: counts.length,
    misses: wrong.filter((row) => !clearedBy(row.again)),
    underLoad: wrong.filter((row) => clearedBy(row.again)),
  }
}
