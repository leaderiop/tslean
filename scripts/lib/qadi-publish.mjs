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

const SHOWN = 20
/** Where `census` differs from the committed text, one line each: the totals often stay when a declaration moves. */
function differences(committed, census) {
  if (committed === null) return ["  there is no file"]
  const lines = []
  const named = (value, key) => (typeof value?.decl === "string" ? value.decl : typeof value?.source === "string" ? value.source : key)
  const walk = (before, after, where) => {
    if (JSON.stringify(before) === JSON.stringify(after)) return
    const inside = (value) => typeof value === "object" && value !== null
    if (inside(before) && inside(after)) {
      for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) walk(before[key], after[key], `${where}/${named(after[key] ?? before[key], key)}`)
    } else lines.push(`  ${where}: ${JSON.stringify(before)?.slice(0, 200)} -> ${JSON.stringify(after)?.slice(0, 200)}`)
  }
  walk(JSON.parse(committed), JSON.parse(JSON.stringify(census)), "")
  return lines.length > SHOWN ? [...lines.slice(0, SHOWN), `  and ${lines.length - SHOWN} more`] : lines
}

/** The bytes of the file for `census`. */
export const publishedText = (census) => `${JSON.stringify(census, null, 2)}\n`

/**
 * The exit code. `measure(known)` is the measurement (`measureE2e`, scripts/tsl-census-e2e.mjs), which asks `known(inputs)` whether
 * Lean's answer is known; `open(inputs)` opens the record of it (`openRecord`, scripts/lib/step-record.mjs), for the pinned commit only.
 * `write(name, text)` writes a file by its name below `root`, `tell(census)` prints a summary.
 *
 * The record says: for these inputs Lean gave what the committed file says. A run that writes takes and leaves it like one that compares
 * (T-P6-684): there is nothing to write then. It is green for an equal file and the verdict `pass` alone, because `verify` reads more of the translator when something fails (`sameForLean`). After every other end no older green one
 * counts: a run that asks Lean again has marked it before (scripts/lib/marks.mjs).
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
  const stale = (census) =>
    wrong(staleDocuments(root, census).map(({ name }) => `the number of qadi in ${name} is not the one of ${FIGURE_FILE}; ${AGAIN}`))
  // The documents are read before anything is written: one without its marks leaves everything as it was.
  const publish = (files) => {
    for (const made of files) {
      write(made.name, made.text)
      say(`wrote ${made.name}`)
    }
    return 0
  }
  const documents = (census) => (check ? stale(census) : publish(staleDocuments(root, census)))
  let record = null
  let green = false
  try {
    const { census, problems, log, known = false } = await measure(!pinned ? null : (inputs) => {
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
    green = text === committed && census.verify.verdict === "pass"
    if (check) {
      return text === committed ? documents(census) : wrong([`${FIGURE_FILE} is stale; ${AGAIN}. This run says:\n${figureText(census)}\nWhat differs:\n${differences(committed, census).join("\n")}`])
    }
    publish(pinned ? [{ name: FIGURE_FILE, text }, ...staleDocuments(root, census)] : [{ name: UNPUBLISHED, text }])
    return 0
  } finally {
    // One that was reused is as it was.
    if (record !== null && record.reused === null) record.settle(green)
  }
}
