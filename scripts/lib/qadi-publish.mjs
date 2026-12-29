/**
 * What `node scripts/tsl-census.mjs --translate [--check]` does with its measurement (T-P6-584): it writes the file and the documents,
 * or compares them, and keeps the record of Lean's part. No row about it needs qadi or Lean (tests/qadi-publish.test.ts).
 */
import fs from "node:fs"
import path from "node:path"
import { FIGURE_FILE, figureText, staleDocuments } from "./qadi-figure.mjs"

/** Where the census of another source than the pinned commit goes: it is measured, never published. */
export const UNPUBLISHED = ".tmp/tsl-census-e2e/census.json"
const AGAIN = "make it again in the change that moved it: node scripts/tsl-census.mjs --translate"

/** The bytes of the file for `census`. */
export const publishedText = (census) => `${JSON.stringify(census, null, 2)}\n`

/**
 * The exit code. `measure(known)` is the measurement (`measureE2e`, scripts/tsl-census-e2e.mjs), which asks `known(inputs)` whether
 * Lean's answer is known; `open(inputs)` opens the record of it (`openRecord`, scripts/lib/step-record.mjs), for `check` only.
 * `write(name, text)` writes a file by its name below `root`, `tell(census)` prints a summary.
 *
 * The record says: for these inputs Lean gave what the committed file says. It is green for an equal file and the verdict `pass` alone,
 * because `verify` reads more of the translator when something fails (`sameForLean`). At every other end it is dropped, so a run that
 * was told to ask Lean again and ends red leaves no older green one behind.
 */
export async function publishOrCheck({ root, pinned, check, measure, open, write, tell = () => {}, say = console.log, complain = console.error }) {
  if (check && !pinned) {
    complain("tsl-census --translate --check: it compares the pinned commit of qadi, so neither QADI_SRC nor --qadi-src goes with it")
    return 1
  }
  const file = path.join(root, FIGURE_FILE)
  const committed = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null
  const wrong = (problems) => {
    for (const problem of problems) complain(`tsl-census --translate${check ? " --check" : ""}: ${problem}`)
    return problems.length === 0 ? 0 : 1
  }
  const documents = (census) =>
    wrong(staleDocuments(root, census).map(({ name }) => `the number of qadi in ${name} is not the one of ${FIGURE_FILE}; ${AGAIN}`))
  let record = null
  let green = false
  try {
    const { census, problems, log, known = false } = await measure(!check ? null : (inputs) => {
      record = open({ ...inputs, values: { ...inputs.values, committed } })
      if (record.note !== null) say(`tsl-census --translate: the answer of Lean cannot be recorded: ${record.note}`)
      return record.reused !== null
    })
    for (const line of log) say(`  ${line}`)
    if (known) {
      green = true
      say(`tsl-census --translate: Lean is not asked again: for the same extraction and translation it gave what ${FIGURE_FILE} says (${record.reused.recordedAt})`)
      return documents(JSON.parse(committed))
    }
    if (census === null || problems.length > 0) return wrong([...problems, "no census written"])
    tell(census)
    const text = publishedText(census)
    if (check) {
      green = text === committed && census.verify.verdict === "pass"
      return text === committed ? documents(census) : wrong([`${FIGURE_FILE} is stale; ${AGAIN}. This run says:\n${figureText(census)}`])
    }
    // The documents are read before anything is written: one without its marks leaves everything as it was.
    const files = pinned ? [{ name: FIGURE_FILE, text }, ...staleDocuments(root, census)] : [{ name: UNPUBLISHED, text }]
    for (const made of files) {
      write(made.name, made.text)
      say(`wrote ${made.name}`)
    }
    return 0
  } finally {
    // One that was reused is as it was.
    if (record !== null && record.reused === null) record.settle(green)
  }
}
