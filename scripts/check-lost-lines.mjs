import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import path from "node:path"
import { pathToFileURL } from "node:url"

/**
 * What a rebase or a join lost (T-P6-599): the lines and the tests of main that the tree of a branch, or the joined tree of several, does not have.
 *
 * On 2026-12-29 a helper that resolved conflicts cut three test files by 817 lines, and in another stack one line of T-P6-455 fell out of
 * `module-init.ts`: a program that main refuses was accepted. Types and all lists stayed green both times.
 *
 *   node scripts/check-lost-lines.mjs <task-id>... [--main <commit>] [--head <commit>]
 *
 * LINES. In each file that the branch changed: a line that main got after the FIRST base of the task and that is not in the tree is lost, and one that
 * main deleted since and that is there again is back. Not after the last base: a line that an earlier rebase lost looks like one that the author
 * deleted. The first base is sought over all commits of the task that git still knows, by its number, since the title of a commit can change.
 * A line is not lost when it moved, or when the text that stands in its place has all its words and signs in their order (it was only extended).
 *
 * TESTS. A test file that is on main and not in the tree, or has fewer rows (`it(`, `test(`, with `.each` and the like). A renamed one is judged under its new name.
 *
 * What is lost on purpose a commit of the branch says, with a line in its message as this script prints it: `Removes-lines: <file> <hash>...`, with the
 * hash of each line, and `Removes-tests: <file> <how many rows>`. So a line that is lost later is red again, and a joined tree needs no word of its own.
 *
 * Not looked at: files that are made again and compared (recordings, goldens, reports, the Lean of the corpus) and those of the plan.
 */

const SOURCE = /\.(?:[cm]?[jt]sx?|lean|md|json|toml|feature|c)$/
const MADE = /^(?:\.plan|\.tasks|\.reports|fixtures\/golden|lean\/TsLeanCorpus|packages\/translate\/test\/recorded|packages\/cli\/test\/golden)\/|^lean\/TsLean\/Examples\/EmittedLoops\.lean$|^pnpm-lock\.yaml$/
export const isJudged = (file) => SOURCE.test(file) && !MADE.test(file)
export const isTestFile = (file) => /\.test\.[cm]?tsx?$/.test(file)

/** The words and the signs of a line. */
const tokens = (text) => text.match(/[\p{L}\p{N}_$]+|[^\s\p{L}\p{N}_$]/gu) ?? []
const holds = (whole, part) => {
  let at = 0
  for (const token of whole) if (token === part[at]) at++
  return at === part.length
}

/** Does a line say anything by itself? Not `})` or `*\/`. */
const speaks = (line) => /[\p{L}\p{N}]/u.test(line)
const linesOf = (text) => (text ?? "").split("\n").map((line) => line.trim())
const countOf = (lines) => {
  const counts = new Map()
  for (const line of lines) counts.set(line, (counts.get(line) ?? 0) + 1)
  return counts
}

/** How many lines beside each other can hold a line of main that was extended and then broken. */
const BROKEN_INTO = 4
/** A shorter line is in many places, so the same text elsewhere does not say that it moved. */
const MOVES_FROM = 6

/**
 * The hunks of `git diff -U0`: `[{ file, minus, plus }]`, with the trimmed lines; `file` is the name in the tree, or the old one of a file that is gone.
 */
export function hunksOf(diff) {
  const hunks = []
  let [from, to, hunk] = [null, null, null]
  for (const line of diff.split("\n")) {
    if (line.startsWith("diff --git ")) hunk = null
    else if (hunk === null && line.startsWith("--- ")) from = line === "--- /dev/null" ? null : line.slice(6)
    else if (hunk === null && line.startsWith("+++ ")) to = line === "+++ /dev/null" ? null : line.slice(6)
    else if (line.startsWith("@@ ")) hunks.push((hunk = { file: to ?? from, was: from, minus: [], plus: [] }))
    else if (hunk !== null && line.startsWith("-")) hunk.minus.push(line.slice(1).trim())
    else if (hunk !== null && line.startsWith("+")) hunk.plus.push(line.slice(1).trim())
  }
  return hunks
}

/**
 * The lines of one file that are lost, and those that are back. `hunks`: its hunks from main to the tree; `base`, `main` and `tree`: its text at each
 * (null where there is none); `added`: how often each line is added anywhere in the tree.
 */
export function judgeFile({ hunks, base, main, tree, added }) {
  const [old, now, here] = [base, main, tree].map((text) => countOf(linesOf(text)))
  const [lost, back] = [[], []]
  for (const { minus, plus } of hunks) {
    const places = plus.map((_, i) => tokens(plus.slice(i, i + BROKEN_INTO).join(" ")))
    for (const line of minus) {
      if (!speaks(line) || (now.get(line) ?? 0) <= (old.get(line) ?? 0) || (here.get(line) ?? 0) >= now.get(line)) continue
      const words = tokens(line)
      if (words.length >= MOVES_FROM && added.get(line) > 0) continue
      if (places.some((place) => holds(place, words))) continue
      lost.push(line)
    }
    for (const line of plus) {
      // Main had it once, at the base, and nowhere now: a line that stands in many places says nothing.
      if (speaks(line) && tokens(line).length >= MOVES_FROM && old.get(line) === 1 && !now.has(line)) back.push(line)
    }
  }
  return { lost, back }
}

/** How many rows a test file has. A row that `.each` makes many of is one. */
export const rowsOf = (text) => ((text ?? "").match(/(?<![\w$.])(?:it|test)(?:\.\w+(?:\([^()\n]*\))?)*\s*[(`]/g) ?? []).length

/** By which name a commit says that a line is lost, or back, on purpose. */
export const hashOf = (line, kind = "lost") => createHash("sha256").update(`${kind} ${line}`).digest("hex").slice(0, 8)

/** What the messages of commits say was removed on purpose: `lines`, `Map(file, Set(hash))`, and `tests`, `Map(file, rows)`, all commits together. */
export function namedIn(messages) {
  const [lines, tests] = [new Map(), new Map()]
  for (const [, word, file, rest] of messages.matchAll(/^Removes-(lines|tests): +(\S+) +([\da-f]+(?: +[\da-f]+)*)[ \t]*$/gm)) {
    if (word === "lines") lines.set(file, new Set([...(lines.get(file) ?? []), ...rest.split(/ +/)]))
    else if (/^\d+$/.test(rest)) tests.set(file, (tests.get(file) ?? 0) + Number(rest))
  }
  return { lines, tests }
}

const git = (root) => (...args) => {
  const { status, stdout, stderr, error } = spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 2 ** 30, timeout: 100_000 })
  if (error !== undefined || status !== 0) throw new Error(`git ${args.join(" ").slice(0, 200)}: ${error?.message ?? stderr}`)
  return stdout
}

/** The text of each `commit:file`, null where there is none, asked in one call. */
function textsOf(root, names) {
  const wanted = [...new Set(names)]
  const { stdout, error } = spawnSync("git", ["cat-file", "--batch"], { cwd: root, input: wanted.map((name) => `${name}\n`).join(""), maxBuffer: 2 ** 30, timeout: 100_000 })
  if (error !== undefined) throw error
  const texts = new Map()
  let at = 0
  for (const name of wanted) {
    const end = stdout.indexOf(10, at)
    const size = / blob (\d+)$/.exec(stdout.toString("utf8", at, end))?.[1]
    at = end + 1
    texts.set(name, size === undefined ? null : stdout.toString("utf8", at, at + Number(size)))
    if (size !== undefined) at += Number(size) + 1
  }
  return texts
}

/** The tasks that the title of a commit names: `T-P6-565, T-P6-529: …`. */
export const tasksOf = (title) => /^((?:T-[A-Z0-9]+-\d+)(?:, T-[A-Z0-9]+-\d+)*):/.exec(title)?.[1].split(", ") ?? []

/**
 * Where each of `tasks` first stood on main, `Map(task, commit)`: the oldest base of any of its commits that git knows, those of old rebases in the logs
 * of the branches too. One that has no commit outside of main is not in it.
 */
export function firstBases(root, tasks, main) {
  const run = git(root)
  const onMain = new Map(run("rev-list", "--first-parent", main).split("\n").map((commit, i) => [commit, i]))
  const parents = new Map(tasks.map((task) => [task, new Set()]))
  for (const line of run("log", "--all", "--reflog", "HEAD", "--format=%H%x09%P%x09%s").split("\n")) {
    const [commit, above, title = ""] = line.split("\t")
    const of = tasksOf(title).filter((task) => parents.has(task))
    if (of.length === 0 || onMain.has(commit)) continue
    for (const task of of) parents.get(task).add(above.split(" ")[0])
  }
  const known = new Map()
  const baseOf = (commit) => {
    if (onMain.has(commit)) return commit
    if (!known.has(commit)) known.set(commit, spawnSync("git", ["merge-base", main, commit], { cwd: root, encoding: "utf8", timeout: 100_000 }).stdout.trim())
    return known.get(commit)
  }
  const depth = (commit) => onMain.get(commit) ?? -1
  const found = new Map()
  for (const [task, commits] of parents) {
    const bases = [...commits].filter((commit) => commit !== "").map(baseOf).filter((commit) => onMain.has(commit))
    if (bases.length > 0) found.set(task, bases.reduce((a, b) => (depth(b) > depth(a) ? b : a)))
  }
  return { bases: found, older: (a, b) => (depth(a) >= depth(b) ? a : b) }
}

/**
 * What the tree at `head` lost of `main`: `[{ file, tasks, base, lost, back }]`, and of the tests `[{ file, was, left, there }]`. What a commit
 * between the two names is in neither; `named` counts it.
 */
export function lostIn(root, tasks, { main = "main", head = "HEAD" } = {}) {
  const run = git(root)
  const at = run("merge-base", main, head).trim()
  const { bases, older } = firstBases(root, tasks, at)
  const named = namedIn(run("log", "--format=%B", `${at}..${head}`))
  const hunks = hunksOf(run("-c", "core.quotepath=off", "diff", "--no-color", "--no-ext-diff", "-U0", "-M", at, head)).filter(({ file }) => isJudged(file))
  const added = countOf(hunks.flatMap(({ plus }) => plus))
  const files = new Map()
  for (const hunk of hunks) files.set(hunk.file, [...(files.get(hunk.file) ?? []), hunk])
  // The tasks whose commits changed the file; a commit without a task speaks for all of them.
  const by = new Map()
  let of = []
  for (const line of run("-c", "core.quotepath=off", "log", "--format=%x00%s", "--name-only", "--no-renames", `${at}..${head}`).split("\n")) {
    if (line.startsWith("\0")) of = tasksOf(line.slice(1)).filter((task) => bases.has(task))
    else if (line !== "") by.set(line, new Set([...(by.get(line) ?? []), ...(of.length === 0 ? bases.keys() : of)]))
  }
  const rows = [...files].map(([file, own]) => {
    const was = own[0].was ?? file
    const who = [...new Set([...(by.get(file) ?? []), ...(by.get(was) ?? [])])].sort()
    return { file, was, own, who, base: who.map((task) => bases.get(task)).reduce((a, b) => (a === undefined ? b : older(a, b)), undefined) ?? at }
  })
  const gone = run("-c", "core.quotepath=off", "diff", "--name-status", "-M", at, head).split("\n").map((line) => line.split("\t")).filter(([, file]) => file !== undefined && isTestFile(file))
  const texts = textsOf(root, [...rows.flatMap(({ file, was, base }) => [`${base}:${was}`, `${at}:${was}`, `${head}:${file}`]), ...gone.flatMap(([, file, to]) => [`${at}:${file}`, `${head}:${to ?? file}`])])
  const lines = []
  let count = 0
  for (const { file, was, own, who, base } of rows) {
    const judged = judgeFile({ hunks: own, base: texts.get(`${base}:${was}`), main: texts.get(`${at}:${was}`), tree: texts.get(`${head}:${file}`), added })
    const open = (kind) => judged[kind].filter((line) => !named.lines.get(file)?.has(hashOf(line, kind)))
    const [lost, back] = [open("lost"), open("back")]
    count += judged.lost.length + judged.back.length - lost.length - back.length
    if (lost.length + back.length > 0) lines.push({ file, tasks: who, base, lost, back })
  }
  const tests = gone.flatMap(([, file, to = file]) => {
    const [was, left] = [rowsOf(texts.get(`${at}:${file}`)), rowsOf(texts.get(`${head}:${to}`))]
    const there = texts.get(`${head}:${to}`) !== null
    return texts.get(`${at}:${file}`) !== null && (!there || left < was) ? [{ file: to, was, left, there }] : []
  })
  const open = tests.filter(({ file, was, left }) => was - left > (named.tests.get(file) ?? -1))
  return { lines, tests: open, named: count + tests.length - open.length, bases }
}

const cut = (line) => (line.length > 220 ? `${line.slice(0, 220)}…` : line)

export function main(argv, root = process.cwd()) {
  const [tasks, options] = [[], {}]
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--main" || argv[i] === "--head") options[argv[i].slice(2)] = argv[++i]
    else if (/^T-[A-Z0-9]+-\d+$/.test(argv[i])) tasks.push(argv[i])
    else return void console.error(`check-lost-lines: ${argv[i]} is no task: node scripts/check-lost-lines.mjs <task-id>... [--main <commit>] [--head <commit>]`) ?? 2
  }
  if (tasks.length === 0) return void console.error("check-lost-lines: which tasks? node scripts/check-lost-lines.mjs <task-id>...") ?? 2
  const { lines, tests, named, bases } = lostIn(root, tasks, options)
  for (const { file, lost, back, tasks: who, base } of lines) {
    console.log(`\n${file} (${who.join(", ")}, first on ${base.slice(0, 9)})`)
    for (const line of lost) console.log(`  LOST  ${cut(line)}`)
    for (const line of back) console.log(`  BACK  ${cut(line)}`)
    console.log(`  on purpose: Removes-lines: ${file} ${[...new Set([...lost.map((line) => hashOf(line)), ...back.map((line) => hashOf(line, "back"))])].join(" ")}`)
  }
  for (const { file, was, left, there } of tests) console.log(`\n${file}\n  TESTS ${there ? `${left} of the ${was} rows that main has` : `the file is gone, with ${was} rows`}\n  on purpose: Removes-tests: ${file} ${was - left}`)
  const said = `${[...bases].map(([task, base]) => `${task} since ${base.slice(0, 9)}`).join(", ") || "no commit of these tasks outside main"}${named === 0 ? "" : `; ${named} named by a commit`}`
  if (lines.length + tests.length === 0) return void console.log(`check-lost-lines: nothing of main is lost (${said})`) ?? 0
  console.error(`\ncheck-lost-lines: ${lines.reduce((sum, { lost, back }) => sum + lost.length + back.length, 0)} line(s) in ${lines.length} file(s), ${tests.length} test file(s) (${said}).
LOST: main got this line after the task began, and it is not here. BACK: main deleted it since, and it is here again. Read each: a rebase or a join may have
dropped it. Where it is right, say so in the message of a commit of the branch, with the line printed above (PROTOCOL §9.2).`)
  return 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = main(process.argv.slice(2))
