/**
 * Does the gate before a merge choose every test file that reads a data file? (T-P6-480)
 *
 * `scripts/lib/gate-rules.mjs` says which checks a changed path asks for. When a rule for a golden, a report or another data file leaves a
 * reader out, that test can turn red on `main` and no gate has said so. The records of the tests hold what each of them reads (T-P6-374), so
 * this compares the two. The full check runs it after its tests, when each has a record that fits the tree.
 *
 * A record counts when its key fits this tree, or when its test can have no key and has the text it was measured with. A list from another
 * branch says nothing here. It says how many it compared: a reader without a record is not seen.
 *
 *   node scripts/check-gate-readers.mjs [--any]
 *
 * `--any` also takes the newest record of a test that another tree made, when the test has the same text here. So a gate can judge a change of
 * the table before the full check has run. What it finds may come from a helper that only the other tree has.
 *
 * Exit code 1: a reader is not chosen. 0: none is known, also where there are no records (GitHub Actions, TSL_CHECK_PROFILE=local).
 */
import path from "node:path"
import { fileURLToPath } from "node:url"
import { checkProfile, excludedTests } from "./lib/check-profile.mjs"
import { pick, unknownPaths } from "./lib/gate-rules.mjs"
import { committed, git, keyMaker, lookUp, recordDirectory, settingsOf, sharedPart, testFiles, worktree } from "./lib/test-record.mjs"

/** Sources, tests and the plan: their rules are of folders, and what they leave to the sentinel is said by `leftToTheSentinel`. */
const NO_DATA = /^(?:packages\/[^/]+\/(?:src|test)|scripts|lean|proof|tests|features|\.plan|\.tasks)\//

/** These see the names of the files, or ask git whether one changed, and nothing in their answer depends on what is in it. */
export const NAMES_ONLY = new Map([
  ["tests/check-plan.test.ts", "git compares the whole worktree for it"],
  ["tests/load-flakes.test.ts", "git compares the whole worktree for it"],
  ["tests/gate-table.test.ts", "it asks whether the paths of the table are there"],
  ["tests/step-record.test.ts", "it makes a hash of what the check-steps declare, and compares it with itself"],
])

/**
 * Whether the gate runs a test file when `file` changes. A command with `-t` counts only in a check that the path asked for: there somebody
 * chose the rows that read it. In a check that always runs it is about something else. A `--part` of a suite does not count.
 */
export function chosenFor(file, choose = pick) {
  const words = choose([file]).flatMap(({ check, paths, everything }) =>
    (typeof check.run === "function" ? check.run({ paths, tasks: [], everything }) : check.run).filter((command) =>
      (command.includes("vitest") || command.includes("--tests-only")) && !command.includes("--part") && (paths.length > 0 || !command.includes("-t")))).flat()
  const folders = words.filter((word) => /^(?:packages\/[^/.]+|features\/|tests\/)$/.test(word)).map((word) => (word.endsWith("/") ? word : `${word}/`))
  return (test) => words.includes(test) || folders.some((folder) => test.startsWith(folder))
}

/** The readers that no rule chooses: `[{ file, tests }]`. `records` is `Map<test file, { looks }>`. */
export function leftOut(tracked, records, { choose = pick, unknown = unknownPaths, ignore = NAMES_ONLY } = {}) {
  const readers = new Map()
  for (const [test, { looks }] of records) if (!ignore.has(test)) for (const file of looks) (readers.get(file) ?? readers.set(file, []).get(file)).push(test)
  return tracked.filter((file) => !NO_DATA.test(file) && readers.has(file) && unknown([file]).length === 0).flatMap((file) => {
    const chosen = chosenFor(file, choose)
    const tests = readers.get(file).filter((test) => !chosen(test))
    return tests.length === 0 ? [] : [{ file, tests }]
  })
}

/** Code that decides which data a test reads. */
const DECIDES = /^(?:packages\/[^/]+\/(?:src|test)|scripts|spec\/scripts|src|tests|features)\//

/**
 * Whether what a record says was read is what this tree reads: the record fits this tree, or it was made at a commit whose code is the same.
 * One of another branch can name a file that only the code there reads. `commitTree(commit)` gives the files of a commit, or null.
 */
export function speaksForTree({ fits, commit, looks }, tree, commitTree) {
  if (fits) return true
  const there = /^[0-9a-f]{40}$/.test(commit ?? "") ? commitTree(commit) : null
  return there !== null && looks.filter((file) => DECIDES.test(file)).every((file) => there.state(file) === tree.state(file))
}

/** The records of the test files of `root` that say what they read in this tree. */
export async function recordsHere(root, directory, any = false) {
  const tree = worktree(root)
  const keyOf = keyMaker(tree, sharedPart(root), settingsOf(tree))
  // Those the profile leaves out run in no check, so the gate cannot choose them either.
  const excluded = excludedTests(checkProfile())
  const files = [...(await testFiles(root)).keys()].filter((file) => !excluded.includes(file))
  const found = files.map((file) => [file, lookUp(directory, file, tree, keyOf)]).map(([file, { record, none, known }]) => [file, record !== undefined ? { ...record, fits: true } : (none !== undefined || (any && known?.self === tree.state(file)) ? known : null)])
  return { files, tree, records: new Map(found.filter(([, record]) => record !== null)) }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(import.meta.dirname, "..")
  const directory = recordDirectory()
  if (directory === null) console.log("check-gate-readers: nothing compared: there are no records here")
  else {
    const { files, records, tree } = await recordsHere(root, directory, process.argv.includes("--any"))
    const missing = leftOut(git(root, ["ls-files", "-z"]).split("\0").filter(Boolean), records)
    const compared = `${records.size} of ${files.length} test files have a record that counts`
    const byTest = new Map()
    for (const { file, tests } of missing) for (const test of tests) byTest.set(test, [...(byTest.get(test) ?? []), file])
    const trees = new Map()
    const commitTree = (commit) => {
      try {
        if (!trees.has(commit)) trees.set(commit, committed(root, commit))
      } catch {
        trees.set(commit, null) // not in this repository any more
      }
      return trees.get(commit)
    }
    let red = 0
    for (const [test, read] of byTest) {
      const record = records.get(test)
      const said = `${test} reads ${read.slice(0, 3).join(", ")}${read.length > 3 ? ` and ${read.length - 3} more` : ""}, and the gate does not run it when they change`
      if (speaksForTree(record, tree, commitTree)) {
        red += 1
        console.error(`check-gate-readers: ${said}`)
      } else console.log(`check-gate-readers: NOT JUDGED: in ${record.root} at ${record.commit} ${said}. The code there is not the code here, so this says nothing about this tree; the full check judges it`)
    }
    if (red === 0) console.log(`check-gate-readers: ok: the gate chooses every known reader of a data file (${compared}${byTest.size === 0 ? "" : `, ${byTest.size} not judged`})`)
    else {
      console.error(`check-gate-readers: ${red} test files. Add each to the row of its files in DATA_READERS (scripts/lib/gate-rules.mjs), or give the files no rule: then they ask for every check (${compared}).`)
      process.exitCode = 1
    }
  }
}
