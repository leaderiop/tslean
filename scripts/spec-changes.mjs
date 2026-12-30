#!/usr/bin/env node
/**
 * The change records of spec/ and the rows of the fixtures (T-P6-453); what they are is in scripts/lib/spec-changes.mjs.
 *
 *   node scripts/spec-changes.mjs --check            each record has its row in spec/CHANGES.md, no header has a history, each fixture row its file
 *   node scripts/spec-changes.mjs --write            give the records that have none their row: scripts/gate.mjs --merge does it, under the lock over main
 *   node scripts/spec-changes.mjs --take             for a branch that was begun before: its own history rows and fixture rows become files
 *   node scripts/spec-changes.mjs --proof <commit>   after its rebase: nothing of the branch as it was at <commit>, and nothing of main, is missing
 *   node scripts/spec-changes.mjs --move spec|fixtures   the change of form itself, once
 *
 * `--take` runs in the worktree of the branch, BEFORE its rebase, and may be the script of another checkout. It writes each commit of the branch again, with
 * the same author, dates and message, so that none of them touches a history row, and it proves each: everything else is as it was, and each row that the
 * branch added is in a record. Then `git rebase main` meets only what is really in conflict. A row that the branch changed or removed stays in it and is
 * printed: a person settles it in the rebase. Branches that stand on each other are taken the lowest first; what they share stays shared. The branch as it
 * was is kept as `refs/tsl/before-take/<branch>`.
 *
 * Exit codes: 0 good, 1 a fault, or something is left for a person, 2 usage, 3 refused and nothing changed.
 */
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import {
  FIXTURES, fixtureFault, fixtureFile, fixtureRows, hasHeader, headerTwice, historyOf, labelOf, movedRows, newTable, OLD, parseOld, parseRecord, parseTable, pointerOf, PROVENANCE, RECORDS, recordsOf,
  REGISTER, registered, rowOf, strayFixtureRows, TABLE, tableFaults, uncited, withoutOwnFixtures, withoutOwnRows, withRows, writeFixture, writeOld,
} from "./lib/spec-changes.mjs"

class Refused extends Error {}
const refuse = (message) => {
  throw new Refused(message)
}
const say = (message) => console.log(`spec-changes: ${message}`)

function run(args, { input, env } = {}) {
  return spawnSync("git", ["-c", "core.quotePath=false", ...args], { encoding: "utf8", maxBuffer: 1 << 28, input, env: { ...process.env, ...env } })
}
function git(...args) {
  const result = run(args)
  if (result.status !== 0) refuse(`git ${args.join(" ")} failed: ${(result.stderr || result.error?.message || "").trim()}`)
  return result.stdout.replace(/\n$/, "")
}
const linesOf = (text) => text.split("\n").filter(Boolean)
const texts = new Map()
/** The whole text of a file at a commit, or null. Asked once: no command here moves `main` or HEAD before it has read all. */
const at = (commit, file) => {
  const name = `${commit}:${file}`
  if (!texts.has(name)) {
    const result = run(["show", name])
    texts.set(name, result.status === 0 ? result.stdout : null)
  }
  return texts.get(name)
}
const filesAt = (commit, ...paths) => linesOf(git("ls-tree", "-r", "--name-only", commit, "--", ...paths))
const here = (folder) => (existsSync(folder) ? readdirSync(folder).sort().map((name) => folder + name) : [])
const isRecord = (file) => file.startsWith(RECORDS) && file !== OLD
/** Writes a file of the repository that the command was called in. */
const put = (file, text) => {
  const place = path.join(process.cwd(), file)
  mkdirSync(path.dirname(place), { recursive: true })
  writeFileSync(place, text)
}
const documentsHere = () => linesOf(git("ls-files", "spec", "features/README.md", FIXTURES)).filter((file) => hasHeader(file) && existsSync(file))
const read = (file) => readFileSync(file, "utf8")

/** Where HEAD left `main`; null where there is no `main`, or HEAD is on it: then every record has to have its row. */
function branchBase() {
  if (run(["rev-parse", "-q", "--verify", "main"]).status !== 0) return null
  const base = git("merge-base", "main", "HEAD")
  return base === git("rev-parse", "HEAD") ? null : base
}

// --- check and write -----------------------------------------------------------------

function readRecords(files, text) {
  const all = files.map((file) => parseRecord(file, text(file)))
  return { records: all.filter((record) => typeof record !== "string"), faults: all.filter((record) => typeof record === "string") }
}

/** The number of the next landing under this id. */
const nextOf = (id, records) => 1 + Math.max(1, ...records.filter((record) => record.id === id).map(({ file }) => Number(/\.(\d+)\.md$/.exec(file)?.[1] ?? 1)))

function check() {
  const documents = documentsHere()
  if (!existsSync(TABLE) && !documents.some((doc) => read(doc).includes(pointerOf(doc)))) return say("ok, the change of form is not made yet")
  if (!existsSync(TABLE) || !existsSync(OLD)) refuse(`${existsSync(TABLE) ? OLD : TABLE} is gone`)
  const { records, faults } = readRecords(here(RECORDS).filter(isRecord), read)
  const base = branchBase()
  const fresh = base === null ? [] : records.map(({ file }) => file).filter((file) => run(["cat-file", "-e", `${base}:${file}`]).status !== 0)
  faults.push(...tableFaults(read(TABLE), records, { old: read(OLD), missing: fresh }))
  for (const doc of documents) for (const line of read(doc).split("\n")) if (labelOf(line) !== null) faults.push(`${doc}: a header has no revision and no history any more; say what changed in ${RECORDS}CCR-EL-nnn.md: ${line.slice(0, 60)}`)
  for (const doc of documents) for (const name of headerTwice(read(doc))) faults.push(`${doc}: its header has the row ${name} twice; a rebase or a reused resolution (git rerere) leaves that`)
  if (base !== null && at(base, TABLE) !== null) {
    for (const line of linesOf(git("diff", "--name-status", "--no-renames", base, "--", TABLE, RECORDS))) {
      const [status, file] = line.split("\t")
      if (file === TABLE) faults.push(`${TABLE}: the landing writes it, a branch does not`)
      else if (status !== "A") faults.push(`${file}: a record that has landed is not ${status === "D" ? "removed, also when its change is taken back" : "edited"}: write a new one`)
    }
  } else if (base === null) faults.push(...movedRows(git("log", "-p", "--unified=0", "--no-color", "--no-ext-diff", "--format=commit %H", "HEAD", "--", TABLE)))
  const before = registered(read(OLD), [], read(REGISTER))
  const files = new Set(records.map(({ file }) => file))
  for (const { file, id, tasks, documents: own, takesBack } of records) {
    const first = `${RECORDS}${id}.md`
    if (file === first && before.has(id)) faults.push(`${file}: ${id} is registered before the records: a second landing of it is ${id}.2.md`)
    if (file !== first) {
      const known = registered(read(OLD), records.filter((other) => other.file === first), read(REGISTER)).get(id)
      if (known === undefined || !tasks.some((task) => known.has(task))) faults.push(`${file}: ${id} is ${known === undefined ? "not registered yet" : `the number of ${[...known].join(", ")}`}, not of ${tasks.join(", ")}`)
    }
    if (takesBack !== null && (takesBack === file || !(files.has(takesBack) || before.has(path.basename(takesBack, ".md"))))) faults.push(`${file}: it takes back ${path.basename(takesBack, ".md")}, and there is no such record`)
    if (takesBack !== null && records.some((other) => other.file !== file && other.takesBack === takesBack)) faults.push(`${file}: ${path.basename(takesBack, ".md")} is taken back twice`)
    // Only of a new one: a document can go later, and the record stays.
    if (fresh.includes(file)) for (const { doc } of own) if (!existsSync(doc) && at(base, doc) === null) faults.push(`${file}: there is no ${doc}`)
  }
  // `git revert` removes the record too. Whoever puts it back has to say that its change does not hold any more.
  for (const file of new Set(linesOf(git("log", "--diff-filter=D", "--no-renames", "--format=", "--name-only", "HEAD", "--", RECORDS)))) {
    if (files.has(file) && !records.some(({ takesBack }) => takesBack === file)) faults.push(`${file}: a commit took its change back, and no record says so: a new one with \`takes-back: ${path.basename(file, ".md")}\``)
  }
  // A change that was taken back and lands again: its commits bring the old record, which is there already, so nothing would say that it holds.
  const subjects = base === null ? [] : linesOf(git("log", "--format=%s", `${base}..HEAD`))
  const touched = base === null ? [] : linesOf(git("diff", "--name-only", "--no-renames", base, "HEAD"))
  for (const { file: by, takesBack } of records.filter((record) => record.takesBack !== null && !fresh.includes(record.file))) {
    const name = path.basename(takesBack, ".md")
    const id = name.replace(/\.\d+$/, "")
    const old = records.find(({ file }) => file === takesBack)
    const tasks = old?.tasks ?? [...(before.get(id) ?? [])]
    const docs = old?.documents.map(({ doc }) => doc) ?? parseOld(read(OLD)).filter(({ doc, lines }) => doc !== REGISTER && lines.some((line) => rowOf(line)?.text.startsWith(id))).map(({ doc }) => doc)
    const said = records.some((record) => record.file !== takesBack && record.takesBack === null && !records.some((other) => other.takesBack === record.file) && (record.id === id || (fresh.includes(record.file) && record.tasks.some((task) => tasks.includes(task)))))
    if (!said && tasks.some((task) => subjects.some((subject) => subject.startsWith(`${task}:`))) && docs.some((doc) => touched.includes(doc)))
      faults.push(`${by} took ${name} back, and this branch lands ${tasks.join(", ")} again: a second landing has a record of its own, ${RECORDS}${id}.${nextOf(id, records)}.md`)
  }
  const fixtures = here(PROVENANCE)
  if (fixtures.length > 0) {
    faults.push(...fixtures.map((file) => fixtureFault(file, read(file))).filter(Boolean))
    const text = read(FIXTURES)
    for (const { key } of [...fixtureRows(text), ...strayFixtureRows(text)]) {
      faults.push(`${FIXTURES}: the row of ${key} is a file of its own now, ${fixtureFile(key)}. Before the rebase of the branch, run node scripts/spec-changes.mjs --take; after it, move the row there by hand`)
    }
  }
  for (const fault of faults) console.error(`spec-changes: ${fault}`)
  if (faults.length > 0) process.exitCode = 1
  else say(`ok, ${records.length} record(s)${fresh.length > 0 ? `, ${fresh.length} of them new on this branch` : ""}, ${fixtures.length} fixture row(s)`)
}

function write() {
  if (!existsSync(TABLE)) return say("the change of form is not made yet")
  const text = read(TABLE)
  const rows = new Set(parseTable(text).rows.map(({ file }) => file))
  const { records, faults } = readRecords(here(RECORDS).filter(isRecord), read)
  if (faults.length > 0) refuse(faults.join("\n"))
  const landed = linesOf(git("log", "--topo-order", "--reverse", "--diff-filter=A", "--no-renames", "--format=", "--name-only", "HEAD", "--", RECORDS))
  const place = ({ file }) => (landed.includes(file) ? landed.lastIndexOf(file) : Infinity)
  const added = records.filter(({ file }) => !rows.has(file)).sort((a, b) => place(a) - place(b) || (a.file < b.file ? -1 : 1))
  const next = withRows(text, added, records)
  if (next === text) return say("every record has its row")
  put(TABLE, next)
  say(`a row for ${added.map(({ file }) => path.basename(file, ".md")).join(", ") || "none, a mark for what was taken back"}`)
}

// --- take ----------------------------------------------------------------------------------

/** The files that `commit` of a branch from `base` has in the new form: `{ files: Map(file → text), taken, skipped, left, faults, records }`. */
function asRecords(base, commit, onMain) {
  const files = new Map()
  const [changes, taken, left, skipped] = [[], [], [], []]
  for (const doc of linesOf(git("diff", "--name-only", "--no-renames", "--diff-filter=AM", base, commit)).filter(hasHeader)) {
    const before = at(base, doc)
    let text = at(commit, doc)
    if (doc === FIXTURES && onMain.fixtures) {
      const own = withoutOwnFixtures(before ?? "", text)
      left.push(...own.left.map((line) => `${doc}: ${line}`))
      const rows = own.taken.filter((row) => {
        const theirs = at("main", fixtureFile(row.key))
        if (theirs !== null && theirs !== writeFixture(row)) left.push(`${doc}: ${row.key} has another row on main: ${row.line}`)
        else if (theirs !== null) skipped.push(`${doc}: ${row.key}`)
        else files.set(fixtureFile(row.key), writeFixture(row))
        return theirs === null || theirs === writeFixture(row)
      })
      taken.push(...rows.map(({ key, line }) => ({ line, file: fixtureFile(key) })))
      text = text.split("\n").filter((line) => !rows.some((row) => row.line === line)).join("\n")
    }
    const own = withoutOwnRows(doc, before, text)
    left.push(...own.left.map((line) => `${doc}: ${line}`))
    changes.push({ doc, rows: own.taken })
    taken.push(...own.taken.map(({ line, text: said }) => ({ line, text: said })))
    files.set(doc, own.text)
  }
  const made = recordsOf(changes, onMain)
  for (const { file, text } of made.files) files.set(file, text)
  return { files, taken, left, skipped: [...skipped, ...made.skipped], faults: made.faults, records: made.files.map(({ file }) => file) }
}

/** What `main` holds already, for `recordsOf`. */
function mainHolds() {
  const old = at("main", OLD)
  if (old === null || at("main", TABLE) === null) refuse("main has not the new form yet: there is nothing to take")
  const names = filesAt("main", RECORDS).filter(isRecord)
  const { records } = readRecords(names, (file) => at("main", file))
  const keys = new Map(parseOld(old).map(({ doc, lines }) => [doc, new Set(lines.map((line) => uncited(rowOf(line)?.key ?? "")))]))
  const said = (doc, text) => records.some(({ register, documents }) => uncited(doc === REGISTER ? register : (documents.find((part) => part.doc === doc)?.text ?? "")).includes(uncited(text)))
  return { names, known: registered(old, records, at("main", REGISTER) ?? ""), fixtures: filesAt("main", PROVENANCE).length > 0, has: (doc, row) => keys.get(doc)?.has(uncited(row.key)) === true || said(doc, row.text) }
}

/** A text without its header rows, and without the rows `lines`: what the change of form may not touch. */
const rest = (doc, text, lines) => (text ?? "").split("\n").filter((line) => labelOf(line) === null && line !== pointerOf(doc) && !lines.has(line)).join("\n")

/** Why the commit `made` does not say all that `old` says, asked of the two commits themselves; null when it does. */
function lostIn(base, old, made, onMain) {
  const changed = linesOf(git("diff", "--name-status", "--no-renames", old, made)).map((line) => line.split("\t"))
  const written = new Map()
  for (const [status, file] of changed) {
    if (file.startsWith(RECORDS) || file.startsWith(PROVENANCE)) {
      if (status !== "A") return `${file} was there and is another one`
      written.set(file, at(made, file))
    } else if (status !== "M" || !hasHeader(file)) return `${file} is not what it was`
  }
  const inRecord = (doc, text) => [...written].some(([file, record]) => isRecord(file) && record.includes(text) && (doc === REGISTER || record.includes(`## ${doc}\n`)))
  for (const [, doc] of changed.filter(([, file]) => hasHeader(file))) {
    const [was, is, first] = [at(old, doc), at(made, doc), at(base, doc)]
    const rows = new Set()
    if (doc === FIXTURES) {
      const now = new Set(fixtureRows(is).map(({ line }) => line))
      for (const { key, line } of fixtureRows(was).filter((row) => !now.has(row.line))) {
        const file = fixtureFile(key)
        if (!(written.get(file) ?? at("main", file) ?? "").split("\n").includes(line)) return `${doc}: the row of ${key} is nowhere`
        rows.add(line)
      }
    }
    if (rest(doc, was, rows) !== rest(doc, is, new Set())) return `${doc} has another text below its history`
    const [own, kept, before] = [historyOf(was), historyOf(is), historyOf(first)]
    for (const row of own) {
      if (kept.some(({ key }) => key === row.key)) continue
      if (!inRecord(doc, row.text) && !onMain.has(doc, row)) return `${doc}: a row is nowhere: ${row.line.slice(0, 100)}`
    }
    // What a row was before the branch is there, but for one that the branch took away itself.
    for (const { key, line } of before) if (own.some((row) => row.key === key) && !kept.some((row) => row.key === key)) return `${doc}: a row that was there before the branch is gone: ${line.slice(0, 100)}`
  }
  return null
}

/** Writes `commit` again with these files on top of `parent`; `parent` itself when nothing is left of it. */
function again(commit, parent, files, index) {
  const need = (args, { input, env } = {}) => {
    const result = run(args, { input, env: { GIT_INDEX_FILE: index, ...env } })
    if (result.status !== 0) refuse(`git ${args[0]} failed: ${result.stderr.trim()}`)
    return result.stdout
  }
  need(["read-tree", commit])
  for (const [file, text] of files) need(["update-index", "--add", "--cacheinfo", `100644,${need(["hash-object", "-w", "--stdin"], { input: text }).trim()},${file}`])
  const tree = need(["write-tree"]).trim()
  const wasEmpty = git("rev-parse", `${commit}^{tree}`) === git("rev-parse", `${commit}^^{tree}`)
  if (!wasEmpty && tree === git("rev-parse", `${parent}^{tree}`)) return parent
  const [name, mail, date, by, byMail, byDate] = git("log", "-1", "--no-show-signature", "--format=%an%x00%ae%x00%aI%x00%cn%x00%ce%x00%cI", commit).split("\0")
  const env = { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: mail, GIT_AUTHOR_DATE: date, GIT_COMMITTER_NAME: by, GIT_COMMITTER_EMAIL: byMail, GIT_COMMITTER_DATE: byDate }
  const message = need(["log", "-1", "--no-show-signature", "--format=%B", commit]).replace(/\n$/, "")
  return need(["commit-tree", tree, "-p", parent, "-F", "-"], { input: message, env }).trim()
}

function takeable() {
  const begun = ["rebase-merge", "rebase-apply", "MERGE_HEAD", "CHERRY_PICK_HEAD"].find((name) => existsSync(git("rev-parse", "--git-path", name)))
  if (begun !== undefined) refuse(`a rebase or merge is not finished here (${begun}): end it, or \`git rebase --abort\`, then take, then rebase`)
  const branch = git("branch", "--show-current")
  if (branch === "" || branch === "main") refuse("run it on the branch whose rows are to be taken")
  const dirty = git("status", "--porcelain")
  if (dirty !== "") refuse(`commit first:\n${dirty}`)
  return branch
}

function take() {
  const branch = takeable()
  const onMain = mainHolds()
  const [head, base] = [git("rev-parse", "HEAD"), git("merge-base", "main", "HEAD")]
  const oneForm = at(base, TABLE) !== null && (filesAt(base, PROVENANCE).length > 0 || !onMain.fixtures)
  if (oneForm) return say("this branch began after the change of form: nothing to take")
  const commits = linesOf(git("rev-list", "--reverse", "--topo-order", `${base}..${head}`))
  if (commits.length === 0) return say("this branch has no commit of its own: nothing to take")
  const merges = linesOf(git("rev-list", "--merges", `${base}..${head}`))
  if (merges.length > 0) refuse(`the branch has a merge commit: ${merges[0].slice(0, 9)}`)
  const last = asRecords(base, head, onMain)
  if (last.faults.length > 0) refuse(last.faults.join("\n"))
  const dir = mkdtempSync(path.join(os.tmpdir(), "tsl-take-"))
  const dropped = []
  let made = base
  try {
    for (const commit of commits) {
      const next = again(commit, made, asRecords(base, commit, onMain).files, path.join(dir, "index"))
      const lost = lostIn(base, commit, next, onMain)
      if (lost !== null) refuse(`${git("log", "-1", "--format=%h %s", commit)}: ${lost}`)
      if (next === made) dropped.push(git("log", "-1", "--format=%h %s", commit))
      made = next
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
  if (made === head && last.left.length === 0) return say("this branch has no row of its own: nothing to take")
  git("update-ref", `refs/tsl/before-take/${branch}`, head)
  git("reset", "-q", "--keep", made)
  for (const file of last.records) console.log(`\n${file}\n${last.files.get(file).replace(/^/gm, "    ").trimEnd()}`)
  for (const { file, line } of last.taken) if (file !== undefined) console.log(`\n${file}\n    ${line}`)
  const list = (title, items) => items.length > 0 && console.log(`\n${title}\n${items.map((item) => `  ${item.length > 240 ? `${item.slice(0, 240)}…` : item}`).join("\n")}`)
  list("On main already, so not written again:", last.skipped)
  list("Commits of which nothing is left (only numbers of revisions):", dropped)
  list("LEFT TO YOU, changed or removed and not added, still in the branch as it was:", last.left)
  const numbers = last.taken.filter(({ text }) => /revision \d+\.\d+/i.test(text ?? "")).length
  console.log("")
  if (numbers > 0) say(`${numbers} of the rows name a revision by its number. The words are kept as they are; nobody gives those numbers any more`)
  say(`${last.taken.length} row(s) taken, ${commits.length - dropped.length} of ${commits.length} commits written again, nothing lost. Now: git rebase main, then --proof ${head.slice(0, 12)}`)
  if (last.left.length > 0) process.exitCode = 1
}

const countOf = (text) => {
  const count = new Map()
  for (const line of text.split("\n")) count.set(line, (count.get(line) ?? 0) + 1)
  return count
}

/**
 * After the rebase: is all of the branch as it was at `old`, and all of main, in HEAD, and is what the branch took out not back? It compares which lines a document
 * has, not where: a line that landed at another place, or once where it was twice, is not seen.
 */
function proof(old) {
  const onMain = mainHolds()
  const head = git("rev-parse", "HEAD")
  const [main, base] = [git("merge-base", "main", head), git("merge-base", "main", old)]
  if (at(main, TABLE) === null) refuse("the branch does not stand on the new form yet: rebase it onto main first")
  const faults = []
  const own = new Map(filesAt(head, RECORDS, PROVENANCE).map((file) => [file, at(head, file)]))
  // The file of a fixture as a commit has it, or as its row in the table of the older form would be.
  const rows = [base, old].map((commit) => new Map(fixtureRows(at(commit, FIXTURES) ?? "").map((row) => [fixtureFile(row.key), writeFixture(row)])))
  const back = []
  for (const file of filesAt(main, RECORDS, PROVENANCE)) {
    const theirs = at(main, file)
    const [first, was] = [base, old].map((commit, index) => at(commit, file) ?? rows[index].get(file))
    // A row that main has as the branch found it is the branch's to change or to take out; when both changed it, a person has to look.
    const branchs = file.startsWith(PROVENANCE) && first === theirs
    if (own.get(file) === theirs) {
      if (branchs && was === undefined) back.push(file)
    } else if (!(branchs && own.get(file) === was)) faults.push(`of main: ${file} is ${own.has(file) ? "another one" : "gone"}`)
  }
  if (at(main, TABLE) !== at(head, TABLE)) faults.push(`of main: ${TABLE} is another one`)
  const said = (doc, text) => [...own].some(([file, record]) => isRecord(file) && record.includes(text) && (doc === REGISTER || record.includes(`## ${doc}\n`)))
  const count = { rows: 0, lines: 0 }
  for (const doc of linesOf(git("diff", "--name-only", "--no-renames", base, old)).filter(hasHeader)) {
    const [first, was, now] = [at(base, doc) ?? "", at(old, doc) ?? "", at(head, doc) ?? ""]
    for (const row of historyOf(was)) {
      if (historyOf(first).some(({ key }) => key === row.key)) continue
      count.rows += 1
      if (row.text === null || !(said(doc, row.text) || onMain.has(doc, row))) faults.push(`of the branch: ${doc}: ${row.line.slice(0, 160)}`)
    }
    const [had, has] = [new Set(first.split("\n")), new Set(now.split("\n"))]
    for (const line of was.split("\n")) {
      if (had.has(line) || labelOf(line) !== null) continue
      count.lines += 1
      const inFile = doc === FIXTURES && line.startsWith("|") && (own.get(fixtureFile(line.split("|")[1].trim())) ?? "").split("\n").includes(line)
      if (!has.has(line) && !inFile) faults.push(`of the branch: ${doc}: ${line.slice(0, 160)}`)
    }
  }
  // A line that the branch took out is out: whoever keeps both sides of a conflict has it back beside its replacement. Main may have added copies of it.
  for (const doc of linesOf(git("diff", "--name-only", "--no-renames", base, old)).filter(hasHeader)) {
    const [first, was, main_, now] = [base, old, main, head].map((commit) => countOf(at(commit, doc) ?? ""))
    for (const [line, times] of now) {
      if (!first.has(line) || was.has(line) || labelOf(line) !== null) continue
      if (times > Math.max(0, (main_.get(line) ?? 0) - first.get(line))) back.push(`${doc}: ${line.slice(0, 160)}`)
    }
  }
  // Of main a branch may lack only the lines that it took out itself.
  for (const doc of linesOf(git("diff", "--name-only", "--no-renames", main, head)).filter(hasHeader)) {
    const [has, was, first] = [head, old, base].map((commit) => new Set((at(commit, doc) ?? "").split("\n")))
    for (const line of (at(main, doc) ?? "").split("\n")) if (!has.has(line) && !(first.has(line) && !was.has(line))) faults.push(`of main: ${doc}: ${line.slice(0, 160)}`)
  }
  for (const fault of faults) console.error(`spec-changes: MISSING ${fault}`)
  for (const fault of back) console.error(`spec-changes: BACK AGAIN, though the branch took it out: ${fault}`)
  if (faults.length + back.length > 0) process.exitCode = 1
  else say(`nothing is missing: ${count.rows} history row(s) and ${count.lines} other line(s) of the branch, and everything of main`)
}

// --- the change of form -------------------------------------------------------------------------

function moveFixtures() {
  const text = read(FIXTURES)
  const rows = fixtureRows(text)
  if (rows.length === 0) refuse("it is made already")
  const reads = rows.filter(({ line }) => line.includes("**Deviates from"))
  if (reads.length > 0) refuse(`the verify report reads "Deviates from" in ${FIXTURES}, and would lose what it says of ${reads.map(({ key }) => key).join(", ")}: T-P6-439 first`)
  const files = new Map(rows.map((row) => [fixtureFile(row.key), writeFixture(row)]))
  if (files.size !== rows.length) refuse("two rows would have one file")
  for (const [file, own] of files) put(file, own)
  const all = text.split("\n")
  const head = all.findIndex((line) => /^\| Fixture +\|/.test(line))
  const pointer = "Each fixture has a file of its own in [provenance/](provenance/), with one row: the fixture, its kind, the ids that own it, what makes it deterministic, how it was born."
  put(FIXTURES, [...all.slice(0, head), pointer, ...all.slice(head + 2 + rows.length)].join("\n"))
  say(`${files.size} rows are files in ${PROVENANCE}`)
}

function moveSpec() {
  if (existsSync(TABLE)) refuse("it is made already")
  const sections = documentsHere().map((doc) => ({ doc, all: read(doc).split("\n") }))
    .map((entry) => ({ ...entry, lines: entry.all.filter((line) => labelOf(line) !== null) })).filter(({ lines }) => lines.length > 0)
    .sort((a, b) => Number(b.doc === REGISTER) - Number(a.doc === REGISTER) || (a.doc < b.doc ? -1 : 1))
  for (const { doc, all } of sections) {
    const first = all.findIndex((line) => labelOf(line) !== null)
    put(doc, [...all.slice(0, first), pointerOf(doc), ...all.slice(first).filter((line) => labelOf(line) === null)].join("\n"))
  }
  const old = writeOld(sections)
  put(OLD, old)
  const last = rowOf(sections[0].lines.find((line) => rowOf(line) !== null)).number
  put(TABLE, newTable(old, last))
  say(`${sections.reduce((sum, { lines }) => sum + lines.length, 0)} lines of ${sections.length} documents are in ${OLD}; the next number is the one after ${last}`)
}

function move(part) {
  const dirty = git("status", "--porcelain")
  if (dirty !== "") refuse(`commit first:\n${dirty}`)
  if (part === "spec") moveSpec()
  else if (part === "fixtures") moveFixtures()
  else refuse("--move spec, or --move fixtures")
}

const [flag, argument, ...more] = process.argv.slice(2)
const commands = { "--check": [0, check], "--write": [0, write], "--take": [0, take], "--proof": [1, proof], "--move": [1, move] }
const [count, command] = commands[flag] ?? []
if (command === undefined || more.length > 0 || (argument === undefined) !== (count === 0)) {
  console.log(read(import.meta.filename).split("*/")[0].replace(/^#!.*\n\/\*\*\n|^ \* ?/gm, "").trimEnd())
  process.exitCode = flag === "--help" ? 0 : 2
} else {
  try {
    process.chdir(git("rev-parse", "--show-toplevel"))
    command(argument)
  } catch (error) {
    if (!(error instanceof Refused)) throw error
    console.error(`spec-changes: REFUSED: ${error.message}`)
    process.exitCode = 3
  }
}
