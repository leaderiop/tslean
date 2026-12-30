/**
 * The change records of spec/ and the rows of the fixtures, one file each (T-P6-453), so that two branches with independent changes never write the
 * same line. `scripts/spec-changes.mjs` is the command; here is what needs no git.
 *
 * - `spec/changes/CCR-EL-nnn.md`: front matter with `date` and `task`, the text for the register, and for each document it changed a part `## <path>`.
 *   A second landing under the same id is a file of its own, `CCR-EL-nnn.2.md`. A record that has landed stays as it is. When its change is taken
 *   back, a record of its own says so, with `takes-back: CCR-EL-nnn` in its front matter, and the table marks the old row.
 * - `spec/CHANGES.md`: the table, a row for each record, the newest first. The landing makes it, no branch does. Its number is there for the eye.
 * - `spec/changes/before-records.md`: every history row written by hand before, unchanged. It is closed: the table holds its sum.
 * - `fixtures/provenance/<name>.md`: one row of the provenance table of the fixtures.
 */
import { createHash } from "node:crypto"
import path from "node:path"

export const REGISTER = "spec/README.md"
export const TABLE = "spec/CHANGES.md"
export const RECORDS = "spec/changes/"
export const OLD = "spec/changes/before-records.md"
export const FIXTURES = "fixtures/README.md"
export const PROVENANCE = "fixtures/provenance/"

/** The documents whose header had a revision and a history. */
export const hasHeader = (file) => (/^spec\/.*\.md$/.test(file) && file !== TABLE && !file.startsWith(RECORDS)) || file === "features/README.md" || file === FIXTURES

const HEADER = /^> \| *(Revision|Effective Date|Change History) *\|/
/** The rows of a header that are there more than once, by their first cell. */
export const headerTwice = (text) => {
  const names = text.split("\n").flatMap((line) => /^> \| *([^|]*[^| -][^|]*?) *\|/.exec(line)?.[1] ?? [])
  return [...new Set(names.filter((name, at) => names.indexOf(name) !== at))]
}
export const labelOf = (line) => HEADER.exec(line)?.[1] ?? null
const ROW = /^> \| *Change History *\| *(\d+\.\d+) (\((\d{4}-\d\d-\d\d)\): (.*?)) *\|\s*$/
/** `{ number, key, date, text }` of a history row, `key` being all of it but the number, which every rebase wrote anew; null when it is none. */
export function rowOf(line) {
  const found = ROW.exec(line)
  return found === null ? null : { number: found[1], key: found[2], date: found[3], text: found[4] }
}
/** A text without the revisions it cites: a rebase that gave a row a new number wrote the numbers that other rows cite anew too, and a branch that was
 * stacked on the one that landed still has the ones from before. */
export const uncited = (text) => text.replace(/\b(revision) \d+\.\d+/gi, "$1 #")
const ID = /CCR-EL-\d+/
/** The changes that a register text is about, the first of them first: `CCR-EL-433 — T-P6-344, and CCR-EL-434 — T-P6-299 (…)`. */
export const subjectsOf = (text) => [...new Set([ID.exec(text)?.[0], ...[...text.matchAll(/(CCR-EL-\d+) — T-/g)].map(([, id]) => id)].filter(Boolean))]
const TASK = /\bT-(?:[A-Z][A-Z0-9]*-)+(?:\d+[a-z]*|EXIT)\b/g
const tasksOf = (text) => [...new Set(text.split(/[(:]/)[0].match(TASK) ?? [])]

export const pointerOf = (doc) => `> | History | [the changes of the specification](${path.posix.relative(path.posix.dirname(doc), TABLE)}), and the rows before them |`

// --- a record ------------------------------------------------------------------

const RECORD = /^(CCR-EL-\d{3,})(?:\.([2-9]|\d{2,}))?\.md$/
/** `{ file, id, date, tasks, register, documents: [{ doc, text }] }`, or a text that says what is wrong with it. */
export function parseRecord(file, text) {
  const name = RECORD.exec(path.posix.basename(file))
  if (name === null) return `${file}: a record is named CCR-EL-nnn.md, a second landing under the same id CCR-EL-nnn.2.md`
  const parts = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text)
  if (parts === null) return `${file}: no front matter`
  const field = (key) => new RegExp(`^${key}: *(.*?) *$`, "m").exec(parts[1])?.[1] ?? ""
  if (!/^\d{4}-\d\d-\d\d$/.test(field("date"))) return `${file}: \`date\` is no day (YYYY-MM-DD)`
  const tasks = field("task").split(/, */).filter(Boolean)
  if (tasks.length === 0 || tasks.some((task) => task.replace(TASK, "") !== "")) return `${file}: \`task\` names no task`
  const back = field("takes-back")
  if (back !== "" && !RECORD.test(`${back}.md`)) return `${file}: \`takes-back\` names no record (CCR-EL-nnn)`
  const [register, ...rest] = parts[2].split(/^## /m)
  const documents = rest.map((part) => ({ doc: part.split("\n")[0].trim(), text: part.slice(part.indexOf("\n") + 1).trim() }))
  if (register.trim() === "") return `${file}: no text for the register above the first document`
  if (documents.length === 0) return `${file}: it names no document (\`## spec/…\`), so nothing cites it`
  const empty = documents.find(({ text: own }) => own === "")
  if (empty !== undefined) return `${file}: nothing is said about ${empty.doc}`
  return { file, id: name[1], date: field("date"), tasks, takesBack: back === "" ? null : `${RECORDS}${back}.md`, register: register.trim(), documents }
}
export const writeRecord = ({ date, tasks, register, documents }) =>
  `---\ndate: ${date}\ntask: ${tasks.join(", ")}\n---\n\n${register}\n${documents.map(({ doc, text }) => `\n## ${doc}\n\n${text}\n`).join("")}`

// --- the table -------------------------------------------------------------------

const nameOf = (file) => path.posix.basename(file, ".md")
const link = (file) => `[${nameOf(file)}](${path.posix.relative("spec", file)})`
/** `by`: the record that takes this one back. */
const lineOf = (number, { file, date, tasks, documents }, by) =>
  `| ${number} | ${date} | ${link(file)} | ${tasks.join(", ")} | ${documents.map(({ doc }) => doc.replace(/^spec\//, "").replace(/\.md$/, "")).join(", ")} | ${by === undefined ? "" : `by ${link(by.file)} `}|`
/** A row that says that its change was taken back, as it was before. */
const unmarked = (line) => line.replace(/\| by \[[^|]*\|$/, "| |")
const TABLE_ROW = /^\| (\d+)\.(\d+) \| .*?\]\(([^)]+)\)/
export const sumOf = (text) => createHash("sha256").update(text).digest("hex")

export function parseTable(text) {
  const lines = text.split("\n")
  const at = lines.findIndex((line) => /^\| -+ \|/.test(line)) + 1
  const rows = lines.slice(at).filter((line) => line !== "").map((line) => {
    const found = TABLE_ROW.exec(line)
    return found === null ? { line, file: null } : { line, major: Number(found[1]), minor: Number(found[2]), file: path.posix.join("spec", found[3]) }
  })
  const head = lines.slice(0, at)
  return { head, rows, last: /until (\d+)\.(\d+)/.exec(head.join("\n")), sum: /sha256 `([0-9a-f]{64})`/.exec(head.join("\n"))?.[1] }
}
export const newTable = (old, last) => `# Changes of the specification

One row for each record in [changes/](changes/), the newest first, in the order in which they reached \`main\`. The landing writes this file
(\`scripts/spec-changes.mjs --write\`); a branch never does. The number is for the eye: nothing cites it, a text names the CCR. A row stays when its
change is taken back, and then names the record that did it.

The history until ${last}, as it was written by hand in each document, is in [changes/before-records.md](changes/before-records.md)
(sha256 \`${sumOf(old)}\`).

| Number | Date | Change | Task | Documents | Taken back |
| --- | --- | --- | --- | --- | --- |
`

const backBy = (records, file) => records.find(({ takesBack }) => takesBack === file)
/** The table with a new row on top for each of `added`, records in the order in which they landed; `records` are all there are, for the marks. */
export function withRows(text, added, records) {
  const { head, rows, last } = parseTable(text)
  const top = rows[0] ?? { major: Number(last[1]), minor: Number(last[2]) }
  const made = added.map((record, at) => lineOf(`${top.major}.${top.minor + at + 1}`, record, backBy(records, record.file))).reverse()
  const marked = rows.map(({ line, file }) => {
    const by = backBy(records, file)
    return by === undefined || unmarked(line) !== line ? line : line.replace(/\| \|$/, `| by ${link(by.file)} |`)
  })
  return `${[...head, ...made, ...marked].join("\n")}\n`
}

/** What is wrong with the table for these records: each has one row that says what the record says, and the numbers have no gap. `missing` may lack one. */
export function tableFaults(text, records, { old, missing = [] }) {
  const { rows, last, sum } = parseTable(text)
  const faults = []
  if (sum !== sumOf(old)) faults.push(`${OLD} is not the closed file whose sum ${TABLE} holds: put it back`)
  const byFile = new Map(records.map((record) => [record.file, record]))
  rows.forEach(({ line, file, major, minor }, at) => {
    const record = byFile.get(file)
    if (file === null) return faults.push(`${TABLE}: not a row: ${line.slice(0, 80)}`)
    if (rows.findIndex((other) => other.file === file) !== at) faults.push(`${TABLE}: a second row for ${file}`)
    if (record === undefined) faults.push(`${TABLE}: a row without a file, ${file}. A record that has landed stays, also when its change is taken back: git checkout <commit before> -- ${file}, and a new record with \`takes-back: ${nameOf(file)}\``)
    else if (backBy(records, file) !== undefined && unmarked(line) === line && !missing.includes(backBy(records, file).file)) faults.push(`${TABLE}: the row of ${file} does not say that ${backBy(records, file).file} takes it back: node scripts/spec-changes.mjs --write`)
    else if (lineOf(`${major}.${minor}`, record) !== unmarked(line) || (unmarked(line) !== line && lineOf(`${major}.${minor}`, record, backBy(records, file)) !== line)) faults.push(`${TABLE}: the row of ${file} does not say what the file says. A record that has landed is not edited: write a new one`)
    if (minor !== Number(last[2]) + rows.length - at || major !== Number(last[1])) faults.push(`${TABLE}: the number ${major}.${minor} is not the next one`)
  })
  for (const { file } of records) if (!rows.some((row) => row.file === file) && !missing.includes(file)) faults.push(`${TABLE}: no row for ${file}. The landing makes it: node scripts/spec-changes.mjs --write`)
  return faults
}

/**
 * Of `git log -p --unified=0` of the table: a commit that changed, moved or removed a row that was there, or put a new one below an old one. The one change a
 * row may have is the mark that it was taken back.
 */
export function movedRows(log) {
  return log.split(/^commit /m).slice(1).flatMap((part) => {
    if (/^new file mode/m.test(part)) return []
    const hunks = part.split(/^@@ /m).slice(1).map((hunk) => ({ gone: hunk.match(/^-\| \d.*$/gm) ?? [], come: hunk.match(/^\+\| \d.*$/gm) ?? [] }))
    const added = hunks.map(({ gone, come }) => {
      const kept = come.filter((line) => unmarked(line) !== line).map((line) => unmarked(line).slice(1))
      return { lost: gone.filter((line) => !kept.includes(line.slice(1))), come: come.length - gone.length }
    })
    if (added.some(({ lost }) => lost.length > 0)) return [`${part.slice(0, 9)} changed, moved or removed a row of ${TABLE}`]
    return added.filter(({ come }) => come > 0).length > 1 ? [`${part.slice(0, 9)} put rows of ${TABLE} at two places`] : []
  })
}

// --- the rows before the records ---------------------------------------------------

const [OPEN, CLOSE] = ["```text", "```"]
/** Each document with its lines, which are not read as Markdown. */
export const writeOld = (sections) =>
  `# The history before the records

These rows were written by hand in the header of each document until T-P6-453, and they are here as they were, with their numbers. This file is closed.
What changed since is in [CHANGES.md](../CHANGES.md).
${sections.map(({ doc, lines }) => `\n## ${doc}\n\n${OPEN}\n${lines.join("\n")}\n${CLOSE}\n`).join("")}`
export function parseOld(text) {
  return text.split(/^## /m).slice(1).map((part) => {
    const lines = part.split("\n")
    return { doc: lines[0], lines: lines.slice(lines.indexOf(OPEN) + 1, lines.lastIndexOf(CLOSE)) }
  })
}

/** The ids that are registered, each with the tasks it is known by. `old` is the text of the closed file, `readme` that of the register, whose table has the first hundred. */
export function registered(old, records, readme) {
  const ids = new Map()
  const add = (id, tasks) => ids.set(id, new Set([...(ids.get(id) ?? []), ...tasks]))
  for (const line of parseOld(old).find(({ doc }) => doc === REGISTER)?.lines ?? []) {
    const text = rowOf(line)?.text ?? ""
    for (const [id] of line.matchAll(/CCR-EL-\d+/g)) add(id, subjectsOf(text).includes(id) ? tasksOf(text) : [])
  }
  for (const [, id] of readme.matchAll(/^\| (CCR-EL-\d+) \|/gm)) add(id, [])
  for (const { id, tasks, register } of records) for (const own of [id, ...subjectsOf(register).slice(1)]) add(own, tasks)
  return ids
}

/**
 * The register as one text, for who looks for numbers in it: `CCR-EL-nnn — T-… (…)` for each change, whichever form the commit has. `read(file)` gives a text or
 * null, `names` are the files of `spec/changes/`.
 */
export function registerText(read, names) {
  const old = parseOld(read(OLD) ?? "").find(({ doc }) => doc === REGISTER)?.lines ?? []
  const records = names.filter((file) => file !== OLD).map((file) => parseRecord(file, read(file) ?? "")).filter((record) => typeof record !== "string")
  return [...records.map(({ id, tasks, register }) => `${id} — ${tasks[0]} (${register})`), read(REGISTER) ?? "", ...old].join("\n")
}

// --- the fixtures --------------------------------------------------------------------

/** The rows of the provenance table: `[{ key, line }]`. */
export function fixtureRows(text) {
  const lines = text.split("\n")
  const at = lines.findIndex((line) => /^\| Fixture +\|/.test(line))
  if (at === -1) return []
  const end = lines.findIndex((line, index) => index > at && !line.startsWith("|"))
  return lines.slice(at + 2, end === -1 ? undefined : end).map((line) => ({ key: line.split("|")[1].trim(), line }))
}
/** The rows of fixtures that stand in `text` without their table, which a rebase over the change of form can leave: every table row but those of the folders. */
export function strayFixtureRows(text) {
  const own = new Set(fixtureRows(text).map(({ line }) => line))
  let folders = false
  return text.split("\n").filter((line, index, all) => {
    if (!line.startsWith("|")) return false
    if (!all[index - 1]?.startsWith("|")) folders = /^\| Directory +\|/.test(line)
    const cells = line.split("|").length - 2
    return !own.has(line) && !/^\| (?:Fixture +\||-+)/.test(line) && (!folders || cells >= 5)
  }).map((line) => ({ key: line.split("|")[1].trim(), line }))
}
export const FIXTURE_HEAD = "| Fixture | Kind | Owning IDs | Determinism notes | Born via |\n| --- | --- | --- | --- | --- |"
/** The key is the path of the fixture in backticks. */
export function fixtureFile(key) {
  const name = key.replaceAll("`", "").replace(/[^A-Za-z0-9.@-]+/g, "_").replace(/^[_.]+|_+$/g, "")
  return `${PROVENANCE}${name.length <= 150 ? name : `${name.slice(0, 140)}-${sumOf(key).slice(0, 8)}`}.md`
}
export const writeFixture = ({ key, line }) => `# ${key}\n\n${FIXTURE_HEAD}\n${line}\n`
export function fixtureFault(file, text) {
  const rows = fixtureRows(text)
  if (rows.length !== 1) return `${file}: ${rows.length} rows, a fixture has one`
  if (!/^\|.*\|\s*$/.test(rows[0].line)) return `${file}: the row is not closed`
  return fixtureFile(rows[0].key) === file ? null : `${file}: the row is about ${rows[0].key}, whose file is ${fixtureFile(rows[0].key)}`
}

// --- a branch that was begun before -----------------------------------------------------

const without = (rows, others) => rows.filter(({ key }) => !others.some((other) => other.key === key))
export const historyOf = (text) => (text ?? "").split("\n").filter((line) => labelOf(line) === "Change History").map((line) => ({ line, ...(rowOf(line) ?? { key: line, text: null }) }))

/**
 * One document of a branch, `now`, against the commit the branch began from, `before` (null: the branch made it). Rows that the branch ADDED are taken out;
 * the revision, the date and the other rows are again those of `before`. A row of `before` that is gone or has another text is the matter of a person:
 * it stays as the branch has it, with those that name the same change. Returns `{ text, taken, left }`.
 */
export function withoutOwnRows(doc, before, now) {
  const lines = now.split("\n")
  const [old, own] = [historyOf(before), historyOf(now)]
  const gone = without(old, own)
  const touched = new Set(gone.flatMap(({ line }) => ID.exec(line) ?? []))
  const added = without(own, old)
  const taken = added.filter(({ text }) => text !== null && ID.test(text) && !touched.has(ID.exec(text)[0]))
  const left = [...gone.map(({ line }) => `gone: ${line}`), ...added.filter((row) => !taken.includes(row)).map(({ line }) => `changed, or without a CCR: ${line}`)]
  const kept = lines.filter((line) => !taken.some((row) => row.line === line))
  if (before === null) {
    if (left.length > 0 || taken.length === 0) return { text: kept.join("\n"), taken, left }
    const at = lines.findIndex((line) => labelOf(line) !== null)
    return { text: [...lines.slice(0, at), pointerOf(doc), ...lines.slice(at).filter((line) => labelOf(line) === null)].join("\n"), taken, left }
  }
  // Without a row for a person all three are those of `before`, each at its place: a header can have one of them twice, from an old
  // rebase, and another rebase can have moved the second one between the rows of the history.
  const [was, is] = [before.split("\n"), kept].map((all) => {
    const [from, to] = [all.findIndex((line) => labelOf(line) !== null), all.findLastIndex((line) => labelOf(line) !== null) + 1]
    return { all, from, to, others: all.slice(from, to).filter((line) => labelOf(line) === null).join("\n") }
  })
  if (left.length === 0 && was.to > 0 && is.to > 0 && was.others === is.others)
    return { text: [...kept.slice(0, is.from), ...was.all.slice(was.from, was.to), ...kept.slice(is.to)].join("\n"), taken, left }
  const labels = left.length === 0 ? ["Revision", "Effective Date", "Change History"] : ["Revision", "Effective Date"]
  let text = kept
  for (const label of labels) {
    const first = before.split("\n").filter((line) => labelOf(line) === label)
    const places = text.flatMap((line, at) => (labelOf(line) === label ? [at] : []))
    if (places.length === first.length) text = text.map((line, at) => (places.includes(at) ? first[places.indexOf(at)] : line))
    else if (places.length > 0) text = [...text.slice(0, places[0]), ...first, ...text.slice(places[0]).filter((line) => labelOf(line) !== label)]
  }
  return { text: text.join("\n"), taken, left }
}

/** The same for the table of the fixtures. */
export function withoutOwnFixtures(before, now) {
  const [old, own] = [fixtureRows(before), fixtureRows(now)]
  const taken = own.filter(({ key }) => !old.some((row) => row.key === key))
  const left = [...old.filter(({ key }) => !own.some((row) => row.key === key)).map(({ line }) => `gone: ${line}`), ...own.filter(({ key, line }) => old.some((row) => row.key === key && row.line !== line)).map(({ line }) => `changed: ${line}`)]
  const lines = new Set(taken.map(({ line }) => line))
  return { text: now.split("\n").filter((line) => !lines.has(line)).join("\n"), taken, left }
}

/**
 * The records that the taken rows make. `changes` is `[{ doc, rows }]`, `known` the register of `main`, `has(doc, row)` says that main has the row already, and
 * `names` are the record files there. Returns `{ files: [{ file, text }], skipped, faults }`.
 */
export function recordsOf(changes, { known, has, names }) {
  const groups = new Map()
  const leader = new Map()
  const skipped = []
  for (const { doc, rows } of changes) if (doc === REGISTER) for (const { text } of rows) for (const id of subjectsOf(text)) if (!leader.has(id)) leader.set(id, subjectsOf(text)[0])
  // The newest row is the first of a document; a record tells them in the order in which they came.
  const seen = new Set() // an old rebase can have left a row twice
  for (const { doc, rows } of changes) for (const row of [...rows].reverse()) {
    if (seen.has(`${doc}\n${row.key}`)) continue
    seen.add(`${doc}\n${row.key}`)
    if (has(doc, row)) {
      skipped.push(`${doc}: ${row.key}`)
      continue
    }
    const id = ID.exec(row.text)[0]
    const lead = leader.get(id) ?? id
    if (!groups.has(lead)) groups.set(lead, { rows: [], docs: new Map() })
    const group = groups.get(lead)
    if (doc === REGISTER) group.rows.push(row)
    else group.docs.set(doc, [...(group.docs.get(doc) ?? []), row.text])
  }
  const faults = []
  const earlier = (id) => (known.has(id) ? "; main has this change in other words, so the branch holds an earlier state of it: leave its commits out, git rebase --onto <the last of them>, and take the rest" : "")
  const files = [...groups].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, { rows, docs }]) => {
    const tasks = [...new Set(rows.flatMap(({ text }) => tasksOf(text)))]
    if (rows.length === 0) faults.push(`${id}: ${[...docs.keys()].join(", ")} has a row and ${REGISTER} none${earlier(id)}`)
    else if (tasks.length === 0) faults.push(`${id}: the row in ${REGISTER} names no task after the id`)
    if (docs.size === 0) faults.push(`${id}: only ${REGISTER} has a row, and no document${earlier(id)}`)
    let name = id
    if (known.has(id)) {
      if (rows.length > 0 && !tasks.some((task) => known.get(id).has(task))) faults.push(`${id} is on main already, for ${[...known.get(id)].join(", ") || "another change"}, and here for ${tasks.join(", ") || "no task"}: this branch needs another number`)
      let next = 2
      while (names.includes(`${RECORDS}${id}.${next}.md`)) next += 1
      name = `${id}.${next}`
    }
    return {
      file: `${RECORDS}${name}.md`,
      text: writeRecord({ date: rows.at(-1)?.date ?? "", tasks, register: rows.map(({ text }) => text).join("\n\n"), documents: [...docs].map(([doc, texts]) => ({ doc, text: texts.join("\n\n") })) }),
    }
  })
  return { files, skipped, faults }
}
