/**
 * The shadow mode of T-P6-520: for each test file that runs because only sources of the front end changed, would its noted extractions have stood for it, and was that right?
 * Nothing is skipped by it. The answer costs no extraction, since the file has just run: what it noted now is compared with what its record noted before.
 *
 * One line of JSON for each such file goes to `extractions.jsonl` beside the records; `node scripts/test-record.mjs extractions` reads them.
 */
import { appendFileSync, readFileSync } from "node:fs"
import path from "node:path"
import { besidesFront, FRONT, nothingKnown, seenBeside } from "./front-doors.mjs"
import { committed } from "./test-record.mjs"

const placeOf = (directory) => path.join(directory, "extractions.jsonl")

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
    return { file, from: record.commit, changed, loose: by(), strict: by({ allowed: new Set() }), ...(record.asked.none === undefined ? answers(record.asked, run.asked) : {}), red: run.red === true, counts, ms: record.ms, extractions: record.asked.ms ?? 0 }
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

export function readShadow(directory) {
  try {
    return readFileSync(placeOf(directory), "utf8").split("\n").filter((line) => line !== "").map((line) => JSON.parse(line))
  } catch (error) {
    if (error.code === "ENOENT") return []
    throw error
  }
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
