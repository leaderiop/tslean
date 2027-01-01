/**
 * The green results of test files whose list of inputs is written by hand, before that list is proved (T-P6-849, ./declared-inputs.mjs). The test ran and was green, so the result
 * counts for the run that made it. Nobody reuses it: who wants to makes the second run first, which proves the list, and then the result is a record as any other.
 *
 * It belongs to its key, which holds the text of every file on the list, and not to the test file and its code alone: with another data file the same code may read something else.
 *
 * It lies beside the records of the file, `<list>.<key>.unproved.json`. Worktrees on older commits share the store, and none of their readers looks for such a name: they read `<list>.json`,
 * `<list>.<key>.json` and `<list>.none.json` (./test-record.mjs). `pruneRecords` removes an old one as it does a record, and `dropRecord` the whole folder.
 */
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { counts } from "./marks.mjs"
import { MAX_AGE_MS, sha256 } from "./record-key.mjs"
import { marksOf } from "./test-record.mjs"

/** Why there is no key yet, in the record that `test-record.mjs` reads. */
export const UNPROVED = "its list by hand is not proved yet: who reuses it proves it first"

const listOf = ({ looks, lists }) => sha256(JSON.stringify([looks, lists]))
const nameOf = (list, key) => `${list}.${key}.unproved.json`
const folderOf = (directory, file) => path.join(directory, file.replaceAll("/", "__"))
const checksum = ({ sum, ...rest }) => sha256(JSON.stringify(rest))

/** Keeps the green result of a first run. Whole or not at all: another process may read it at this moment. */
export function writeUnproved(directory, { looks, lists, marks, ...record }) {
  const folder = folderOf(directory, record.file)
  const place = path.join(folder, nameOf(listOf({ looks, lists }), record.key))
  const temporary = path.join(folder, `.${process.pid}.${path.basename(place)}`)
  mkdirSync(folder, { recursive: true })
  const content = { ...record, looks, lists }
  writeFileSync(temporary, JSON.stringify({ ...content, sum: checksum(content) }))
  renameSync(temporary, place)
}

/** The result of `file` that waits for its proof and has the inputs of now, or null. A damaged one, an old one and one with a mark (./marks.mjs) is none. */
export function findUnproved(directory, file, keyOf, now = Date.now()) {
  let names = []
  try {
    names = readdirSync(folderOf(directory, file)).filter((name) => name.endsWith(".unproved.json"))
  } catch {
    return null
  }
  for (const name of names) {
    let read
    try {
      read = JSON.parse(readFileSync(path.join(folderOf(directory, file), name), "utf8"))
    } catch {
      continue
    }
    if (read.sum !== checksum(read) || read.file !== file || name !== nameOf(listOf(read), read.key)) continue
    const age = now - read.endedAt
    if (!(age >= 0 && age <= MAX_AGE_MS) || read.counts?.skipped !== 0) continue
    const marks = marksOf(directory)
    if (!counts(marks, `${file}/${listOf(read)}.${read.key}`, read.startedAt) || !counts(marks, file, read.startedAt)) continue
    if (keyOf({ file, looks: read.looks, lists: read.lists }) === read.key) return read
  }
  return null
}

/** Ends such a result: it is proved and a record now, or its proof was red. */
export const removeUnproved = (directory, record) => rmSync(path.join(folderOf(directory, record.file), nameOf(listOf(record), record.key)), { force: true })
