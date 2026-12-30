#!/usr/bin/env node
/**
 * Proves that the change of form of T-P6-453 lost nothing: node scripts/spec-changes-compare.mjs <commit before> <commit after>
 *
 * It shares no code with scripts/spec-changes.mjs, which made the change, and reads both sides from git. Byte for byte, and in their order:
 * the header rows of each document are in spec/changes/before-records.md; the rest of each document is as it was, but for one line in their place; each
 * row of the fixtures is in one file of fixtures/provenance/, and the rest of fixtures/README.md is as it was, but for one line. Exit code 1 for a difference.
 */
import "./lib/handed-over.mjs"
import { execFileSync } from "node:child_process"

const [before, after] = process.argv.slice(2)
if (after === undefined) {
  console.error("spec-changes-compare: node scripts/spec-changes-compare.mjs <commit before> <commit after>")
  process.exit(2)
}
const git = (...args) => execFileSync("git", ["-c", "core.quotePath=false", ...args], { encoding: "utf8", maxBuffer: 1 << 28 })
const list = (commit) => git("ls-tree", "-r", "--name-only", commit, "--", "spec", "features/README.md", "fixtures/README.md", "fixtures/provenance").split("\n").filter(Boolean)
const show = (commit, file) => git("show", `${commit}:${file}`)
const faults = []
function same(what, a, b) {
  const at = a.findIndex((line, index) => line !== b[index])
  if (at === -1 && a.length === b.length) return
  const place = at === -1 ? a.length : at
  const part = (line) => (line === undefined ? "nothing" : JSON.stringify(line.slice(0, 90)))
  faults.push(`${what}: line ${place + 1} of ${a.length} was ${part(a[place])} and is ${part(b[place])}`)
}
const isRow = (line) => line.startsWith("> |") && ["Revision", "Effective Date", "Change History"].includes(line.split("|")[1].trim())

const [old, now] = [list(before), list(after)]
const closed = now.includes("spec/changes/before-records.md") && !old.includes("spec/changes/before-records.md") ? show(after, "spec/changes/before-records.md").split("\n") : null
const provenance = now.filter((file) => file.startsWith("fixtures/provenance/"))
const counted = { rows: 0, documents: 0, fixtures: 0 }
for (const file of old) {
  if (!now.includes(file)) {
    faults.push(`${file} is gone`)
    continue
  }
  let [was, is] = [show(before, file).split("\n"), show(after, file).split("\n")]
  const rows = was.filter(isRow)
  if (closed !== null && rows.length > 0) {
    const from = closed.findIndex((line) => line === `## ${file}`)
    same(`the history of ${file}`, rows, from === -1 ? [] : closed.slice(from + 3, closed.indexOf("```", from + 3)))
    if (is.filter((line) => line.startsWith("> | History |")).length !== 1) faults.push(`${file}: not one line that points to the changes`)
    was = was.filter((line) => !isRow(line))
    is = is.filter((line) => !line.startsWith("> | History |"))
    counted.rows += rows.length
    counted.documents += 1
  }
  if (file === "fixtures/README.md" && provenance.length > 0) {
    const start = was.findIndex((line) => line.startsWith("| Fixture "))
    const end = was.findIndex((line, index) => index > start && !line.startsWith("|"))
    const own = was.slice(start + 2, end)
    const found = provenance.map((name) => show(after, name).split("\n").filter((line) => line.startsWith("|") && !line.startsWith("| Fixture ") && !line.startsWith("| --- ")))
    if (found.some((lines) => lines.length !== 1)) faults.push("a file of fixtures/provenance/ has not one row")
    same("the rows of the fixtures, sorted", [...own].sort(), found.flat().sort())
    was = [...was.slice(0, start), ...was.slice(end)]
    is = is.filter((line) => !line.includes("](provenance/)"))
    counted.fixtures = own.length
  }
  same(file, was, is)
}
for (const file of now.filter((name) => !old.includes(name))) if (!/^(?:spec\/CHANGES\.md|spec\/changes\/|fixtures\/provenance\/)/.test(file)) faults.push(`${file} is new`)
for (const fault of faults) console.error(`spec-changes-compare: ${fault}`)
if (faults.length > 0) process.exitCode = 1
else console.log(`spec-changes-compare: the same, byte for byte: ${counted.rows} header rows of ${counted.documents} documents, ${counted.fixtures} fixture rows, and the rest of ${old.length} files`)
