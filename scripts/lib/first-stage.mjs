/**
 * The two stages of a round (T-P6-832, PROTOCOL §9.2). The first one runs what is cheap or red most often; the dear test files begin when it is green. In the 24 h to
 * 2027-01-01 15:10 the dear files of red rounds that ran again for the same landing took 151,000 s of 1,318,000 s in the landing places, and nearly every one of those rounds
 * had a red that this stage finds.
 *
 * Nothing is dropped, and nothing runs twice: what the first stage of a suite ran green is kept here with the tree of git, and the second stage of that suite runs the other files.
 * It is no record of results (test-record.mjs): it holds for this worktree and this very tree, as the result of a check of the gate does.
 */
import { mkdirSync, renameSync, writeFileSync } from "node:fs"
import path from "node:path"
import { git, readJson, recordsOf } from "./gate-paths.mjs"

/** A test file that took no longer the last time is cheap. */
export const CHEAP_MS = 40_000

/** Test files of the first stage that take longer, each with the reason. */
export const ALSO_FIRST = new Map([
  ["packages/front/test/lower-panic-fixtures.test.ts", "it holds a list that is kept by hand, of what the sweep of panics reaches: red in 8 of the 16 dear red rounds of a day, in 5 of them with no other long file"],
])

export const STAGES = ["first", "second"]

/** `ms`: how long the file took the last time. One without a time counts as cheap. */
export const isFirst = (file, ms) => ALSO_FIRST.has(file) || !Number.isFinite(ms) || ms <= CHEAP_MS

const fileOf = (root, names) => path.join(recordsOf(root), `first-stage.${names.map((name) => name.replace(/\/$/, "").replaceAll("/", "-")).sort().join("+")}.json`)
/** The tree of git that the worktree holds, null with an edit in it. */
const treeOf = (root) => (git(root, "status", "--porcelain") === "" ? git(root, "rev-parse", "HEAD^{tree}") : null)

/** What the first stage of the suite `names` ran green on the tree of now: each file with its counts. */
export function greenBefore(root, names) {
  const kept = readJson(fileOf(root, names))
  return new Map(kept !== null && kept.tree === treeOf(root) ? Object.entries(kept.files) : [])
}

/** Keeps the `files` that were green, `{ [file]: counts }`, when the worktree is still the `tree` that they began with. Those of an earlier first stage on it stay. */
export function keepGreen(root, names, tree, files) {
  if (tree === null || treeOf(root) !== tree) return
  const file = fileOf(root, names)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(`${file}.${process.pid}`, JSON.stringify({ tree, files: { ...Object.fromEntries(greenBefore(root, names)), ...Object.fromEntries(files) } }))
  renameSync(`${file}.${process.pid}`, file)
}
export { treeOf }
