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
 *    scripts/lib/gate-rebase.mjs. A branch in conflict goes out, and so does one that has to land alone: it changes the packages to install, or
 *    files that no rule knows as another one here does.
 * 2. Behind each branch the commands that write files run again, if it changes what they read (`MAKERS` in scripts/lib/gate-rules.mjs). What moves,
 *    moved with that branch, since the tree below it was up to date. Lines that claim nothing are committed behind it. Any other line needs a person:
 *    the branch goes out with the lines, and `--moved <task>:<sum>` says that these have been read. A file that is old on main already is the fault
 *    of none of them: it stops.
 * 3. scripts/gate.mjs judges the tree of all of them, once.
 * 4. A red check goes to the branch at fault: the only one that changes what the check reads, or the one found by halving, with that check alone. It
 *    goes out with those that stand on it, its log is kept, and the rest is judged again, which repeats only what the difference can affect.
 * 5. `scripts/gate.mjs --merge` lands the tree that was judged. Each task keeps its commits, side by side, and the command that reverts them is printed.
 *
 * main is never locked while they are judged. Code that reaches it meanwhile, a repair above all, lands first, and they are stacked again on top.
 *
 * `--without <commit>` and `--whole-front` are those of scripts/gate.mjs. Exit codes: 0 all are green, or landed; 1 a branch went out, and the others
 * are green or landed; 2 usage; 3 refused, nothing landed.
 */
import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { setTimeout } from "node:timers/promises"
import { parseArgs } from "node:util"
import { processStart } from "./lib/check-slots.mjs"
import { asksForInstall, changedPaths, codeOnMain, git as gitIn, readJson, recordsOf, refuse, Refused, requireCommitted, runs } from "./lib/gate-paths.mjs"
import { goneLandings, notReady, rebaseOnto } from "./lib/gate-rebase.mjs"
import { affecting, CHECKS, MAKERS, matchesAny, unknownPaths } from "./lib/gate-rules.mjs"
import { primaryCheckout } from "./lib/main-lock.mjs"

const say = (message) => console.log(`together: ${message}`)
const root = gitIn(process.cwd(), "rev-parse", "--show-toplevel")
process.chdir(root)
const git = (...args) => gitIn(root, ...args)
const records = recordsOf(root)
const LOCK = path.join(records, "together.lock")
const me = { pid: process.pid, started: processStart(process.pid) }
const TASK = /\bT-(?:[A-Z][A-Z0-9]*-)+\d+[a-z]?\b/
const MAX_MOVES = 5

function options() {
  const flag = { type: "boolean", default: false }
  const list = { type: "string", multiple: true, default: [] }
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: { merge: flag, "whole-front": flag, moved: list, without: list, help: flag } })
    return { ...values, branches: positionals }
  } catch (error) {
    console.error(`together: ${error.message}; node scripts/gate-together.mjs --help`)
    process.exit(2)
  }
}

// --- children ----------------------------------------------------------------

const running = new Set()
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    for (const child of running) child.kill("SIGTERM") // a gate ends its checks itself
    process.exit(1)
  })
}
/** Resolves to the exit code. What it prints goes to our own output. */
function run([program, ...args]) {
  mkdirSync(path.join(root, ".tmp"), { recursive: true })
  const child = spawn(program, args, { cwd: root, env: { ...process.env, TMPDIR: path.join(root, ".tmp") }, stdio: ["ignore", "inherit", "inherit"] })
  running.add(child)
  return new Promise((resolve, reject) => {
    child.on("error", reject)
    child.on("exit", (code) => {
      running.delete(child)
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

function read(argument) {
  const [branch, given] = argument.split("=")
  const tasks = given?.split(",").filter(Boolean) ?? [TASK.exec(branch)?.[0]].filter(Boolean)
  if (tasks.length === 0) refuse(`${branch} names no task: ${branch}=T-…,T-…`)
  const head = git("rev-parse", "--verify", `${branch}^{commit}`)
  const files = git("ls-tree", "-r", "--name-only", head, ".plan", ".tasks").split("\n")
  const plans = tasks.map((task) => {
    const found = files.filter((file) => path.basename(file).startsWith(`${task}-`) && file.endsWith(".md"))
    if (found.length !== 1) refuse(`${found.length} task files of ${task} on ${branch}`)
    const text = git("show", `${head}:${found[0]}`).split(/^---$/m)[1] ?? ""
    const field = (name) => new RegExp(`^${name}: *(.*)$`, "m").exec(text)?.[1] ?? ""
    if (field("status") !== "done") refuse(`${task} is ${field("status")}, not done, on ${branch}`)
    return { urgent: field("priority") === "critical-path", needs: field("depends_on").match(new RegExp(TASK, "g")) ?? [] }
  })
  return { branch, tasks, name: tasks.join(", "), head, urgent: plans.some(({ urgent }) => urgent), needs: plans.flatMap(({ needs }) => needs) }
}

/** The entries in the order in which they land, each with `after`, those of them that have to be there before it. */
function ordered(entries) {
  for (const [at, entry] of entries.entries()) {
    const twice = entries.slice(0, at).find((other) => other.head === entry.head || other.tasks.some((task) => entry.tasks.includes(task)))
    if (twice !== undefined) refuse(`${twice.branch} and ${entry.branch}: a branch or a task is given twice`)
  }
  const contains = (upper, lower) => git("merge-base", upper.head, lower.head) === lower.head
  const open = entries.map((entry) => ({
    ...entry,
    after: entries.filter((other) => other !== entry && (contains(entry, other) || other.tasks.some((task) => entry.needs.includes(task)))).map(({ name }) => name),
  }))
  const done = []
  while (open.length > 0) {
    const ready = open.filter(({ after }) => after.every((name) => done.some((entry) => entry.name === name)))
    if (ready.length === 0) refuse(`${open.map(({ name }) => name).join(" and ")} wait for each other`)
    const next = ready.find(({ urgent }) => urgent) ?? ready[0]
    done.push(next)
    open.splice(open.indexOf(next), 1)
  }
  return done
}
const describe = ({ name, urgent, after }) => {
  const why = [urgent ? "critical-path" : "", after.length > 0 ? `after ${after.join(", ")}` : ""].filter(Boolean).join(", ")
  return why === "" ? name : `${name} (${why})`
}

// --- the stack -----------------------------------------------------------------

const JOINT = git("branch", "--show-current")
const treeOf = (commit) => git("rev-parse", `${commit}^{tree}`)
const excerpt = (lines) => [...lines.slice(0, 20), ...(lines.length > 20 ? [`… and ${lines.length - 20} more`] : [])].map((line) => `    ${line.length > 200 ? `${line.slice(0, 200)}…` : line}`).join("\n")

/** The lines that moved in `files` between two commits, `path: +line`, without those that claim nothing by the row of `maker`. */
function claims(maker, files, from, to) {
  return files.flatMap((file) => {
    const free = maker.writes.find(([pattern]) => matchesAny([pattern], file))[1]
    if (free === true) return []
    const diff = git("diff", "--unified=0", "--no-ext-diff", "--no-color", from, to, "--", file).split("\n")
    const lines = diff.slice(diff.findIndex((line) => line.startsWith("@@")) + 1).filter((line) => /^[+-]/.test(line))
    // Of a file that is no text there is only the name to see.
    if (!diff.some((line) => line.startsWith("@@"))) return [`${file}: another content, ${git("rev-parse", `${to}:./`).slice(0, 9)}`]
    return lines.filter((line) => free === null || !free.test(line.slice(1))).map((line) => `${file}: ${line}`)
  })
}

/** What `maker` changes on the commit `at`: `null` for nothing, `{ failed }`, or `{ files, lines, sum, commit }`, `lines` being those a person has to read. */
async function make(maker, at) {
  git("switch", "-q", "--detach", at)
  const code = await run(maker.run)
  git("add", "-A")
  const files = git("diff", "--cached", "--name-only", "--no-renames", "-z").split("\0").filter(Boolean)
  // On no branch: whoever goes on from another commit leaves nothing of it behind.
  if (files.length > 0) git("commit", "-q", "-m", "made again")
  if (code !== 0) return { failed: true }
  if (files.length === 0) return null
  const outside = files.filter((file) => !matchesAny(maker.writes.map(([pattern]) => pattern), file))
  if (outside.length > 0) refuse(`${maker.run.join(" ")} wrote ${outside.join(", ")}, which its row in MAKERS does not name`)
  const commit = git("rev-parse", "HEAD")
  const lines = claims(maker, files, at, commit)
  return { files, lines, commit, sum: createHash("sha256").update(lines.join("\n")).digest("hex").slice(0, 8) }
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

const named = (ids, landing) => ids.some((id) => /^[0-9a-f]{7,}$/.test(id) && git("rev-parse", "--short", id) === landing.split(" ")[0])

/** Puts `entry` on top of `layers`, main the first of them, and returns its layer, `{ ...entry, head, paths }`, or `{ out }`, why it cannot be there. */
async function layer(entry, layers, values) {
  const main = layers[0].head
  const under = layers.at(-1).head
  git("switch", "-q", "-C", JOINT, entry.head)
  const { refused, left } = rebaseOnto(root, under)
  if (refused !== undefined) return { out: refused }
  if (left.length > 0) say(`${entry.name}: left out, it is there already: ${left.join("; ")}`)
  const gone = goneLandings(root, { main, tasks: entry.tasks }).filter(({ last }) => !named(values.without, last))
  if (gone.length > 0) return { out: `an earlier landing of it is not whole in what would land: ${gone.map(({ last }) => last).join("; ")}. scripts/gate.mjs --merge on the branch alone says what to do` }
  let head = git("rev-parse", "HEAD")
  const paths = () => changedPaths(root, under, head)
  const install = paths().filter(asksForInstall)
  if (install.length > 0) return { out: `it changes ${install.join(", ")}: it lands alone, after pnpm install` }
  const unknown = unknownPaths(paths())
  const other = layers.find((below) => unknownPaths(below.paths).length > 0)
  if (unknown.length > 0 && other !== undefined) return { out: `it changes ${unknown.join(", ")}, which no rule knows, as ${other.name} did: it lands alone` }
  for (const maker of MAKERS) {
    const written = maker.writes.map(([pattern]) => pattern)
    if (!paths().some((file) => matchesAny([...maker.reads, ...written], file))) continue
    let moved = await make(maker, head)
    if (moved?.failed) moved = await make(maker, head) // once more: a full machine takes no branch out
    if (moved === null) continue
    const seen = moved.failed ? false : moved.lines.length === 0 || entry.tasks.some((task) => values.moved.includes(`${task}:${moved.sum}`))
    if (!seen) await requireFreshOnMain(maker, main)
    if (moved.failed) return { out: `${maker.run.join(" ")} fails with it, and not on main` }
    if (!seen) return { out: `it moves lines of ${moved.files.join(", ")} that its branch does not have. Are they right? Then --moved ${entry.tasks[0]}:${moved.sum}, or make them again on the branch\n${excerpt(moved.lines)}` }
    const below = layers.slice(1).map(({ name }) => name)
    const author = git("log", "-1", "--format=%(trailers:key=Co-Authored-By)", entry.head)
    const subject = `${entry.name}: made again${below.length === 0 ? "" : ` on top of ${below.join(", ")}`}: ${moved.files.slice(0, 3).join(", ")}${moved.files.length > 3 ? ` and ${moved.files.length - 3} more` : ""}`
    head = git("commit-tree", treeOf(moved.commit), "-p", head, "-m", subject, ...(author === "" ? [] : ["-m", author]))
    say(`${subject} (${moved.lines.length === 0 ? "no line of them claims anything" : "a person has read them"})`)
  }
  return { ...entry, head, paths: paths() }
}

function takeOut(out, entry, why, more = {}) {
  out.push({ name: entry.name, branch: entry.branch, tasks: entry.tasks, head: entry.head, why, ...more })
  say(`OUT ${entry.name}: ${why}`)
}

/** The layers of `entries` on `main`. Who does not fit goes to `out`. The first layers that `before` has just so are kept. */
async function stack(entries, main, before, out, values) {
  const layers = [{ name: "main", head: main, paths: [] }]
  for (const entry of entries) {
    const at = layers.length
    if (before[at]?.name === entry.name && before[at - 1].head === layers[at - 1].head) {
      layers.push(before[at])
      continue
    }
    const lower = entry.after.find((name) => out.some((gone) => gone.name === name))
    const made = lower === undefined ? await layer(entry, layers, values) : { out: `it stands on ${lower}, which went out` }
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

/**
 * The layer that turned `check` red, `{ at, why }`, or null when the check is green on the same tree now. The branches that change what it reads are
 * asked first. Is that one alone, it is named without a run (`alone`), else halving finds it, with this check alone and the commands the whole stack asks for.
 */
async function blame(check, layers) {
  const red = async (at) => {
    await atRest()
    git("switch", "-q", "--detach", layers[at].head)
    say(`${check} alone, on ${layers.slice(0, at + 1).map(({ name }) => name).join(", ")}`)
    const code = await gate("--only", check, "--asked-by", layers.at(-1).head, ...taskFlags(layers))
    if (code > 1) refuse(`${check} could not run alone: read above`)
    return code === 1
  }
  const all = layers.map((_, at) => at).slice(1)
  const touching = all.filter((at) => affecting(rowOf(check), layers[at].paths).length > 0)
  if (touching.length === 1) return { at: touching[0], alone: true, why: `${check} is red, and no other branch here changes what it reads` }
  const suspects = touching.length === 0 ? all : touching // none: the table misses a row, so it can be anybody
  let [green, bad] = [-1, suspects.length - 1]
  while (bad - green > 1) {
    const middle = Math.floor((green + bad) / 2)
    if (await red(suspects[middle])) bad = middle
    else green = middle
  }
  // That the last one is at fault rests on the first red run alone: once more, or a flake takes a branch out.
  if (bad === suspects.length - 1 && !(await red(layers.length - 1))) return null
  if (bad === 0 && (await red(0))) refuse(`${check} is red on main alone: that is a red main (PROTOCOL §9.2 rule 5) and none of these branches: ${path.join(records, `${check}.log`)}`)
  return { at: suspects[bad], why: `${check} is red with it and green without it` }
}

/** Takes the branches at fault out. A second red check that one of them can explain waits for the next round. */
async function judgeRed(layers, out) {
  const checks = redChecks()
  if (checks.length === 0) refuse("the gate was red without a red check: something changed the worktree while it ran, or it was ended")
  // The next run of a check writes over its log.
  const logs = new Map(checks.map((check) => [check, path.join(records, `${check}.${layers.at(-1).head.slice(0, 9)}.red.log`)]))
  for (const [check, log] of logs) copyFileSync(path.join(records, `${check}.log`), log)
  const guilty = []
  for (const [check, log] of logs) {
    if (guilty.some((at) => affecting(rowOf(check), layers[at].paths).length > 0)) continue
    const found = await blame(check, layers)
    if (found === null) {
      say(`${check} was red once and is green on the same tree: nobody goes out for it. The log of the red run: ${log}`)
      continue
    }
    guilty.push(found.at)
    takeOut(out, layers[found.at], `${found.why}\n    log: ${log}`, found.alone ? { check } : {})
  }
  await atRest()
  git("switch", "-q", JOINT)
}

/** Of a branch that went out because nobody else changes what the check reads: is that check red on main too? Asked at the end, when nobody waits. */
async function acquit(out) {
  for (const entry of out.filter(({ check }) => check !== undefined)) {
    await atRest()
    git("switch", "-q", "--detach", git("rev-parse", "main"))
    say(`${entry.check} alone, on main: is ${entry.name} at fault?`)
    if ((await gate("--only", entry.check, "--asked-by", entry.head, ...taskFlags([entry]))) === 1) entry.why = `${entry.check} is red on main alone too, which says nothing against this branch: a red main (PROTOCOL §9.2 rule 5)\n    log: ${path.join(records, `${entry.check}.log`)}`
  }
}

// --- all of it -----------------------------------------------------------------

/** Lands the stack: `[{ name, range }]` as it is on main then, or null when main moved and all begins again. */
async function land(layers, values) {
  const counts = layers.slice(1).map(({ head }, at) => Number(git("rev-list", "--count", `${layers[at].head}..${head}`)))
  const code = await gate("--merge", "--for", `${me.pid}:${me.started}`, ...taskFlags(layers), ...values.without.flatMap((id) => ["--without", id]), ...(values["whole-front"] ? ["--whole-front"] : []))
  const main = git("rev-parse", "main")
  if (code !== 0) {
    if (git("merge-base", "HEAD", main) === git("rev-parse", "HEAD")) refuse("they are on main, but something after that failed: read above")
    return main === layers[0].head ? refuse("scripts/gate.mjs --merge refused: read above") : null
  }
  const commits = git("rev-list", "--reverse", "--topo-order", "HEAD").split("\n").slice(-counts.reduce((sum, count) => sum + count, 0))
  return layers.slice(1).map(({ name }, at) => {
    const own = commits.splice(0, counts[at])
    return { name, range: `${own[0].slice(0, 12)}^..${own.at(-1).slice(0, 12)}` }
  })
}

async function together(values) {
  if (values.branches.length === 0) refuse("which branches? node scripts/gate-together.mjs --help")
  if (path.resolve(primaryCheckout(root)) === path.resolve(root)) refuse("this is the primary checkout: run it in a worktree of its own")
  const unready = notReady(root)
  if (unready !== null) refuse(unready)
  if (!/^tsl\/together(?:-|$)/.test(JOINT)) refuse(`this moves the branch of the worktree, and that is ${JOINT}: git switch -c tsl/together main, in a worktree of its own`)
  requireCommitted(root)
  const entries = ordered(values.branches.map(read))
  const other = readJson(LOCK)
  if (runs(other)) refuse(`another one runs in this worktree: pid ${other.pid}`)
  mkdirSync(records, { recursive: true })
  writeFileSync(LOCK, JSON.stringify(me))
  await atRest()

  say(`order: ${entries.map(describe).join(", ")}`)
  const out = []
  let layers = []
  let landed = []
  for (let moves = 0; ; ) {
    layers = await stack(entries.filter(({ name }) => !out.some((gone) => gone.name === name)), git("rev-parse", "main"), layers, out, values)
    if (layers.length === 1) break
    say(`${layers.slice(1).map(({ name }) => name).join(", ")} on main ${layers[0].head.slice(0, 9)}: ${layers.at(-1).head.slice(0, 9)}`)
    const code = await gate(...taskFlags(layers), ...(values["whole-front"] ? ["--whole-front"] : []))
    // The stress part of the front suite can be red already behind a green gate, and then nothing lands.
    if (code === 1 || (code === 0 && redChecks().length > 0)) {
      await judgeRed(layers, out)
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
  await atRest()
  const stress = stressRecord()
  const redMain = landed.length > 0 && stress?.ok === false && affecting(rowOf("front-stress"), changedPaths(root, stress.tree, treeOf("HEAD"))).length === 0
  await acquit(out)
  git("switch", "-q", JOINT)
  if (landed.length > 0) console.log(`\nEach can be taken back alone:\n${landed.map(({ name, range }) => `  ${name}  git revert --no-edit ${range}`).join("\n")}`)
  if (out.length > 0) console.log(`\nWent out, tell their reviewers:\n${out.map(({ name, branch, why }) => `  OUT  ${name} (${branch}): ${why}`).join("\n")}`)
  if (redMain) say(`RED: the stress part of the front suite, and so is main (PROTOCOL §9.2 rule 5): ${path.join(records, "front-stress.log")}`)
  process.exitCode = out.length > 0 || redMain ? 1 : 0
}

const values = options()
try {
  if (values.help) console.log(readFileSync(import.meta.filename, "utf8").split("*/")[0].replace(/^\/\*\*\n|^ \* ?/gm, "").trimEnd())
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
