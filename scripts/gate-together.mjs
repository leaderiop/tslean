/**
 * One gate for several finished branches (T-P6-443, PROTOCOL §9.2). Run it in a worktree of its own, on a branch whose name begins with `tsl/together`:
 *
 *   git worktree add -b tsl/together ../tsl-together main
 *   node scripts/gate-together.mjs <branch>...            judge them together; land nothing
 *   node scripts/gate-together.mjs --merge <branch>...    and land what is green
 *
 * A branch is `tsl/T-P6-1-name`, or `name=T-P6-1,T-P6-2` when its name holds no task, or not all. Each task has to be `done` on its branch. The
 * branches themselves are only read: what moves is the branch `tsl/together`.
 *
 * 1. They are stacked onto main, critical-path first, a branch after those it stands on or depends on. Each rebase has the proof of
 *    scripts/lib/gate-rebase.mjs. A branch goes out when it is in conflict, holds commits of a task that is not given, or changes a file outside the
 *    touches of its own tasks, and so does one that has to land alone: it changes files that no rule knows as another one here does, or the packages to
 *    install, and there is a branch below it. One that changes the packages is the lowest: nothing runs on a tree before its packages are installed (T-P6-738). A branch that stands on another one here is moved with its own commits only, from the old tip of that one to its new one. When a branch
 *    goes out now, nothing is run and nothing lands: the command says why and stops. `--go-on` judges the others without it.
 *    All of this is asked of every branch before the first command of 2 runs, and again above a branch behind which one of them wrote.
 * 2. Behind each branch the commands that write files run again, if it changes what they read (`MAKERS` in scripts/lib/gate-rules.mjs). What moves,
 *    moved with that branch, since the tree below it was up to date. Lines that claim nothing are committed behind it. Any other line needs a person:
 *    the branch goes out with the lines, and `--moved <task>:<sum>` says that these have been read, in the files as they were then: after main has moved them it is asked again. A file that is old on main already is the fault
 *    of none of them: it stops. What a command said of a tree is kept in the worktree: the next start does not run it on the same tree.
 *    The check-steps that make files for minutes are the preparation of a round (T-P6-794): `node scripts/run-generators.mjs --long`, here or in any other worktree with the same tree. The first
 *    gate of a command does not start while one that the branches ask for has no result, and nothing goes round that. What they move here is taken by the next command, as above.
 * 3. scripts/gate.mjs judges the tree of all of them, once.
 * 4. A check that is red a second time goes to the branch at fault: the only one that changes what the check reads, or the one found by halving, with
 *    that check alone. It goes out with those that stand on it, its log is kept, and the rest is judged again, which repeats only what the difference
 *    can affect. At the end the check is asked again on main, or on that branch alone: two that are wrong only together are called that.
 * 5. `scripts/gate.mjs --merge` lands the tree that was judged. Each task keeps its commits, side by side, and the command that reverts them is printed.
 *
 * main is never locked while they are judged. Code that reaches it meanwhile, a repair above all, lands first, and they are stacked again on top.
 *
 * The last line that this command prints itself names once more who went out, also when it refuses or is ended by a signal (T-P6-633).
 *
 * `--without <landing>:<sum>`, `--whole-front` and `--suite <name>` are those of scripts/gate.mjs. Exit codes: 0 all are green, or landed; 1 a branch went out, and the others
 * are green or landed; 2 usage; 3 refused, nothing landed (or the message says that they have); 128 and its number for a signal.
 */
import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { setTimeout } from "node:timers/promises"
import { parseArgs } from "node:util"
import { processStart } from "./lib/check-slots.mjs"
import { leftFiles } from "./lib/left-files.mjs"
import { asksForInstall, changedPaths, codeOnMain, git as gitIn, readJson, recordsOf, refuse, Refused, requireCommitted, runs } from "./lib/gate-paths.mjs"
import { landingQuestion, notAnAnswer, notReady, onMain, rebaseOnto } from "./lib/gate-rebase.mjs"
import { madeAnswers, recorded } from "./lib/made-record.mjs"
import { affecting, asksFor, CHECKS, FRONT_SUITE, isPlan, MAKERS, matchesAny, notASuite, pick, unknownPaths } from "./lib/gate-rules.mjs"
import { primaryCheckout } from "./lib/main-lock.mjs"
import { storeOptions } from "./lib/package-store.mjs"
import { withoutTools } from "./lib/required-tools.mjs"
import { touchesDiff } from "./check-plan.mjs"

const say = (message) => console.log(`together: ${message}`)
const root = gitIn(process.cwd(), "rev-parse", "--show-toplevel")
process.chdir(root)
const git = (...args) => gitIn(root, ...args)
const records = recordsOf(root)
const LOCK = path.join(records, "together.lock")
const me = { pid: process.pid, started: processStart(process.pid) }
const TASK = /\bT-(?:[A-Z][A-Z0-9]*-)+\d+[a-z]?\b/
const MAX_MOVES = 5
/** `scripts/gate.mjs --only` had nothing to run on that tree. */
const NOTHING_RAN = 4

function options() {
  const flag = { type: "boolean", default: false }
  const list = { type: "string", multiple: true, default: [] }
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: { merge: flag, "whole-front": flag, "go-on": flag, moved: list, without: list, suite: list, help: flag } })
    const wrong = notAnAnswer(values.without) ?? notASuite(values.suite)
    if (wrong !== null) throw new Error(wrong)
    return { ...values, branches: positionals }
  } catch (error) {
    console.error(`together: ${error.message}; node scripts/gate-together.mjs --help`)
    process.exit(2)
  }
}

// --- children ----------------------------------------------------------------

const running = new Set()
/** The exit code once a signal ends this. It goes only when the gate that it started is gone: until then the lock holds, and no second one stacks other branches under the checks. */
let ending = null
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    ending ??= 128 + os.constants.signals[signal]
    for (const child of running) child.kill("SIGTERM") // a gate ends its checks itself
    if (running.size === 0) process.exit(ending)
  })
}
/** Resolves to the exit code. What it prints goes to our own output. */
function run([program, ...args]) {
  mkdirSync(path.join(root, ".tmp"), { recursive: true })
  const child = spawn(program, args, { cwd: root, env: { ...process.env, TMPDIR: path.join(root, ".tmp") }, stdio: ["ignore", "inherit", "inherit"] })
  running.add(child)
  if (ending !== null) child.kill("SIGTERM")
  return new Promise((resolve, reject) => {
    child.on("error", reject)
    child.on("exit", (code) => {
      running.delete(child)
      if (ending !== null) return void (running.size === 0 && process.exit(ending))
      resolve(code ?? 1)
    })
  })
}
const gate = (...args) => run([process.execPath, "scripts/gate.mjs", ...args])

const stressRecord = () => readJson(path.join(records, "front-stress.json"))
/** The stress part of the front suite outlives the gate that started it and reads this worktree: nothing may change under it. */
async function atRest() {
  const still = () => stressRecord()?.ok === null && runs(stressRecord())
  if (still()) say("the stress part of the front suite reads this worktree: waiting for its end")
  while (still()) await setTimeout(1000)
}

// --- the branches --------------------------------------------------------------

/** For each file of `task` on `commit`, what reads a field of its front matter. */
function plansOf(commit, task) {
  const files = git("ls-tree", "-r", "--name-only", commit, ".plan", ".tasks").split("\n").filter((file) => path.basename(file).startsWith(`${task}-`) && file.endsWith(".md"))
  return files.map((file) => {
    const text = git("show", `${commit}:${file}`).split(/^---$/m)[1] ?? ""
    return (name) => new RegExp(`^${name}: *(.*)$`, "m").exec(text)?.[1] ?? ""
  })
}

function read(argument) {
  const [branch, given] = argument.split("=")
  const tasks = given?.split(",").filter(Boolean) ?? [TASK.exec(branch)?.[0]].filter(Boolean)
  if (tasks.length === 0) refuse(`${branch} names no task: ${branch}=T-…,T-…`)
  const head = git("rev-parse", "--verify", `${branch}^{commit}`)
  const plans = tasks.map((task) => {
    const found = plansOf(head, task)
    if (found.length !== 1) refuse(`${found.length} task files of ${task} on ${branch}`)
    const field = found[0]
    if (field("status") !== "done") refuse(`${task} is ${field("status")}, not done, on ${branch}`)
    return { urgent: field("priority") === "critical-path", needs: field("depends_on").match(new RegExp(TASK, "g")) ?? [] }
  })
  const installs = changedPaths(root, git("merge-base", "main", head), head).some(asksForInstall)
  return { branch, tasks, name: tasks.join(", "), head, tip: head, installs, urgent: plans.some(({ urgent }) => urgent), needs: plans.flatMap(({ needs }) => needs) }
}

/** The entries in the order in which they land, each with `after`, those of them that have to be there before it. */
function ordered(entries) {
  for (const [at, entry] of entries.entries()) {
    const twice = entries.slice(0, at).find((other) => other.head === entry.head || other.tasks.some((task) => entry.tasks.includes(task)))
    if (twice !== undefined) refuse(`${twice.branch} and ${entry.branch}: a branch or a task is given twice`)
  }
  const contains = (upper, lower) => git("merge-base", upper.head, lower.head) === lower.head
  /** The branch that `entry` was built on: the one that holds all the others below it. */
  const lowerOf = (entry) => {
    const below = entries.filter((other) => other !== entry && contains(entry, other))
    return below.find((one) => below.every((other) => contains(one, other)))
  }
  const given = entries.flatMap(({ tasks }) => tasks)
  const open = entries.map((entry) => ({
    ...entry,
    given,
    lower: lowerOf(entry),
    after: entries.filter((other) => other !== entry && (contains(entry, other) || other.tasks.some((task) => entry.needs.includes(task)))).map(({ name }) => name),
  }))
  const done = []
  while (open.length > 0) {
    const ready = open.filter(({ after }) => after.every((name) => done.some((entry) => entry.name === name)))
    if (ready.length === 0) refuse(`${open.map(({ name }) => name).join(" and ")} wait for each other`)
    const next = ready.find(({ installs }) => installs) ?? ready.find(({ urgent }) => urgent) ?? ready[0]
    done.push(next)
    open.splice(open.indexOf(next), 1)
  }
  return done
}
const describe = ({ name, urgent, installs, after }) => {
  const why = [installs ? "changes the packages" : "", urgent ? "critical-path" : "", after.length > 0 ? `after ${after.join(", ")}` : ""].filter(Boolean).join(", ")
  return why === "" ? name : `${name} (${why})`
}

// --- the stack -----------------------------------------------------------------

const JOINT = git("branch", "--show-current")
const treeOf = (commit) => git("rev-parse", `${commit}^{tree}`)

// --- the packages of the tree (T-P6-738) -----------------------------------------
// This worktree has one `node_modules`, and here many trees are made and judged. Whatever runs on a tree with the packages of another one says nothing about it.

const INSTALLED = path.join(records, "installed.json")
/** What `pnpm install` reads of the tree of `commit`. */
const packagesOf = (commit) => createHash("sha256").update(git("ls-tree", "-r", commit).split("\n").filter((line) => asksForInstall(line.split("\t").at(-1))).join("\n")).digest("hex")
const textOf = (file) => (existsSync(path.join(root, file)) ? readFileSync(path.join(root, file), "utf8") : null)
/** What the packages here were made from. Without a note of ours a person has installed them, for the tree that was here at the start. A note without a value is of an installation that did not end. */
let installed = null
function lookAtPackages() {
  const note = readJson(INSTALLED)
  installed = textOf("node_modules/.pnpm/lock.yaml") !== textOf("pnpm-lock.yaml") ? null : note ? note.packages : packagesOf("HEAD")
}

/** Installs the packages of the tree of now from nothing, if others are here. To be called before anything runs on a tree. */
async function requirePackages() {
  const packages = packagesOf("HEAD")
  if (packages === installed) return
  await atRest()
  say(`this tree has other packages than those installed: installing them, on ${git("rev-parse", "--short", "HEAD")}`)
  installed = null
  writeFileSync(INSTALLED, JSON.stringify({ packages: null }))
  const inPackages = path.join(root, "packages")
  for (const place of [root, ...(existsSync(inPackages) ? readdirSync(inPackages, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => path.join(inPackages, name)) : [])]) rmSync(path.join(place, "node_modules"), { recursive: true, force: true })
  if ((await run(["pnpm", "install", "--offline", "--frozen-lockfile", "--ignore-scripts", ...storeOptions(root)])) !== 0) refuse("the packages of this tree cannot be installed offline: read above. With `pnpm fetch` on that tree they are in the store")
  if ((await run([process.execPath, "scripts/same-installation.mjs", "--just-installed"])) !== 0) refuse("what was installed is not what the lock file of this tree asks for: read above")
  installed = packages
  writeFileSync(INSTALLED, JSON.stringify({ packages }))
  movesNothing = madeAnswers(root) // the old one has read what was installed before
}
const MANY = 20
/** The first of `lines`; all of them are in the file that it names when there are more. */
function excerpt(lines) {
  const rest = []
  if (lines.length > MANY) {
    const file = path.join(records, `moved-${createHash("sha256").update(lines.join("\n")).digest("hex").slice(0, 12)}.txt`)
    writeFileSync(file, `${lines.join("\n")}\n`)
    rest.push(`… and ${lines.length - MANY} more: read them all in ${file}`)
  }
  return [...lines.slice(0, MANY).map((line) => (line.length > 200 ? `${line.slice(0, 200)}…` : line)), ...rest].map((line) => `    ${line}`).join("\n")
}

/**
 * What moved in `files` between two commits, for a person to read: `{ files, lines }`, each group of lines below the place it stands at. A line that claims
 * nothing by the row of `maker` is left out, and so is a file that has no other.
 */
function claims(maker, files, from, to) {
  const found = files.map((file) => {
    const free = maker.writes.find(([pattern]) => matchesAny([pattern], file))[1]
    if (free === true) return []
    const diff = git("diff", "--unified=0", "--no-ext-diff", "--no-color", from, to, "--", file).split("\n")
    // Of a file that is no text there is only the name to see.
    if (!diff.some((line) => line.startsWith("@@"))) return [`${file}: another content`]
    const text = git("ls-tree", "--name-only", to, "--", file) === "" ? [] : git("show", `${to}:${file}`).split("\n")
    const groups = []
    for (const line of diff.slice(diff.findIndex((each) => each.startsWith("@@")))) {
      const [, start, count, inside] = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@ ?(.*)$/.exec(line) ?? []
      if (start !== undefined) {
        const above = text[Number(start) - (count === "0" ? 1 : 2)]?.trim()
        const names = [...new Set([inside, above])].filter(Boolean).map((name) => `"${name}"`)
        groups.push([`${file}, line ${start}${names.length > 0 ? `, below ${names.join(", ")}` : ""}:`])
      } else if (/^[+-]/.test(line) && (free === null || !free.test(line.slice(1)))) groups.at(-1).push(`  ${line}`)
    }
    return groups.filter(({ length }) => length > 1).flat()
  })
  return { files: files.filter((_, at) => found[at].length > 0), lines: found.flat() }
}

// The answers of the makers, for the next start in this worktree (T-P6-509). An answer holds for a tree that differs in the plan alone, and for the same
// command, Node, installed packages and variables of ours. The check behind a maker does not find an old answer: it gives an old tree, which can have its
// green record. A command that failed has no answer.
//
// That a maker moves nothing is kept by the content of all it reads, for every worktree and for `run-generators.mjs` too (T-P6-718, scripts/lib/made-record.mjs). A maker
// with a `step` has the record of its check-step instead.
const ANSWERS = path.join(records, "makers.kept")
let movesNothing = madeAnswers(root)
const KEPT = 60
const isThere = (commit) => {
  try {
    return git("cat-file", "-t", commit) === "commit"
  } catch (error) {
    if (error instanceof Refused) return false // git has dropped it: it is on no branch
    throw error
  }
}
function askedBy(maker, at) {
  // It runs with the packages of its tree ({@link requirePackages}).
  const lock = git("ls-tree", at, "--", "pnpm-lock.yaml") === "" ? null : createHash("sha256").update(`${git("show", `${at}:pnpm-lock.yaml`)}\n`).digest("hex")
  // `TSL_TEST_COMMAND` is another word for each command that a test starts, and only the helper of the tests reads it.
  const variables = Object.entries(process.env).filter(([name]) => (name.startsWith("TSL_") && name !== "TSL_TEST_COMMAND") || name === "TZ").sort()
  return createHash("sha256").update(JSON.stringify([process.version, maker.run, lock, variables])).digest("hex")
}
const answers = () => readJson(ANSWERS) ?? []
/** What the maker of the key `by` made of the tree of `at` before: `{ made }`, the commit with it, null for nothing; undefined when nobody asked. */
const answerOf = (by, at) =>
  answers().find((one) => one.by === by && isThere(one.at) && (one.made === null || isThere(one.made)) && changedPaths(root, one.at, at).every(isPlan))
function keepAnswer(by, at) {
  const head = git("rev-parse", "HEAD")
  writeFileSync(ANSWERS, JSON.stringify([{ by, at, made: head === at ? null : head }, ...answers()].slice(0, KEPT)))
}

/**
 * What `maker` changes on the commit `at`: `null` for nothing, `{ failed }`, or `{ files, lines, sum, commit }`, `lines` being those a person has to read. The
 * sum is of the whole files before and after: the same words at another place, or beside other lines, are another change, and a person reads it again.
 */
async function make(maker, at) {
  // On no branch: whoever goes on from another commit leaves nothing of it behind.
  git("switch", "-q", "--detach", at)
  const by = askedBy(maker, at)
  const known = answerOf(by, at)
  // The packages are in the key of what is kept, so they are those of this tree before the question.
  if (known === undefined) await requirePackages()
  if (known !== undefined) {
    say(`${maker.run.join(" ")}: not run, it has been asked on the same tree`)
    if (known.made !== null) git("cherry-pick", "--allow-empty", known.made)
  } else if (maker.step === undefined && movesNothing(maker) !== undefined) {
    say(`${maker.run.join(" ")}: not run, it moved nothing when all that it reads was the same`)
  } else {
    const code = await run(maker.step === undefined ? recorded(maker) : maker.run)
    git("add", "-A")
    if (git("diff", "--cached", "--name-only") !== "") git("commit", "-q", "-m", "made again")
    if (code !== 0) return { failed: true }
    keepAnswer(by, at)
  }
  const files = git("diff", "--name-only", "--no-renames", "-z", at, "HEAD").split("\0").filter(Boolean)
  if (files.length === 0) return null
  const outside = files.filter((file) => !matchesAny(maker.writes.map(([pattern]) => pattern), file))
  if (outside.length > 0) refuse(`${maker.run.join(" ")} wrote ${outside.join(", ")}, which its row in MAKERS does not name`)
  const commit = git("rev-parse", "HEAD")
  const read = claims(maker, files, at, commit)
  const contents = read.files.flatMap((file) => [at, commit].map((side) => git("ls-tree", side, "--", file)))
  return { files, lines: read.lines, commit, sum: createHash("sha256").update([...contents, ...read.lines].join("\n")).digest("hex").slice(0, 12) }
}

/** A file that is old on main itself is the fault of no branch. Asked only when something moved, once for each maker and commit of main. */
const madeOnMain = new Map()
async function requireFreshOnMain(maker, main) {
  const key = `${maker.check} ${main}`
  if (!madeOnMain.has(key)) madeOnMain.set(key, await make(maker, main))
  const moved = madeOnMain.get(key)
  if (moved?.failed) refuse(`${maker.run.join(" ")} fails on main alone: repair main first`)
  if (moved !== null) refuse(`${moved.files.join(", ")} is old on main, before any of these branches: repair main first\n${excerpt(moved.lines)}`)
}

const SUBJECT = new RegExp(`^(?:\\w+(?:\\([^)]*\\))?: )?((?:${TASK.source}(?:, | and )?)+)`)
/** Whose commits `entry` holds beside its own, by their `subjects`, and what to do; or null. */
function othersIn(entry, subjects, head) {
  const others = [...new Set(subjects.flatMap((subject) => SUBJECT.exec(subject)?.[1].match(new RegExp(TASK, "g")) ?? []))].filter((task) => !entry.tasks.includes(task))
  if (others.length === 0) return null
  const states = others.map((task) => `${task} (${plansOf(head, task)[0]?.("status") ?? "no task file"})`)
  const old = others.filter((task) => entry.given.includes(task))
  if (old.length > 0) return `it holds commits of ${states.join(", ")} too, and it does not stand on the branch of ${old.join(", ")} that is given, but on another state of it: rebase it onto that branch first`
  return `it holds commits of ${states.join(", ")} too, and they would land under its name: that task is finished first and given with its own branch, or with this one, ${entry.branch}=${[...entry.tasks, ...others].join(",")}`
}

/**
 * What `entry` brings between two commits and what is not its own, or null. The gate asks for the touches of all tasks together, so whether a file is
 * inside those of its own task is asked here, before a command adds what it writes.
 */
function foreign(entry, under, head) {
  const others = othersIn(entry, git("log", "--format=%s", `${under}..${head}`).split("\n"), head)
  if (others !== null) return others
  // It asks for the change since main; here that is the change of this branch alone, whose head the worktree has.
  const { code, outside, message } = touchesDiff(entry.tasks, { root, git: (args) => (args[0] === "merge-base" ? under : git(...args.map((arg) => (arg === "main...HEAD" ? `${under}..${head}` : arg)))) })
  return code === 0 ? null : `${message}${outside.length > 0 ? `: ${outside.join(", ")}` : ""}`
}

/** What {@link place} said, by the commit below and the tip: the second pass asks again only where a maker wrote below. */
const placed = new Map()

/** Puts `entry` on top of `layers`, main the first of them, without its makers: `{ ...entry, head, paths }`, or `{ out }`, why it cannot be there. */
function place(entry, layers, values) {
  const key = `${layers.at(-1).head} ${entry.tip}`
  if (!placed.has(key)) placed.set(key, placeNow(entry, layers, values))
  return placed.get(key)
}

function placeNow(entry, layers, values) {
  const main = layers[0].head
  const under = layers.at(-1).head
  git("switch", "-q", "-C", JOINT, entry.tip)
  // The old copy of the branch below counts as moved only when its new copy is there: what stands on it was built on that.
  const lower = layers.some(({ name }) => name === entry.lower?.name) ? entry.lower.tip : undefined
  const { refused, left } = rebaseOnto(root, under, lower)
  if (refused !== undefined) {
    // Very often it is in conflict for what it holds of another task.
    const base = lower ?? git("merge-base", under, entry.tip)
    const there = new Set(onMain(root, { base, before: entry.tip, main: under }))
    const subjects = git("log", "--format=%H %s", `${base}..${entry.tip}`).split("\n").filter((line) => !there.has(line.slice(0, 40))).map((line) => line.slice(41))
    const others = othersIn(entry, subjects, entry.tip)
    return { out: others === null ? refused : `${refused}. And ${others}` }
  }
  if (left.length > 0) say(`${entry.name}: left out, it is there already: ${left.join("; ")}`)
  const question = landingQuestion(root, { main, tasks: entry.tasks, without: values.without })
  if (question !== null) {
    say(`${entry.name}: ${question}`)
    return { out: "an earlier landing of it is not whole in what would land, and nobody has answered for that: what is missing and how to answer stand above" }
  }
  const head = git("rev-parse", "HEAD")
  const wrong = foreign(entry, under, head)
  if (wrong !== null) return { out: wrong }
  const paths = changedPaths(root, under, head)
  const install = paths.filter(asksForInstall)
  if (install.length > 0 && layers.length > 1) return { out: `it changes ${install.join(", ")}, and only the lowest branch may: ${layers.slice(1).map(({ name }) => name).join(", ")} ${layers.length === 2 ? "is" : "are"} below it` }
  const unknown = unknownPaths(paths)
  const other = layers.find((below) => unknownPaths(below.paths).length > 0)
  if (unknown.length > 0 && other !== undefined) return { out: `it changes ${unknown.join(", ")}, which no rule knows, as ${other.name} did: it lands alone` }
  return { ...entry, head, paths }
}

/** {@link place}, and behind it what the makers write there. */
async function layer(entry, layers, values) {
  const there = place(entry, layers, values)
  if (there.out !== undefined) return there
  const main = layers[0].head
  let { head } = there
  const paths = () => changedPaths(root, layers.at(-1).head, head)
  for (const maker of MAKERS) {
    if (!asksFor(maker, paths())) continue
    // Its check makes the files, in the gate: here is only what that has left ({@link takeLeft}).
    const inTheGate = maker.step !== undefined
    if (inTheGate && answerOf(askedBy(maker, head), head) === undefined) continue
    let moved = await make(maker, head)
    if (moved?.failed) moved = await make(maker, head) // once more: a full machine takes no branch out
    if (moved === null) continue
    const seen = moved.failed ? false : moved.lines.length === 0 || entry.tasks.some((task) => values.moved.includes(`${task}:${moved.sum}`))
    if (!seen && inTheGate) refuse(`${maker.check} makes ${moved.files.join(", ")} otherwise than committed. The new files are ready. Are they right? Then the same command with --moved ${entry.tasks[0]}:${moved.sum} commits them behind ${entry.name}, and only this check and those that read them run again. Nobody has asked whether they are old on main already.\n${excerpt(moved.lines)}`)
    if (!seen) await requireFreshOnMain(maker, main)
    if (moved.failed) return { out: `${maker.run.join(" ")} fails with it, and not on main` }
    if (!seen) return { out: `it moves lines of ${moved.files.join(", ")} that its branch does not have. Are they right? Then --moved ${entry.tasks[0]}:${moved.sum}, or make them again on the branch\n${excerpt(moved.lines)}` }
    const below = layers.slice(1).map(({ name }) => name)
    const author = git("log", "-1", "--format=%(trailers:key=Co-Authored-By)", entry.tip)
    const subject = `${entry.name}: made again${below.length === 0 ? "" : ` on top of ${below.join(", ")}`}: ${moved.files.slice(0, 3).join(", ")}${moved.files.length > 3 ? ` and ${moved.files.length - 3} more` : ""}`
    head = git("commit-tree", treeOf(moved.commit), "-p", head, "-m", subject, ...(author === "" ? [] : ["-m", author]))
    say(`${subject} (${moved.lines.length === 0 ? "no line of them claims anything" : "a person has read them"})`)
  }
  return { ...entry, head, paths: paths() }
}

/** Their names, for the last line of the output, however this ends: a gate prints hundreds of lines after `OUT` (T-P6-633). */
const wentOut = []
process.on("exit", () => {
  if (wentOut.length > 0) say(`WENT OUT: ${wentOut.join("; ")}. What was judged after that says nothing about ${wentOut.length === 1 && !wentOut[0].includes(",") ? "it" : "them"}`)
})

function takeOut(out, entry, why, more = {}) {
  out.push({ ...entry, why, ...more })
  wentOut.push(entry.name)
  say(`OUT ${entry.name}: ${why}`)
}

const listOf = (out) => out.map(({ name, branch, why }) => `  OUT  ${name} (${branch}): ${why}`).join("\n")

/** The layers of `entries` on `main`, each put there by `put`. Who does not fit goes to `out`. The first layers that `before` has just so are kept. */
async function stack(entries, main, before, out, values, put = layer) {
  const layers = [{ name: "main", head: main, paths: [] }]
  for (const entry of entries) {
    const at = layers.length
    if (before[at]?.name === entry.name && before[at - 1].head === layers[at - 1].head) {
      layers.push(before[at])
      continue
    }
    const lower = entry.after.find((name) => out.some((gone) => gone.name === name))
    const made = lower === undefined ? await put(entry, layers, values) : { out: `it stands on ${lower}, which went out` }
    if (made.out === undefined) layers.push(made)
    else takeOut(out, entry, made.out)
  }
  git("switch", "-q", "-C", JOINT, layers.at(-1).head)
  return layers
}

// --- a red check ---------------------------------------------------------------

const rowOf = (check) => CHECKS.find(({ name }) => name === (check === "front-stress" ? "front-suite" : check))
const taskFlags = (entries) => entries.flatMap(({ tasks = [] }) => tasks).flatMap((task) => ["--task", task])

/** The checks that the gate has just found red on the tree of now. */
function redChecks() {
  const now = treeOf("HEAD")
  return readdirSync(records).filter((file) => file.endsWith(".json")).map((file) => ({ name: file.slice(0, -5), record: readJson(path.join(records, file)) })).filter(({ record }) => record?.ok === false && record.tree === now).map(({ name }) => name)
}

/** `check` alone, with the commands it had when it was red (`front`: whether that was the first part of the front suite): "red", "green", or
 * "nothing" when it has nothing to run there, say because its test files come with a branch further up. That is not red, and nobody saw it green. */
async function redAlone({ check, front, asked, tasks }, commit, where) {
  await atRest()
  git("switch", "-q", "--detach", commit)
  await requirePackages()
  say(`${check} alone, on ${where}`)
  const code = await gate("--only", check, "--asked-by", asked, "--front", front, ...taskFlags([{ tasks }]))
  if (code === NOTHING_RAN) return "nothing"
  if (code > 1) refuse(`${check} could not run alone: read above`)
  return code === 1 ? "red" : "green"
}

/**
 * The layer that turned the check of `question` red, `{ at, why }`, or null when that was a flake. Nobody goes out for one red run: the tree of all is asked again
 * first, and so is the smaller tree that names the branch. The branches that change what the check reads are asked first. Is that one alone, it is named
 * (`alone`), else halving finds it; `below` are then those that were there and can matter too, and `empty` says that the check has nothing to run without it.
 */
async function blame(question, layers) {
  const { check } = question
  const answers = new Map()
  const red = async (at) => {
    answers.set(at, await redAlone(question, layers[at].head, layers.slice(0, at + 1).map(({ name }) => name).join(", ")))
    return answers.get(at) === "red"
  }
  const whole = layers.length - 1
  if (!(await red(whole))) {
    if (answers.get(whole) === "nothing") refuse(`${check} was red in the gate and has nothing to run on the same tree, so nobody can say who is at fault`)
    return null
  }
  const all = layers.map((_, at) => at).slice(1)
  const touching = all.filter((at) => affecting(rowOf(check), layers[at].paths).length > 0)
  if (touching.length === 1) return { at: touching[0], alone: true, why: `${check} is red, twice, and no other branch here changes what it reads` }
  const suspects = touching.length === 0 ? all : touching // none: the table misses a row, so it can be anybody
  const last = suspects.length - 1
  let [green, bad] = [-1, last]
  for (;;) {
    while (bad - green > 1) {
      const middle = Math.floor((green + bad) / 2)
      if (await red(suspects[middle])) bad = middle
      else green = middle
    }
    if (bad === last || (await red(suspects[bad]))) break
    ;[green, bad] = [bad, last] // red once only: the fault is above it
  }
  if (bad === 0 && (await red(0)) && (await red(0))) refuse(`${check} is red on main alone: that is a red main (PROTOCOL §9.2 rule 5) and none of these branches: ${path.join(records, `${check}.log`)}`)
  // Only what was asked: a branch between the two that the table does not know can be the cause.
  const under = bad === 0 ? 0 : suspects[bad - 1]
  const empty = answers.get(under) === "nothing"
  return { at: suspects[bad], below: suspects.slice(0, bad), empty, why: `${check} is red with it and ${empty ? "has nothing to run" : "green"} on ${under === 0 ? "main" : `the tree that ends with ${layers[under].name}`}` }
}

/**
 * The checks of `checks` that are red because a committed file is old and that have left the new one (T-P6-684). No branch goes out for that. The files are kept as the
 * answer of their command behind the topmost branch that asks for it, so that the next pass finds them there without a run.
 */
async function takeLeft(checks, layers) {
  const top = git("rev-parse", "HEAD")
  const taken = []
  for (const maker of MAKERS.filter(({ check, step }) => step !== undefined && checks.includes(check) && leftFiles(root, step).length > 0)) {
    git("switch", "-q", "--detach", top)
    if ((await run([process.execPath, "scripts/take-made.mjs", maker.step])) !== 0) refuse(`the files that ${maker.step} made cannot be taken: read above`)
    git("add", "-A")
    git("commit", "-q", "-m", "made again")
    taken.push({ maker, made: git("rev-parse", "HEAD") })
  }
  keepMade(taken, layers)
  return new Set(taken.map(({ maker }) => maker.check))
}

/** Keeps each commit `made` with the new files of `maker` as the answer of that command behind the topmost branch that asks for it. */
function keepMade(taken, layers) {
  const ends = new Map() // by the layer: its last commit with what was taken before
  for (const { maker, made } of taken) {
    const layer = layers.findLast(({ paths }, at) => at > 0 && asksFor(maker, paths)) ?? layers.at(-1)
    const at = ends.get(layer) ?? layer.head
    git("switch", "-q", "--detach", at)
    git("cherry-pick", made)
    keepAnswer(askedBy(maker, at), at)
    ends.set(layer, git("rev-parse", "HEAD"))
  }
}

/** The check-steps that make files for minutes: the preparation of a round has run them. */
const LONG_MAKERS = MAKERS.filter(({ step }) => step !== undefined)
const PREPARATION = "node scripts/run-generators.mjs --long"
/** What the preparation has moved in this worktree, until the branches are stacked on the same tree again: `{ at, made: [{ step, commit }] }`. */
const MOVED_HERE = path.join(records, "together.moved")

/** Sets the files aside that {@link PREPARATION} has moved in this worktree. Any other edit is refused, as in every gate. */
function setMovedAside() {
  const dirty = git("status", "--porcelain", "-z", "--no-renames", "--untracked-files=all").split("\0").filter(Boolean).map((line) => line.slice(3))
  const filesOf = ({ writes }) => dirty.filter((file) => matchesAny(writes.map(([pattern]) => pattern), file))
  if (dirty.length === 0 || new Set(LONG_MAKERS.flatMap(filesOf)).size < dirty.length) return requireCommitted(root)
  const at = git("rev-parse", "HEAD")
  git("switch", "-q", "--detach")
  const made = []
  for (const maker of LONG_MAKERS) {
    const files = filesOf(maker).filter((file) => git("status", "--porcelain", "--", file) !== "")
    if (files.length === 0) continue
    git("add", "-A", "--", ...files)
    git("commit", "-q", "-m", "made again")
    made.push({ step: maker.step, commit: git("rev-parse", "HEAD") })
  }
  writeFileSync(MOVED_HERE, JSON.stringify({ at, made }))
  git("switch", "-q", "-C", JOINT, at)
  say(`the preparation has moved ${dirty.join(", ")} here`)
}

/** Takes what was set aside, when the branches make the tree on which it was made. True when the branches have to be stacked again, with it. */
function takeMovedHere(layers) {
  const moved = readJson(MOVED_HERE)
  rmSync(MOVED_HERE, { force: true })
  if (moved === null || ![moved.at, ...moved.made.map(({ commit }) => commit)].every(isThere)) return false
  if (!changedPaths(root, moved.at, layers.at(-1).head).every(isPlan)) {
    say("what the preparation has moved here is of another tree, and is not taken")
    return false
  }
  keepMade(moved.made.map(({ step, commit }) => ({ maker: LONG_MAKERS.find((maker) => maker.step === step), made: commit })), layers)
  return true
}

/** Refuses while a check-step that makes files for minutes, and that the branches ask for, has no result for the tree of all of them. */
async function requireMade() {
  const code = await run([process.execPath, "scripts/run-generators.mjs", "--long", "--known"])
  if (code !== 0) refuse(`the round is not prepared, and no check was run: read above. This worktree stands on the tree of all of them: ${PREPARATION}\nWhen it is green, give the same command again, also when files have moved: it takes them`)
}

/** What was red in the gate and green alone, with the tree: once is a flake, twice would go on for ever. */
const flakes = new Set()

/** Takes the branches at fault out. A second red check that one of them can explain waits for the next round. True when files were taken ({@link takeLeft}). */
async function judgeRed(layers, out) {
  const checks = redChecks()
  if (checks.length === 0) refuse("the gate was red without a red check: something changed the worktree while it ran, or it was ended")
  // The next run of a check writes over its log.
  const logs = new Map(checks.map((check) => [check, path.join(records, `${check}.${layers.at(-1).head.slice(0, 9)}.red.log`)]))
  for (const [check, log] of logs) copyFileSync(path.join(records, `${check}.log`), log)
  const taken = await takeLeft(checks, layers)
  const asked = { asked: layers.at(-1).head, tasks: layers.flatMap(({ tasks = [] }) => tasks) }
  const ranAs = (check, commands) => JSON.stringify(readJson(path.join(records, `${check}.json`))?.commands) === JSON.stringify(commands)
  const first = ranAs("front-suite", FRONT_SUITE.first) || ranAs("front-first", FRONT_SUITE.cheap.first)
  const guilty = []
  for (const [check, log] of logs) {
    if (taken.has(check)) continue
    if (guilty.some((at) => affecting(rowOf(check), layers[at].paths).length > 0)) continue
    const question = { check, front: first ? "first" : "whole", ...asked }
    const found = await blame(question, layers)
    if (found === null) {
      const seen = `${check} ${treeOf(layers.at(-1).head)}`
      if (flakes.has(seen)) refuse(`${check} is red in the gate and green alone, twice, on the same tree: look at it by hand. The log of the red run: ${log}`)
      flakes.add(seen)
      say(`${check} was red once and is green on the same tree: nobody goes out for it. The log of the red run: ${log}`)
      continue
    }
    guilty.push(found.at)
    takeOut(out, layers[found.at], `${found.why}\n    log: ${log}`, { question, log, main: layers[0], empty: found.empty, below: found.alone ? null : found.below.map((at) => layers[at]) })
  }
  await atRest()
  git("switch", "-q", JOINT)
  return taken.size > 0
}

/**
 * What the reviewer of a branch that went out has to know, asked at the end, when nobody waits. Named because nobody else changes what the check reads: is it
 * red on main too? Found by halving, with others below it: is it red without those, or are they wrong only together? What cannot be asked is said at that
 * branch: the others may be on main already.
 */
async function explain(out, values) {
  const joint = git("rev-parse", JOINT)
  for (const entry of out.filter(({ question }) => question !== undefined)) {
    try {
      await explainOne(entry, values)
    } catch (error) {
      if (!(error instanceof Refused)) throw error
      entry.why += `\n    nobody could ask whether it is red alone: ${error.message}`
    }
  }
  await atRest()
  git("switch", "-q", "-C", JOINT, joint)
  await requirePackages()
}

async function explainOne(entry, values) {
  const { question, log, main, below, empty } = entry
  const { check } = question
  await atRest()
  if (below === null) {
    if ((await redAlone(question, git("rev-parse", "main"), `main: is ${entry.name} at fault?`)) === "red") entry.why = `${check} is red on main alone too, which says nothing against this branch: a red main (PROTOCOL §9.2 rule 5)\n    log: ${path.join(records, `${check}.log`)}`
    return
  }
  const own = below.filter(({ name }) => entry.after.includes(name))
  const others = below.filter((layer) => !own.includes(layer))
  if (others.length === 0) return
  const alone = [main]
  for (const each of [...own, entry]) {
    const made = await layer(each, alone, values)
    if (made.out !== undefined) break
    alone.push(made)
  }
  const names = others.map(({ name }) => name).join(", ")
  if (alone.length < own.length + 2) {
    entry.why = `${check} is red with it on top of ${names}, and ${empty ? "has nothing to run" : "green"} without it. Without those it could not be put onto main, so nobody asked whether it is red alone\n    log: ${log}`
    return
  }
  const answer = await redAlone(question, alone.at(-1).head, `${entry.name} without ${names}: is it at fault alone?`)
  if (answer === "red") entry.why = `${check} is red with it, also without the others\n    log: ${log}`
  else if (answer === "nothing") entry.why = `${check} is red with it on top of ${names}. Without those the check has nothing to run, so nobody can say whether this one is at fault alone\n    log: ${log}`
  else entry.why = `${check} is red only with ${others.length === 1 ? `these two together, ${names} and this one` : `this one and one or more of ${names} together`}. This one is not at fault alone; it goes because it is the later one\n    log: ${log}`
}

/**
 * What a check says of the records and the tables alone (`early` in CHECKS), before a maker has run: a row that is missing is missing from the start (T-P6-718). The worktree is on the last of
 * `layers`, without what the makers would write. It judges the records there are, also those of the runs ahead; one that a suite of the gate writes is asked there.
 */
async function askRecords(layers) {
  await requirePackages()
  const paths = [...new Set(layers.flatMap((entry) => entry.paths))]
  for (const { check } of pick(paths).filter(({ check }) => check.early !== undefined)) {
    const command = check.early(0)
    const code = await run(command)
    if (code === 1) refuse(`${check.name} is red before any generator, and nothing else was run: read above, repair it and give the same command. It was: ${command.join(" ")}`)
    if (code !== 0) say(`no answer of ${check.name} before the generators (exit code ${code}); the gate asks it`)
  }
}

// --- all of it -----------------------------------------------------------------

/** The commits of a range as a rebase leaves them, oldest first. */
const marksOf = (...range) => git("log", "--reverse", "--topo-order", "--format=%at %s", ...range).split("\n")

/** What scripts/gate.mjs is told as it was told here. It keeps the suites for each task, so the question for one check knows them too. */
const passedOn = (values) => [...values.without.flatMap((answer) => ["--without", answer]), ...values.suite.flatMap((name) => ["--suite", name]), ...(values["whole-front"] ? ["--whole-front"] : [])]

/** Lands the stack: `[{ name, range }]` as it is on main then, or null when main moved and all begins again. No `range` when they cannot be told apart there. */
async function land(layers, values) {
  const marks = layers.slice(1).map(({ head }, at) => marksOf(`${layers[at].head}..${head}`))
  const total = marks.flat().length
  const code = await gate("--merge", "--for", `${me.pid}:${me.started}`, ...taskFlags(layers), ...passedOn(values))
  const main = git("rev-parse", "main")
  if (code !== 0) {
    if (git("merge-base", "HEAD", main) === git("rev-parse", "HEAD")) refuse("they are on main, but something after that failed: read above")
    return main === layers[0].head ? refuse("scripts/gate.mjs --merge refused: read above") : null
  }
  const commits = git("rev-list", "--reverse", "--topo-order", "HEAD").split("\n").slice(-total)
  // The merge can rebase once more, and leaves out what main has by then.
  const known = JSON.stringify(marksOf("HEAD").slice(-total)) === JSON.stringify(marks.flat())
  return layers.slice(1).map(({ name }, at) => {
    if (!known) return { name }
    const own = commits.splice(0, marks[at].length)
    return { name, range: `${own[0].slice(0, 12)}^..${own.at(-1).slice(0, 12)}` }
  })
}

async function together(values) {
  if (values.branches.length === 0) refuse("which branches? node scripts/gate-together.mjs --help")
  if (path.resolve(primaryCheckout(root)) === path.resolve(root)) refuse("this is the primary checkout: run it in a worktree of its own")
  const unready = notReady(root)
  if (unready !== null) refuse(unready)
  if (!/^tsl\/together(?:-|$)/.test(JOINT)) refuse(`this moves the branch of the worktree, and that is ${JOINT}: git switch -c tsl/together main, in a worktree of its own`)
  lookAtPackages()
  const entries = ordered(values.branches.map(read))
  const other = readJson(LOCK)
  if (runs(other)) refuse(`another one runs in this worktree: pid ${other.pid}`)
  mkdirSync(records, { recursive: true })
  writeFileSync(LOCK, JSON.stringify(me))
  await atRest()
  setMovedAside()

  say(`order: ${entries.map(describe).join(", ")}`)
  const out = []
  let layers = []
  let landed = []
  let asked = false
  for (let moves = 0; ; ) {
    const main = git("rev-parse", "main")
    const left = entries.filter(({ name }) => !out.some((gone) => gone.name === name))
    // Whoever cannot land stops the command: that is said of all of them before the first maker, which can take minutes (T-P6-509).
    const early = asked || values["go-on"] ? [] : await stack(left, main, [], out, values, place)
    if (out.length === 0 && early.length > 1) await askRecords(early)
    layers = out.length > 0 && early.length > 0 ? early : await stack(left, main, layers, out, values)
    // A gate can take an hour, and whoever asked for all of them does not want it for a part (T-P6-471). Once it has run, the others go on.
    if (!asked && out.length > 0 && !values["go-on"]) {
      const rest = layers.slice(1).map(({ name }) => name).join(", ")
      refuse(`${out.length} of ${entries.length} branches cannot land, and nothing was run:\n${listOf(out)}\nRepair ${out.length === 1 ? "it" : "them"} and give the same command${rest === "" ? "" : `; or with --go-on it judges the others now, without ${out.length === 1 ? "it" : "them"}: ${rest}`}`)
    }
    if (layers.length === 1) break
    const isFirst = !asked
    if (isFirst && takeMovedHere(layers)) {
      layers = []
      continue
    }
    asked = true
    say(`${layers.slice(1).map(({ name }) => name).join(", ")} on main ${layers[0].head.slice(0, 9)}: ${layers.at(-1).head.slice(0, 9)}`)
    await requirePackages()
    if (isFirst) await requireMade()
    const code = await gate("--stacked", ...taskFlags(layers), ...passedOn(values))
    // The stress part of the front suite can be red already behind a green gate, and then nothing lands.
    if (code === 1 || (code === 0 && redChecks().length > 0)) {
      // Behind the branches is another commit now, though no branch has changed.
      if (await judgeRed(layers, out)) layers = []
      continue
    }
    const moved = codeOnMain(root, git("rev-parse", "main")).length > 0
    if (code !== 0 && !moved) refuse("scripts/gate.mjs refused: read above")
    if (!moved && !values.merge) break
    const ranges = moved ? null : await land(layers, values)
    if (ranges !== null) {
      landed = ranges
      break
    }
    if (++moves > MAX_MOVES) refuse(`main moved more than ${MAX_MOVES} times meanwhile: try again`)
    say("main moved: they are stacked again on top of it")
    await atRest()
  }
  if (layers.length > 1 && !values.merge) say(`GREEN together: ${layers.slice(1).map(({ name }) => name).join(", ")}. The same command with --merge lands them`)
  // First of all: whatever fails below, they are on main.
  if (landed.length > 0) console.log(`\nLANDED. Each can be taken back alone:\n${landed.map(({ name, range }) => `  ${name}  ${range === undefined ? "main had some of these commits already: look for its own with git log" : `git revert --no-edit ${range}`}`).join("\n")}`)
  await atRest()
  const stress = stressRecord()
  const redMain = landed.length > 0 && stress?.ok === false && affecting(rowOf("front-stress"), changedPaths(root, stress.tree, treeOf("HEAD"))).length === 0
  await explain(out, values)
  if (out.length > 0) console.log(`\nWent out, tell their reviewers:\n${listOf(out)}`)
  if (redMain) say(`RED: the stress part of the front suite, and so is main (PROTOCOL §9.2 rule 5): ${path.join(records, "front-stress.log")}`)
  process.exitCode = out.length > 0 || redMain ? 1 : 0
}

const values = options()
try {
  if (values.help) console.log(readFileSync(import.meta.filename, "utf8").split("*/")[0].replace(/^\/\*\*\n|^ \* ?/gm, "").trimEnd())
  else if (withoutTools() !== null) refuse(withoutTools())
  else await together(values)
} catch (error) {
  if (!(error instanceof Refused)) throw error
  // It can stop on a commit of its own: the branch is where the worktree belongs.
  if (JOINT !== "" && git("branch", "--show-current") === "" && git("status", "--porcelain") === "") git("switch", "-q", JOINT)
  console.error(`together: REFUSED: ${error.message}`)
  process.exitCode = 3
} finally {
  if (readJson(LOCK)?.pid === me.pid) rmSync(LOCK, { force: true })
}
