/**
 * The two stages of a round (T-P6-832, PROTOCOL §9.2). The first one runs what is cheap or red most often; the dear test files begin when it is green. In the 24 h to
 * 2027-01-01 15:10 the dear files of red rounds that ran again for the same landing took 151,000 s of 1,318,000 s in the landing places, and nearly every one of those rounds
 * had a red that this stage finds.
 *
 * Nothing is dropped, and nothing runs twice: what the first stage of a suite ran green is kept here with the tree of git, and the second stage of that suite runs the other files.
 * It is no record of results (test-record.mjs): it holds for this worktree, this very tree, and the same packages, tools, machine and environment (`sharedPart`).
 */
import { createHash } from "node:crypto"
import { mkdirSync, renameSync, writeFileSync } from "node:fs"
import path from "node:path"
import { git, readJson, recordsOf } from "./gate-paths.mjs"
import { sharedPart } from "./test-record.mjs"

/** A test file that took no longer the last time is cheap. */
export const CHEAP_MS = 40_000

/** Test files of the first stage that take longer, each with the reason. */
export const ALSO_FIRST = new Map([
  ["packages/front/test/lower-panic-fixtures.test.ts", "it holds a list that is kept by hand, of what the sweep of panics reaches: red in 8 of the 16 dear red rounds of a day, in 5 of them with no other long file"],
])

export const STAGES = ["first", "second"]

/** `ms`: how long the file took the last time. One without a time counts as cheap, and so does one that was `red` here: else a file near the limit could go to the second stage and its check be green. */
export const isFirst = (file, ms, red = new Set()) => ALSO_FIRST.has(file) || red.has(file) || !Number.isFinite(ms) || ms <= CHEAP_MS

/** The names of the suite, or a hash of them where they are many: a run of single files (other-node.mjs) would have a longer name than a file can. */
function fileOf(root, names) {
  const name = names.map((each) => each.replace(/\/$/, "").replaceAll("/", "-")).sort().join("+")
  return path.join(recordsOf(root), `first-stage.${name.length > 100 ? createHash("sha256").update(name).digest("hex") : name}.json`)
}

/** On what a result of the first stage rests: the tree of git and what every key holds. Null with an edit in the worktree, or when a part is not known: then nothing is kept, and nothing taken. */
export function standOf(root) {
  if (git(root, "status", "--porcelain") !== "") return null
  try {
    return createHash("sha256").update(JSON.stringify([git(root, "rev-parse", "HEAD^{tree}"), sharedPart(root)])).digest("hex")
  } catch {
    return null
  }
}

/** What the first stages of the suite `names` left here: the files that were `green` on `stand`, each with its counts, and those that were `red` the last time, on whatever tree. */
export function readFirst(root, names, stand) {
  const kept = readJson(fileOf(root, names))
  return { green: new Map(stand !== null && kept?.stand === stand ? Object.entries(kept.files) : []), red: new Set(kept?.red ?? []) }
}

/** Keeps the files that were green, `[file, counts][]`, when all is still as it was at the `stand` that they began with, and the names of the red ones in any case. */
export function keepFirst(root, names, stand, green, red) {
  const before = readFirst(root, names, stand)
  const holds = stand !== null && standOf(root) === stand
  const files = holds ? { ...Object.fromEntries(before.green), ...Object.fromEntries(green) } : {}
  const file = fileOf(root, names)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(`${file}.${process.pid}`, JSON.stringify({ stand: holds ? stand : null, files, red: [...new Set([...before.red, ...red])].filter((each) => !green.some(([name]) => name === each)) }))
  renameSync(`${file}.${process.pid}`, file)
}
