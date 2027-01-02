/**
 * The gate before a merge, as one command (T-P6-385, PROTOCOL §9.2 rule 3). Run it in the worktree of the branch.
 *
 *   node scripts/gate.mjs [--task <id>]... [--without <landing>:<sum>]... [--whole-front] [--suite <name>]...   run the checks the change waits for
 *   node scripts/gate.mjs --list                          say which they are, why, and what is known of them; run nothing
 *   node scripts/gate.mjs --merge [--task <id>]... [--without <landing>:<sum>]...   merge into main what the gate has judged
 *   node scripts/gate.mjs --wait                          wait for the check no merge waits for, and say how it ended
 *   node scripts/gate.mjs --prepare                       run ahead what the gate would else have to run first, and keep it for every worktree
 *
 * Several finished branches: scripts/gate-together.mjs judges and lands them with one gate.
 *
 * The table is scripts/lib/gate-rules.mjs. The quick checks begin at once, and beside them the build of Lean's libraries, if a check
 * needs them, and then the others side by side; the queue of scripts/heavy.mjs admits them. A red quick check ends the long ones, but
 * not the stress part of the front suite, which runs on its own. Everything must be
 * committed, and rebased onto `main` when `main` has gained more than changes of the plan: a gate on another tree is wasted.
 *
 * The result of each check is kept with the tree it judged, in the git directory of the worktree (`tsl-gate/`, its output beside
 * it) and the processor time it took. A second call runs only the checks that are missing or red, or whose result a change since then can affect.
 * Of each that it runs again before the change has landed, the line `AGAIN` says what is different; the output of the run before stays in `tsl-gate/before/` for 7 days.
 *
 * A round has two stages (T-P6-832, PROTOCOL §9.2): the dear checks, `second stage` in the output, begin when all the others are green. One that is red ends the round when the first
 * stage has run to its end; a red quick check ends the long ones there that have one result for the whole (T-P6-856). Between two landing places the second stage is refused for a task that the other one judges already.
 *
 * A gate that begins when `main` has gained files outside the plan rebases first, as `--merge` does, and keeps what these files cannot affect (T-P6-833). What stops that rebase there stops it here.
 * `--stacked` is how scripts/gate-together.mjs asks: it stacks the branches again itself, so the gate refuses.
 *
 * `--above <commit>`: this round begins on the head of the other landing place, before that one has merged (T-P6-841). The touches of its tasks are then held against the commits above it, and every other check
 * judges the whole change to `main`. The commit has to be one that another place judges now or has found green, or one on `main`. The merge knows no such word: it counts from `main`, so the plan is asked once more before it.
 *
 * `--merge` refuses when a check is missing, red or out of date, and when the task is not `done`. When `main` has gained commits it
 * rebases over them and runs again what they can affect: the quick checks that read the plan, or after code the gate on the merged
 * tree (T-P6-437), with exit code 1 when that is red. What lands is always a tree the gate has judged. A rebase that loses a change stops
 * it, with the branch as it was (scripts/lib/gate-rebase.mjs); a commit that `main` holds already is left out and named. A person rebases when the branch
 * has a merge commit, when an earlier landing of the task was taken back, when `main` took back a commit the branch holds, when there is a conflict, when `main` changed the packages to install, and when both sides changed files no rule knows, or one generated file that no
 * check of the change makes again (`GENERATED`). Then, under the lock of
 * PROTOCOL §5: the merge (fast-forward only), both trackers, their commit, `--check-trackers`.
 *
 * Is an earlier landing of the task still whole in what would land? That is asked before the first check, and at the merge once more (T-P6-727). What this change takes away of it is
 * answered with `--without <landing>:<sum>`, as the refusal prints it; what main has lost already with a line and its reason in .plan/LANDED-BEFORE.md on main, once for
 * every gate. An answer is for that landing and that loss: what comes later is asked again.
 *
 * `--prepare` runs the check that `leads` in the table, `throw-free`, on the tree of this worktree at a low weight, while the gate before it runs (T-P6-794). A gate in any worktree takes
 * the green result as its own when the command and the installed packages are the same and nothing that the check reads is different. Without one it runs that check in the first stage. `node scripts/run-generators.mjs --long` ends with this command.
 *
 * The stress part of the front suite, when `heavy.mjs --parts` lets the merge go without it, is started and left running. Wait for it
 * (`--wait`) before the worktree is removed: a red one is a red main.
 *
 * What it leaves to the sentinel: the tests of other packages that use a changed source. `--list` and a green gate name them.
 *
 * The task is the one the branch names. A slice of an objective (PROTOCOL §16) or a pair gives each of its tasks: `--task <id> --task <id>`;
 * the diff then stays inside the touches of all of them together, and each has to be `done`.
 *
 * `--whole-front` runs the front suite whole, whatever `--parts` says (a task about panics,
 * containment, recursion depth or growth).
 *
 * `--suite front|translate|cli|drt`, more than once, adds that whole suite to the checks that the paths ask for (T-P6-789): for a task that its reviewer calls
 * wide. It takes no check away. It is kept with the results of this worktree for each task, so that a later gate of the task here asks for it again, and
 * `--merge` refuses without a green result of it; `--merge --suite` asks for it where no gate did.
 *
 * Exit codes: 0 green or merged, 1 a red check, 2 usage, 3 refused, also when the
 * folder of temporary files is full: that says nothing about the code; 4 `--only` ran nothing, since the change does not ask for that check.
 */
import { spawn, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { setTimeout } from "node:timers/promises"
import { parseArgs } from "node:util"
import { timeOfFiles } from "./lib/file-time.mjs"
import { asksForInstall, changedPaths, codeOnMain, git, readJson, recordsOf, refuse, Refused, requireCommitted, runs } from "./lib/gate-paths.mjs"
import { affecting, AHEAD, ALWAYS, CHECKS, FRONT_SUITE, givesOneResult, isPlan, leftToTheSentinel, notASuite, pick, runOnce, SUITES, unjudged, unknownPaths, withoutResult } from "./lib/gate-rules.mjs"
import { noteReds } from "./lib/red-before.mjs"
import { keylessLines, withoutKey } from "./lib/no-key.mjs"
import { idleMeter, noteBeside, processStart, QUICK_MEMORY } from "./lib/check-slots.mjs"
import { judgedElsewhere, notABase, noteRound } from "./lib/gate-places.mjs"
import { landingQuestion, notAnAnswer, notReady, rebaseOnto } from "./lib/gate-rebase.mjs"
import { withoutTools } from "./lib/required-tools.mjs"
import { LockRefused, primaryCheckout, withMainLock } from "./lib/main-lock.mjs"
import { littleRoom, NO_ROOM, noRoom } from "./lib/temporary-room.mjs"

const say = (message) => console.log(`gate: ${message}`)
/** The exit code of `--only` when there was nothing to run: neither green nor red. scripts/gate-together.mjs knows it. */
const NOTHING_RAN = 4

const seconds = (ms) => `${Math.round(ms / 1000)} s`

function options() {
  const flag = { type: "boolean", default: false }
  try {
    const { values } = parseArgs({ options: { task: { type: "string", multiple: true }, "whole-front": flag, list: flag, merge: flag, wait: flag, stacked: flag, above: { type: "string" }, prepare: flag, stress: flag, only: { type: "string" }, "asked-by": { type: "string" }, front: { type: "string" }, round: { type: "string" }, for: { type: "string" }, without: { type: "string", multiple: true }, suite: { type: "string", multiple: true }, help: flag } })
    if ([values.list, values.merge, values.wait, values.stress].filter(Boolean).length > 1) throw new Error("--list, --merge and --wait are three commands")
    if (values.above !== undefined && ["merge", "wait", "stress", "only", "prepare", "stacked"].some((name) => values[name])) throw new Error("--above is for a round that begins on the head of another one, and the merge counts from main")
    if (values.prepare && ["list", "merge", "wait", "stress", "only", "suite", "whole-front"].some((name) => values[name])) throw new Error("--prepare stands alone")
    // The merge would leave `--only` aside and land the change.
    if (values.only !== undefined && (values.list || values.merge || values.wait || values.stress)) throw new Error("--only runs one check and lands nothing: not with --merge, --list, --wait or --stress")
    if (values.round !== undefined && !(values.merge && /^[1-5]$/.test(values.round))) throw new Error("--round is what --merge gives its next round")
    if ([values.only, values["asked-by"], values.front].filter((value) => value === undefined).length % 3 !== 0 || !["first", "whole", undefined].includes(values.front)) throw new Error("--only is how scripts/gate-together.mjs asks for one check of --asked-by, with --front first or whole")
    const wrong = notAnAnswer(values.without ?? []) ?? notASuite(values.suite ?? [])
    if (wrong !== null) throw new Error(wrong)
    return values
  } catch (error) {
    console.error(`gate: ${error.message}; node scripts/gate.mjs --help`)
    process.exit(2)
  }
}

const root = git(process.cwd(), "rev-parse", "--show-toplevel")
process.chdir(root) // the table names files from here
const records = recordsOf(root)
const treeNow = () => git(root, "rev-parse", "HEAD^{tree}")

/**
 * Who works in this worktree now: a gate, one of its checks or scripts/gate-together.mjs, which all write `{ pid, started }` into files of its records. The stress part is none of them:
 * a rebase waits for its end. Null when nobody does.
 */
function busyHere() {
  for (const file of existsSync(records) ? readdirSync(records) : []) {
    if (!/\.(?:json|lock)$/.test(file) || file === `${STRESS.name}.json`) continue
    const record = readJson(path.join(records, file))
    if (typeof record?.pid === "number" && record.pid !== process.pid && runs(record)) return `${file.replace(/\.\w+$/, "")} of process ${record.pid}`
  }
  return null
}

/** `main has gained …`, for a message. */
const hasGained = (gained) => `main has gained ${gained.length} file(s) outside the plan (${gained.slice(0, 3).join(", ")}${gained.length > 3 ? "…" : ""})`

// --- the results -----------------------------------------------------------

const fileOf = (name, kind) => path.join(records, `${name}.${kind}`)
const readRecord = (name) => readJson(fileOf(name, "json"))
function writeRecord(name, record, kind = "json") {
  mkdirSync(records, { recursive: true })
  const draft = `${fileOf(name, kind)}.${process.pid}`
  writeFileSync(draft, JSON.stringify(record))
  renameSync(draft, fileOf(name, kind))
}

/** What is known of one check for the tree `now`: `{ state: "green" | "red" | "missing" | "stale" | "running", detail, changed }`. */
function known({ name, check, commands }, now) {
  const record = readRecord(name)
  if (record === null) return { state: "missing", detail: "never run here" }
  if (JSON.stringify(record.commands) !== JSON.stringify(commands)) return { state: "missing", detail: "its command is another one now" }
  let changed
  try {
    changed = affecting(check, changedPaths(root, record.tree, now))
  } catch {
    return { state: "missing", detail: "the tree it judged is gone" }
  }
  if (changed.length > 0) return { state: "stale", detail: `since then ${changed.slice(0, 2).join(", ")}${changed.length > 2 ? ` and ${changed.length - 2} more` : ""} changed`, changed }
  if (record.ok === null) return runs(record) ? { state: "running", detail: `pid ${record.pid}` } : { state: "missing", detail: "it was interrupted" }
  return { state: record.ok ? "green" : "red", detail: `${seconds(record.ms)}, ${Math.round(record.processor)} s of processor time, at ${record.commit.slice(0, 9)}, ${fileOf(name, "log")}` }
}

/** Where the results of `--prepare` are, for every worktree of the repository: `<check>.<tree>.json`, with the output beside it. */
const PREPARED = path.join(git(root, "rev-parse", "--path-format=absolute", "--git-common-dir"), "tsl-gate-prepared")
/** The packages that are installed here. Two worktrees with other ones say nothing about each other. */
const installed = () => {
  const lock = path.join(root, "node_modules/.pnpm/lock.yaml")
  return existsSync(lock) ? createHash("sha256").update(readFileSync(lock)).digest("hex") : "none"
}

/** The newest green result of `--prepare` that is one for the tree `now`, or null: the same command, the same packages, and nothing that the check reads is different. `{ record, log }`. */
function preparedFor({ name, check, commands }, now) {
  if (!check.leads || !existsSync(PREPARED)) return null
  const fits = ({ record }) => {
    if (record?.ok !== true || record.installed !== installed() || JSON.stringify(record.commands) !== JSON.stringify(commands)) return false
    try {
      return affecting(check, changedPaths(root, record.tree, now)).length === 0
    } catch {
      return false // the tree it judged is gone
    }
  }
  const files = readdirSync(PREPARED).filter((file) => file.startsWith(`${name}.`) && file.endsWith(".json")).map((file) => path.join(PREPARED, file))
  return files.map((file) => ({ record: readJson(file), log: file.replace(/json$/, "log") })).sort((a, b) => (b.record?.ended ?? 0) - (a.record?.ended ?? 0)).find(fits) ?? null
}

/** Makes a prepared result the one of this worktree, where the merge asks for it. */
function takePrepared(job) {
  const found = preparedFor(job, treeNow())
  if (found === null) return
  forTheReader(job.name, () => keepLog(job.name))
  mkdirSync(records, { recursive: true })
  if (existsSync(found.log)) copyFileSync(found.log, fileOf(job.name, "log"))
  writeRecord(job.name, found.record)
  say(`TAKEN  ${job.name} (green), prepared at ${found.record.commit.slice(0, 9)} in ${found.record.where}`)
}

/** What `work` gives, or null with a line that says what failed: the logs of before are for a reader, and no check ends for them. */
function forTheReader(name, work) {
  try {
    return work()
  } catch (error) {
    say(`the log of ${name} before this run: ${error.message}`)
    return null
  }
}

/** How long the log of an earlier run stays: the stack that it judged has landed by then, or was given up. */
const LOG_KEPT_MS = 7 * 24 * 3_600_000

/** Moves the log of the run before, which says why that one was red or ran at all, to `before/<check>.<when it ended>.log` (T-P6-730). */
function keepLog(name) {
  const log = fileOf(name, "log")
  if (!existsSync(log)) return
  const folder = path.join(records, "before")
  mkdirSync(folder, { recursive: true })
  renameSync(log, path.join(folder, `${name}.${statSync(log).mtime.toISOString().replaceAll(":", "-")}.log`))
  const now = timeOfFiles(folder)
  for (const old of readdirSync(folder).map((file) => path.join(folder, file))) {
    const ended = statSync(old, { throwIfNoEntry: false })?.mtimeMs // the stress part, a gate itself, clears here too
    if (now - ended > LOG_KEPT_MS) rmSync(old, { force: true })
  }
}

/** Is each change of `commit` on main, as it was or rebased? Then its results are of an earlier landing. */
function hasLanded(commit) {
  try {
    return !/^\+/m.test(git(root, "cherry", "main", commit))
  } catch {
    return false // the commit is gone, and so is what it changed
  }
}

/**
 * What the list `trial` of a check would have done (T-P6-853): the check has run as always, and this line only says that the list would have kept its last green result, and whether that was right.
 * One RED among these lines, and the list decides nothing. That green result has a file of its own: a run without a result takes the record of the check away, and the list would not have begun that run.
 */
function trialOf({ name, check, commands }, ok) {
  if (check.trial === undefined) return null
  const before = readJson(fileOf(name, "trial"))
  if (before === null || JSON.stringify(before.commands) !== JSON.stringify(commands)) return null
  const changed = changedPaths(root, before.tree, treeNow())
  if (affecting(check, changed).length === 0 || affecting({ ...check, reads: check.trial.reads }, changed).length > 0) return null
  return `TRIAL  ${name}: by the list of what it reads nothing changed since ${before.commit.slice(0, 9)}, so it would have been kept green; it is ${ok ? "green" : "RED"}`
}

/** Why a check runs that has a result already, `before`, for something that is not on main: one line, or null (T-P6-730). `log` is what the new run says. */
function whyAgain({ name, check, commands }, before, log) {
  if (before === null || hasLanded(before.commit)) return null
  const reasons = []
  if (JSON.stringify(before.commands) !== JSON.stringify(commands)) reasons.push("its command is another one")
  try {
    const changed = affecting(check, changedPaths(root, before.tree, treeNow()))
    reasons.push(changed.length === 0 ? "no file that it reads changed" : `${changed.length} file(s) that it reads changed: ${changed.slice(0, 5).join(", ")}${changed.length > 5 ? ", …" : ""}`)
  } catch {
    reasons.push("the tree it judged is gone")
  }
  const reuse = /^test-reuse: (no record counts for .*)$/m.exec(log)?.[1]
  if (reuse !== undefined) reasons.push(reuse)
  const ended = before.ok === null ? "was interrupted" : `was ${before.ok ? "green" : "RED"} in ${seconds(before.ms)}`
  return `AGAIN  ${name}: it ${ended} at ${before.commit.slice(0, 9)}; ${reasons.join("; ")}`
}

/** The most memory that a run of a check counted, by the lines of scripts/lib/memory-scope.mjs (`describeUse`); nothing when none of its commands says it. */
function memoryIn(log) {
  const uses = [...readFileSync(log, "utf8").matchAll(/^[a-z-]+: at most ([\d.]+) GiB of memory counted, [\d.]+ of it held, limit ([\d.]+)$/gm)].map(([, most, limit]) => ({ most: Number(most), limit }))
  const largest = uses.sort((a, b) => b.most - a.most)[0]
  return largest === undefined ? "" : `, at most ${largest.most} of ${largest.limit} GiB of memory`
}

// --- which checks ----------------------------------------------------------

function tasksOf(values) {
  if (values.task !== undefined) return values.task
  const task = /\bT-(?:[A-Z][A-Z0-9]*-)+\d+[a-z]?\b/.exec(git(root, "branch", "--show-current"))?.[0]
  return task === undefined ? refuse("the name of the branch holds no task: give it, or each of a slice, with --task <id>") : [task]
}

/** The suites that were asked for with `--suite`, by the task: `{ [task]: string[] }`. */
const ASKED_SUITES = path.join(records, "suites.asked")

/** The suites to run beside what the paths ask for: those of the command, and those that a gate of these tasks was asked for here. */
function suitesOf(tasks, values) {
  const kept = readJson(ASKED_SUITES) ?? {}
  const asked = new Set([...(values.suite ?? []), ...tasks.flatMap((task) => kept[task] ?? [])])
  return SUITES.filter((name) => asked.has(name))
}

/** Keeps them, so that no later gate and no merge of these tasks goes without one (T-P6-789). */
function keepSuites(tasks, values) {
  if (values.suite === undefined) return
  const kept = readJson(ASKED_SUITES) ?? {}
  mkdirSync(records, { recursive: true })
  const draft = `${ASKED_SUITES}.${process.pid}`
  writeFileSync(draft, JSON.stringify({ ...kept, ...Object.fromEntries(tasks.map((task) => [task, suitesOf([task], values)])) }))
  renameSync(draft, ASKED_SUITES)
}

/** The checks of the change from `base` to `to`, HEAD if not given: `[{ name, check, paths, commands, later }]`. */
function checksOf(base, tasks, values, to = treeNow()) {
  const paths = changedPaths(root, base, to)
  const suites = suitesOf(tasks, values)
  const jobs = pick(paths, CHECKS, undefined, suites).map(({ check, paths: own, everything }) => ({ name: check.name, check, paths: own, commands: typeof check.run === "function" ? check.run({ paths: own, tasks, everything, above: values.above }) : check.run }))
  const front = jobs.find(({ name }) => name === "front-suite")
  if (front !== undefined && !values["whole-front"] && !suites.includes("front")) {
    const whole = known(front, treeNow()).state === "green"
    const parts = whole ? null : spawnSync("node", ["scripts/heavy.mjs", "--parts", base], { cwd: root, encoding: "utf8" })
    if (parts !== null && parts.status !== 0 && parts.status !== 3) refuse(`heavy.mjs --parts failed: ${parts.stderr}`)
    if (parts?.status === 0) {
      front.commands = FRONT_SUITE.first
      const cheap = jobs.find(({ name }) => name === "front-first")
      if (cheap !== undefined) cheap.commands = FRONT_SUITE.cheap.first
      jobs.push({ ...STRESS, paths: front.paths })
    }
  }
  const once = runOnce(jobs)
  return { paths, suites, jobs: once.filter(({ commands }) => commands.length > 0), left: once.flatMap(({ name, left = {} }) => Object.entries(left).map(([other, files]) => ({ name, other, files }))) }
}

// --- running ---------------------------------------------------------------

const running = new Set()
/** The stress part that this gate has started. It outlives a gate that ends, and not one that is ended: nobody would read its result (T-P6-447). */
let ownStress = null
/** The gate of the merged tree, which this one has started. It ends its own checks, and what it has begun of a merge it finishes: its group holds the git of that merge. */
let second = null
/** A signal ends this gate. It goes only when what it started is gone: until then nobody else may begin in this worktree, and no further command starts. */
let isEnding = false
function hasExited(child) {
  if (child === null || child.exitCode !== null || child.signalCode !== null) return
  child.ref() // the stress part was let go: with nothing else left Node would end here, with 13
  return new Promise((resolve) => child.on("exit", resolve))
}
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, async () => {
    if (isEnding) return
    isEnding = true
    const groups = [...running].map(({ pid }) => pid)
    for (const { pid } of running) {
      try {
        process.kill(-pid, signal === "SIGINT" ? "SIGTERM" : signal) // its whole group: a build of Lean outlives the step that started it
      } catch {
        // it has just ended
      }
    }
    second?.kill("SIGTERM")
    ownStress?.kill("SIGTERM") // a gate itself: it ends its check, or has ended
    if (groups.length > 0 || second !== null || ownStress !== null) await Promise.all([...groups.map(groupGone), hasExited(second), hasExited(ownStress)])
    process.exit(128 + os.constants.signals[signal])
  })
}

/**
 * TSL_PARTIAL_OK, by which a partial run that passed exits 0, is for run-check.mjs alone: a variable enters the key of the records of
 * T-P6-375, and the sentinel would run again each test file that a suite has run here.
 */
function environment(args) {
  mkdirSync(path.join(root, ".tmp"), { recursive: true })
  return { ...process.env, TMPDIR: path.join(root, ".tmp"), ...(args[0] === "scripts/run-check.mjs" ? { TSL_PARTIAL_OK: "1" } : {}) }
}

/** `sh` runs the command and writes last what it and its children used: two lines of `times`, the second for them, user and system. */
const TIMED = '"$@"; code=$?; times; exit $code'
function processorSeconds(log) {
  const [user, system] = [...(readFileSync(log, "utf8").trimEnd().split("\n").at(-1) ?? "").matchAll(/(\d+)m([\d.]+)s/g)].map(([, minutes, rest]) => Number(minutes) * 60 + Number(rest))
  return system === undefined ? 0 : user + system
}

/** Checks that end together: `ended` once `end` was called, and the commands of theirs that run. `changed` is called whenever one begins or ends. */
class Together {
  ended = false
  /** What the line of an ended check says. */
  why = ""
  running = new Set()
  changed = () => {}
  add(child) {
    this.running.add(child)
    this.changed()
  }
  delete(child) {
    if (this.running.delete(child)) this.changed()
  }
  end(why) {
    if (this.ended) return
    this.ended = true
    this.why = why
    for (const { pid } of this.running) {
      try {
        process.kill(-pid, "SIGTERM")
      } catch {
        // it has just ended
      }
    }
  }
}

/** Resolves when nothing of the process group `pid` is left: `sh` ends at once, and what it started takes its scope of systemd down first. */
async function groupGone(pid) {
  for (const end = Date.now() + 30_000; Date.now() < end; await setTimeout(50)) {
    try {
      process.kill(-pid, 0)
    } catch {
      return
    }
  }
  say(`the process group ${pid} was ended 30 s ago and still runs`)
}

/** Runs one command, with what it says in the open file `log`, and resolves to its exit code; null when it did not start or was ended. */
function runCommand([program, ...args], log, together = new Together()) {
  return new Promise((resolve) => {
    if (isEnding) return
    const child = spawn("sh", ["-c", TIMED, "sh", program, ...args], { cwd: root, env: environment(args), stdio: ["ignore", log, log], detached: true })
    if (child.pid !== undefined) {
      running.add(child)
      together.add(child)
    }
    child.on("error", (error) => {
      running.delete(child)
      writeFileSync(log, `cannot start: ${error.message}\n`)
      resolve(null)
    })
    child.on("exit", async (code) => {
      together.delete(child)
      if (together.ended) await groupGone(child.pid)
      running.delete(child)
      if (!isEnding) resolve(code)
    })
  })
}

/** Did a command that ended with `code` have no room for temporary files? What is red in a full folder says nothing about the code. */
const hadNoRoom = (code) => code === NO_ROOM || (code !== 0 && noRoomHere() !== null)

/** The line of a suite that took no result from a record and left none (T-P6-709): scripts/lib/test-reuse.mjs writes it. A check that asks for that itself is no news. */
const NOTHING_REUSED = /^test-reuse: every test file runs in vitest: (.*)$/m

/** The line of a suite that ran files again whose inputs were on record, for the shell, the packages or a tool of this run (T-P6-737). */
const ONLY_SHARED = /^test-reuse: (ONLY .*)$/gm

/** The line of a suite whose second run of a test file showed that the list of its inputs is wrong (T-P6-849). The suite can be green all the same: vitest has judged the file. */
const WRONG_LIST = /^test-reuse: (A LIST BY HAND IS WRONG: .*)$/gm

/** Has what the check reads changed since `tree`, by a commit or an edit? A result is about the tree it began with, and is none then. */
function movedSince(check, tree) {
  const edited = git(root, "status", "--porcelain", "-z", "--no-renames").split("\0").filter(Boolean).map((line) => line.slice(3))
  return affecting(check, [...changedPaths(root, tree, treeNow()), ...edited]).length > 0
}

/**
 * Runs one check: true when it is green, false when it is red. No result is null when the folder of temporary files is full, and "moved" when what the
 * check reads changed meanwhile. The folder is asked before each command,
 * and again after one that failed (`hadNoRoom`). A folder that has room again by then is not seen.
 * A check that was ended with others, `together`, is "ended" and has no record. One that was green before that keeps it.
 */
async function runCheck(job, together = new Together()) {
  const { name, check, commands } = job
  const started = Date.now()
  const before = readRecord(name)
  const record = { commands, tree: treeNow(), commit: git(root, "rev-parse", "HEAD"), ok: null, pid: process.pid, started: processStart(process.pid) }
  writeRecord(name, record)
  forTheReader(name, () => keepLog(name))
  ranHere.add(name)
  const log = openSync(fileOf(name, "log"), "w")
  let ok = true
  let full = false
  let ended = false
  let processor = 0
  for (const [program, ...args] of commands) {
    ended = together.ended
    if (ended) break
    const short = noRoomHere()
    if (short !== null) {
      writeFileSync(log, `${short}\n`)
      ok = false
      full = true
      break
    }
    writeFileSync(log, `$ ${program} ${args.join(" ")}\n`)
    const code = await runCommand([program, ...args], log, together)
    ok = code === 0
    ended = together.ended && !ok
    if (ended) break
    full = hadNoRoom(code)
    processor += processorSeconds(fileOf(name, "log"))
    if (!ok) break
  }
  closeSync(log)
  if (ended) {
    rmSync(fileOf(name, "json"), { force: true })
    say(`ENDED  ${name}  ${seconds(Date.now() - started)}: ${together.why}`)
    return "ended"
  }
  const moved = movedSince(check, record.tree)
  if (moved || full) rmSync(fileOf(name, "json"), { force: true })
  else writeRecord(name, { ...record, ok, ms: Date.now() - started, processor })
  const verdict = moved ? "NO RESULT, the worktree changed while it ran" : full ? "NO RESULT, the folder of temporary files is full" : ok ? "green" : "RED"
  say(`${verdict}  ${name}  ${seconds(Date.now() - started)}, ${Math.round(processor)} s of processor time${memoryIn(fileOf(name, "log"))}${ok ? "" : `  ${fileOf(name, "log")}`}`)
  const alone = commands.some((command) => command.includes("TSL_TEST_FRESH=1") || command.includes("--fresh")) ? undefined : NOTHING_REUSED.exec(readFileSync(fileOf(name, "log"), "utf8"))?.[1]
  if (alone !== undefined) say(`NO REUSE ${name}: ${alone}`)
  const again = forTheReader(name, () => whyAgain(job, before, readFileSync(fileOf(name, "log"), "utf8")))
  if (again !== null) say(again)
  if (check.trial !== undefined && !moved && !full) {
    const trial = forTheReader(name, () => trialOf(job, ok))
    if (trial !== null) say(trial)
    if (ok) writeRecord(name, { commands, tree: record.tree, commit: record.commit }, "trial")
    else rmSync(fileOf(name, "trial"), { force: true })
  }
  for (const [, what] of readFileSync(fileOf(name, "log"), "utf8").matchAll(ONLY_SHARED)) say(`NO REUSE ${name}: ${what}`)
  for (const [, what] of readFileSync(fileOf(name, "log"), "utf8").matchAll(WRONG_LIST)) say(`${name}: ${what}`)
  if (!ok && !moved && !full && isLong(job) && !name.endsWith("-first")) noteReds(root, { check: name, commit: record.commit, log: readFileSync(fileOf(name, "log"), "utf8") }, say)
  if (!ok) console.log(readFileSync(fileOf(name, "log"), "utf8").trimEnd().split("\n").slice(-30).map((line) => `    ${line}`).join("\n"))
  return moved ? "moved" : full ? null : ok
}

/** The checks that this gate has run, or has begun. */
const ranHere = new Set()
/** The step that the full check runs after its builds. It takes a place in the queue, and no record of it counts: it is about the folder `.lake`, which no tree of git holds. */
const WHOLE_BUILD = { name: "whole-build", commands: [["node", "scripts/run-check.mjs", "--step", "80-old-compiled-files"]], check: { name: "whole-build", seconds: 60, when: ["lean/", "proof/", "lakefile.toml"] } }

/** What a green check says that it leaves to the check of main (scripts/tests-of-packages.mjs), from its log. */
const leftIn = ({ name }) => (existsSync(fileOf(name, "log")) ? readFileSync(fileOf(name, "log"), "utf8").split("\n").filter((line) => line.startsWith("LEFT TO THE CHECK OF MAIN")) : [])

/**
 * At a time, of the checks that wait in the queue of heavy.mjs, and again of the others, which would stand idle behind them. The queue has
 * three places for suites: with more, one gate would stand there ahead of everybody who comes later. Two of them take the longest that waits: begun last,
 * they would run alone at the end (T-P6-703). The third takes the shortest, so that what is red soon is known soon.
 */
const TAKES = ["pop", "pop", "shift"]
/**
 * The check-steps that make committed files again, for minutes (`MADE_BY_STEP`, T-P6-684). They have a lane of their own, so that they begin with the first of the others
 * and no short check waits behind them. The longest is the first.
 */
const makesFiles = ({ commands }) => commands.some((command) => command.includes("--kept"))
/** A check of so many seconds or more is of the second stage, but for those that the table puts in the first one. */
const LONG_S = 100
const isLong = ({ check }) => check.seconds >= LONG_S
const waitsInQueue = ({ commands }) => commands.some((command) => command.includes("scripts/heavy.mjs"))

/** What is short where the checks write: their TMPDIR is in the worktree. */
const noRoomHere = () => noRoom({ folders: [root, "/tmp"] })

/**
 * What judges the records (`last`) is asked after each suite too, with the command `early` (T-P6-595): a record that turns it red can be there an hour
 * before the last suite ends. The answer is about the records written since the question before, the first one about all there are. `ask` asks. A red
 * answer is the record of the check, so that the shared gate finds the branch, and the gate is red at its end. It ends no other check: what is missing is mostly a row of a table, and what is green by
 * then stays, but for what reads the table (T-P6-794). A green answer is none: only the run at the end measures the changed tests without a record.
 */
function earlyQuestion(job) {
  let since = 0
  let ended = 0
  let asked = 0
  let red = null
  let turn = Promise.resolve()
  const ask = async () => {
    if (red !== null || asked === ended) return // another suite has ended since, and the question after it was about both
    asked = ended
    const from = since
    const { name } = job
    // Of the clock that says when a record was written.
    since = timeOfFiles(path.dirname(fileOf(name, "log")))
    const command = job.check.early(from)
    const draft = fileOf(name, "early.log")
    const log = openSync(draft, "w")
    writeFileSync(log, `$ ${command.join(" ")}\n`)
    const started = Date.now()
    const record = { commands: job.commands, tree: treeNow(), commit: git(root, "rev-parse", "HEAD"), ok: false, pid: process.pid, started: processStart(process.pid) }
    const code = await runCommand(command, log)
    closeSync(log)
    const text = readFileSync(draft, "utf8").trimEnd()
    if (code === 0) return
    const why = hadNoRoom(code) ? "the folder of temporary files is full" : movedSince(job.check, record.tree) ? "the worktree changed while it ran" : code === null ? "it was ended" : code !== 1 ? `exit code ${code}` : null
    if (why !== null) {
      // The next question is about these records too, and the run at the end about all.
      since = from
      say(`no early answer of ${name}: ${why}  ${draft}`)
      return
    }
    forTheReader(name, () => keepLog(name))
    renameSync(draft, fileOf(name, "log"))
    const processor = processorSeconds(fileOf(name, "log"))
    red = { ...record, ms: Date.now() - started, processor }
    writeRecord(name, red)
    say(`RED  ${name}, asked early: the gate is red at its end, and the other checks go on and keep their results  ${seconds(Date.now() - started)}, ${Math.round(processor)} s of processor time${memoryIn(fileOf(name, "log"))}  ${fileOf(name, "log")}`)
    console.log(text.split("\n").slice(-30).map((line) => `    ${line}`).join("\n"))
  }
  return {
    ask() {
      if (job === undefined) return Promise.resolve()
      ended++
      return (turn = turn.then(ask))
    },
    isRed: () => red !== null,
    /** The run at the end names every record that is wrong, those of the last suites too. It cannot make the gate green: what was red here was read in a record. */
    keepRed() {
      if (readRecord(job.name)?.ok !== false) writeRecord(job.name, red)
    },
  }
}

/**
 * The two stages of a round (T-P6-832, PROTOCOL §9.2): the checks `second`, which are dear, begin when all the other `jobs` are green. One that is not green lets the others of the
 * first stage run to their end, so that one round shows all that it finds, and none of the second begins. Only the long ones with one result for the whole end at a red quick check
 * (`whole`, T-P6-856): the next head would mostly run them again, while a suite keeps what each of its files found. When every check of the first stage has begun and the processor has room,
 * the dear ones begin before its end, and a red one ends them (`dear`).
 */
class Stages {
  dear = new Together()
  whole = new Together()
  green = new Set()
  /** Why the second stage does not begin though the first one is green. */
  refused = null
  #isOpen = false
  #ended = new Set()
  #wake = () => {}
  #next = new Promise((resolve) => (this.#wake = resolve))
  constructor(jobs, second) {
    this.second = second
    this.open = new Set(jobs.filter((job) => !second.includes(job))) // the first stage: not green yet
    this.waiting = new Set(this.open) // and not begun
  }
  isDear = (job) => this.second.includes(job)
  /** The second stage of a suite takes what its first one ran green, so it waits for that one in any case. */
  mayBegin(job) {
    if (this.whole.ended && givesOneResult(job.check)) return false
    return !this.isDear(job) || (this.#isOpen && !this.dear.ended && ![...this.open].some(({ name }) => name === job.name.replace(/-suite$/, "-first")))
  }
  /** What `job` is ended with, if anything. */
  groupOf = (job) => (this.isDear(job) ? this.dear : givesOneResult(job.check) ? this.whole : undefined)
  /** Resolves when another check may begin, or none will. */
  changed = () => this.#next
  #change() {
    this.#wake()
    this.#next = new Promise((resolve) => (this.#wake = resolve))
  }
  begins(job) {
    this.waiting.delete(job)
  }
  ends(job, result) {
    this.#ended.add(job)
    if (result === true) this.green.add(job)
    if (this.isDear(job)) return
    if (result === true) this.open.delete(job)
    else this.dear.end("a check of the first stage is not green")
    if (result === false && job.check.first && !job.check.planOnly) this.#endWhole(job)
    if (this.open.size === 0) this.#begin()
    this.#change()
  }
  #endWhole({ name }) {
    const left = [...this.open].filter((job) => givesOneResult(job.check) && !this.#ended.has(job)).map((job) => job.name)
    if (this.whole.ended || left.length === 0) return
    this.whole.end(`${name} is red`)
    say(`${name} is red, so this round does not land. It ends ${left.join(", ")}, or does not begin it: each has one result for the whole, and the next head would mostly run it again. The other checks of the first stage go on and keep what they find`)
  }
  #begin() {
    if (this.#isOpen || this.dear.ended || this.second.length === 0) return
    const other = judgedElsewhere(root)
    if (other === null) {
      this.#isOpen = true
      return
    }
    if (this.open.size > 0) return // asked again at the end of the first stage
    this.refused = `the first stage is green, and the second one does not begin: ${other.tasks.join(", ")} is judged in ${other.root} too, which began before. A task belongs to one place (PROTOCOL §9.2): take it out of one of the two rounds`
    this.dear.end("the second stage is refused")
  }
  /** An earlier gate can have found all of the first stage green. */
  start() {
    if (this.open.size === 0) this.#begin()
  }
  /** It only makes the second stage begin earlier, so without an answer that one begins at the end of the first. */
  async lookAhead() {
    const idle = idleMeter(AHEAD.ms)
    while (this.second.length > 0 && !this.#isOpen && !this.dear.ended) {
      const now = idle()
      if (this.waiting.size === 0 && now !== null && now.share !== null && now.share + now.yielded >= AHEAD.idle) {
        this.#begin()
        if (this.#isOpen) {
          say(`the second stage begins before the end of the first one: ${Math.round(100 * (now.share + now.yielded))} % of the processor has nothing to do, and only ${[...this.open].map(({ name }) => name).join(", ")} still run`)
          this.#change()
          return
        }
      }
      await setTimeout(Math.min(2000, AHEAD.ms / 2), undefined, { ref: false })
    }
  }
}

/**
 * Runs the jobs: the quick ones, beside them the build of Lean and after it the others (T-P6-733), in two stages (`Stages`), and then what judges their records (`last`), each in the order
 * of `TAKES`. Those that compile Lean go one after the other, the longest first, beside all the rest (T-P6-499). Without the build of Lean none of the others begins. True when all are green.
 */
async function runAll(jobs) {
  const byTime = [...jobs].sort((a, b) => a.check.seconds - b.check.seconds)
  const build = byTime.filter(({ name }) => name === "lean-build")
  const quick = byTime.filter(({ check }) => check.first)
  const last = byTime.filter(({ check }) => check.last)
  const early = earlyQuestion(last.find(({ check }) => check.early !== undefined))
  const suites = byTime.filter((job) => ![quick, build, last].some((stage) => stage.includes(job)))
  /** The suites that have not ended. */
  let left = suites.length
  const stages = new Stages([...quick, ...build, ...suites], suites.filter((job) => job.check.stage === 2 || (isLong(job) && job.check.stage !== 1 && !job.check.leads)))
  /** Resolves to the result of each check of `stage` that ran. */
  const run = async (stage, together, isSuites = false) => {
    const results = []
    const queues = []
    /** The long checks of the first stage go before the short ones. Those of the second stay in their queues meanwhile, so that each queue goes on as one: two that compile never run side by side. */
    const takeFrom = (queue, take) => {
      const free = queue.filter((job) => stages.mayBegin(job))
      const long = free.filter((job) => !stages.isDear(job) && isLong(job))
      const job = (long.length > 0 ? long : free).at(take === "pop" ? -1 : 0)
      if (job !== undefined) queue.splice(queue.indexOf(job), 1)
      return job
    }
    const lane = async (queue, take) => {
      while (queue.length > 0) {
        const job = takeFrom(queue, take)
        if (job === undefined) {
          if (stages.dear.ended) return
          await stages.changed()
          continue
        }
        stages.begins(job)
        const result = await runCheck(job, stages.groupOf(job) ?? together)
        results.push(result)
        stages.ends(job, result)
        // After the last suite the run at the end comes at once.
        if (isSuites) left--
        if (isSuites && result === true && left > 0) await early.ask()
      }
    }
    const compiling = stage.filter(({ check }) => check.compiles)
    const making = stage.filter((job) => makesFiles(job) && !compiling.includes(job))
    const others = stage.filter((job) => !compiling.includes(job) && !making.includes(job))
    const beside = [others.filter(waitsInQueue), others.filter((job) => !waitsInQueue(job))]
    queues.push(compiling, making, ...beside)
    await Promise.all([lane(compiling, "pop"), lane(making, "pop"), ...beside.flatMap((queue) => TAKES.map((take) => lane(queue, take)))])
    return results
  }
  const green = (results) => {
    if (results.includes(false) || results.includes("moved")) return false
    if (results.includes(null)) refuse(noRoomHere() ?? "a check found no room for temporary files, and there is some now: run the gate again")
    return true
  }
  const buildAndSuites = async () => {
    const built = await run(build)
    if (!built.every((result) => result === true)) return built
    const unprepared = suites.filter(({ check }) => check.leads).map(({ name }) => name)
    if (unprepared.length > 0) say(`${unprepared.join(", ")} runs in the first stage, since nobody has prepared it for this tree (node scripts/gate.mjs --prepare)`)
    if (stages.second.length > 0) say(`second stage, when all others are green: ${stages.second.map(({ name }) => name).join(", ")}`)
    stages.start()
    stages.lookAhead().catch((error) => say(`the second stage does not begin ahead: ${error.message}`))
    return [...built, ...(await run(suites, undefined, true))]
  }
  // They stand in no slot, and the first suites begin in the same second: the queue has to know what they may still take.
  const runQuick = async () => {
    if (quick.length === 0) return []
    const beside = noteBeside(QUICK_MEMORY, `the quick checks of a gate in ${root}`, undefined, (why) => say(`the queue does not know what memory the quick checks may take: ${why}`))
    const short = new Together()
    short.changed = () => beside.holds([...short.running].map(({ pid }) => pid))
    try {
      return await run(quick, short)
    } finally {
      beside.end()
    }
  }
  const all = (await Promise.all([runQuick(), buildAndSuites()])).flat()
  if (!green(all)) return false
  if (stages.refused !== null) refuse(stages.refused)
  // No red, and yet one that did not run: that is never green, whatever became of its turn.
  const without = jobs.filter((job) => !last.includes(job) && !stages.green.has(job)).map(({ name }) => name)
  if (without.length > 0) refuse(`no check is red, and ${without.join(", ")} did not run: this is a fault of the gate`)
  if (!early.isRed()) return green(await run(last))
  await run(last)
  early.keepRed()
  return false
}

function describe(jobs, now, suites) {
  for (const job of jobs) {
    const { name, check, paths, later } = job
    const asked = check.when === ALWAYS ? "every change" : paths.length === 0 ? suites.some((suite) => [`${suite}-suite`, `${suite}-first`].includes(name)) ? "--suite" : "a path no rule knows, or a check that needs it" : `${paths[0]}${paths.length > 1 ? ` and ${paths.length - 1} more` : ""}`
    const { state, detail } = known(job, now)
    console.log(`${state.padEnd(8)} ${name}${later ? " (no merge waits for it)" : ""}: asked for by ${asked}\n           ${check.why}\n           ${detail}`)
  }
}

/** The commit of `--above` by its whole name. Refuses for one that is no base of a round. */
function baseOf(above) {
  let commit
  try {
    commit = git(root, "rev-parse", "--verify", "--quiet", `${above}^{commit}`)
  } catch {
    refuse(`--above ${above}: there is no such commit`)
  }
  const reason = notABase(root, commit)
  return reason === null ? commit : refuse(`--above ${above}: ${reason}`)
}

async function gate(values) {
  if (values.above !== undefined) values.above = baseOf(values.above)
  if (!values.list) {
    requireCommitted(root)
    keepSuites(tasksOf(values), values)
    const main = git(root, "rev-parse", "main")
    const gained = codeOnMain(root, main)
    if (gained.length > 0) {
      if (values.stacked) refuse(`${hasGained(gained)}: the branches have to be stacked on it again`)
      if (values.above !== undefined) refuse(`${hasGained(gained)}: put the round on the head that the other place has now, or on main`)
      if (path.resolve(primaryCheckout(root)) === path.resolve(root)) refuse(`${hasGained(gained)}, and this is the primary checkout: it is not rebased`)
      const busy = busyHere()
      if (busy !== null) refuse(`${hasGained(gained)}, and this worktree is in use (${busy}): nothing is rebased under it`)
      process.exitCode = await followMain(main, gained, tasksOf(values), values, 1)
      return
    }
  }
  const ok = await judge(values)
  process.exitCode = ok ? 0 : 1
}

/**
 * For scripts/gate-together.mjs, which looks for the branch at fault: the one check `only` on the tree of now, with the commands that the change up to the
 * commit `asked-by` has, and the part of the front suite, `front`, that was red there: a smaller change can wait for less of it. It judges no change, and
 * writes the record of that check for this tree like any other run.
 */
async function only(values) {
  const names = [...CHECKS.map(({ name }) => name), STRESS.name]
  if (!names.includes(values.only)) {
    console.error(`gate: there is no check ${values.only}, so nothing ran; the checks are ${names.join(", ")}`)
    process.exit(2)
  }
  requireCommitted(root)
  const { paths, jobs, left } = checksOf(git(root, "merge-base", "main", "HEAD"), tasksOf(values), { ...values, "whole-front": true }, git(root, "rev-parse", `${values["asked-by"]}^{tree}`))
  const job = [...jobs, STRESS].find(({ name }) => name === values.only)
  if (values.front === "first" && job?.name === "front-suite") job.commands = FRONT_SUITE.first
  if (values.front === "first" && job?.name === "front-first") job.commands = FRONT_SUITE.cheap.first
  if (job === undefined) {
    const asks = pick(paths).some(({ check }) => check.name === values.only)
    say(`NOTHING RAN: ${asks ? `${values.only} has no command on this tree` : `none of the ${paths.length} changed path(s) asks for ${values.only}`}. This is no green result (exit code ${NOTHING_RAN})`)
    process.exitCode = NOTHING_RAN
    return
  }
  sayLeft(left.filter(({ name }) => name === job.name))
  const kept = known(job, treeNow()).state === "green"
  if (kept) say(`kept   ${job.name} (green)`)
  const ok = kept || (await runCheck(job))
  if (ok === null) refuse(noRoomHere() ?? "there was no room for temporary files")
  // Red would send a branch out of a shared gate for it.
  if (ok === "moved") refuse(`${job.name} has no result: the worktree changed while it ran`)
  process.exitCode = ok ? 0 : 1
}

/** How long a prepared result stays. */
const PREPARED_KEPT_MS = 7 * 24 * 3_600_000

/** Runs the checks that `lead` before the gate, for any worktree. What they need built is built first, as in the gate. */
async function prepare() {
  requireCommitted(root)
  const paths = changedPaths(root, git(root, "merge-base", "main", "HEAD"), treeNow())
  const jobs = pick(paths).map(({ check, paths: own, everything }) => ({ name: check.name, check, commands: typeof check.run === "function" ? check.run({ paths: own, tasks: [], everything }) : check.run }))
  const leading = jobs.filter(({ check, commands }) => check.leads && commands.length > 0)
  if (leading.length === 0) say(`nothing to prepare: none of the ${paths.length} changed path(s) asks for ${CHECKS.filter(({ leads }) => leads).map(({ name }) => name).join(", ")}`)
  for (const job of leading) {
    if (preparedFor(job, treeNow()) !== null) {
      say(`kept   ${job.name} (green), prepared before`)
      continue
    }
    if (known(job, treeNow()).state === "running") refuse(`a gate runs ${job.name} in this worktree`)
    const build = job.check.builds ? jobs.find(({ name }) => name === "lean-build") : undefined
    for (const each of [build, job]) {
      if (each === undefined || known(each, treeNow()).state === "green") continue
      const ok = await runCheck(each)
      if (ok === null || ok === "moved") refuse(ok === null ? noRoomHere() ?? "there was no room for temporary files" : `${each.name} has no result: the worktree changed while it ran`)
      if (!ok) {
        process.exitCode = 1
        return
      }
    }
    const { tree, ...record } = readRecord(job.name)
    mkdirSync(PREPARED, { recursive: true })
    for (const old of readdirSync(PREPARED).map((file) => path.join(PREPARED, file))) if (Date.now() - (statSync(old, { throwIfNoEntry: false })?.mtimeMs ?? 0) > PREPARED_KEPT_MS) rmSync(old, { force: true })
    const to = path.join(PREPARED, `${job.name}.${tree}`)
    copyFileSync(fileOf(job.name, "log"), `${to}.log`)
    writeFileSync(`${to}.${process.pid}`, JSON.stringify({ ...record, tree, installed: installed(), where: root, ended: Date.now() }))
    renameSync(`${to}.${process.pid}`, `${to}.json`)
    say(`PREPARED ${job.name} (green) on tree ${tree.slice(0, 9)}, for the gate of any worktree`)
  }
}

/** Which test files a check leaves to another one. Its own green says nothing of them. */
const sayLeft = (left) => {
  for (const { name, other, files } of left) say(`${name} leaves ${files.length} test file(s) to ${other}${name === "script-tests" ? `: ${files.join(", ")}` : ""}`)
}

/**
 * Has each test file that a check left to another one a result there (T-P6-885)? One without is red by its name, and the check that should have it has no record any more, so that the next gate
 * runs it: a file that nobody ran is never green.
 */
function hasAll(left) {
  const missing = left.flatMap(({ name, other, files }) => {
    const none = withoutResult(existsSync(fileOf(other, "log")) ? readFileSync(fileOf(other, "log"), "utf8") : null, files)
    if (none.length === 0) return []
    rmSync(fileOf(other, "json"), { force: true })
    return [`${other} has no result of ${none.join(", ")}, which ${name} left to it: it runs again with the next gate  ${fileOf(other, "log")}`]
  })
  for (const line of missing) say(`RED  ${line}`)
  return missing.length === 0
}

/**
 * Builds Lean's libraries whole before the first stage when they are not (T-P6-885). `lean-build` runs for a change of a Lean file only, and its green is about the sources: nobody else sees
 * what a broken build left in this worktree, and each test that reads it then runs in every gate again. The quick checks read no build.
 */
async function leanIsWhole(open) {
  if (open.every(({ check }) => check.first) || open.some(({ name }) => name === "lean-build")) return true
  const { status, stdout, stderr } = spawnSync("node", ["scripts/lib/old-compiled.mjs", "--ask"], { cwd: root, encoding: "utf8" })
  if (status === 0) return true
  say(`the build of Lean in this worktree is not made from its sources, or not whole: ${stdout.trim() || stderr.trim() || `no answer (${status})`}. It is made so now, before the first check`)
  return (await runCheck(WHOLE_BUILD)) === true
}

/** Runs the checks of the change that are not green on the tree of now, or lists them. True when none is red. */
async function judge(values) {
  const base = git(root, "merge-base", "main", "HEAD")
  const { paths, suites, jobs, left } = checksOf(base, tasksOf(values), values)
  if (paths.length === 0) refuse("no change to main")
  sayLeft(left)
  if (suites.length > 0) say(`asked for with --suite, now or by an earlier gate of the task here: ${suites.join(", ")}`)
  const unknown = unknownPaths(paths)
  if (unknown.length > 0) say(`no rule knows ${unknown.join(", ")}: every check runs`)
  if (values.list) {
    describe(jobs, treeNow(), suites)
    for (const job of jobs) if (known(job, treeNow()).state !== "green" && preparedFor(job, treeNow()) !== null) say(`the gate takes ${job.name} as prepared, green`)
    leftToTheSentinel(paths, jobs).forEach(say)
    return true
  }
  // Before the first check: git has the answer now, and a green gate is not refused for it at the merge (T-P6-727).
  requireLandings(git(root, "rev-parse", "main"), tasksOf(values), values)
  for (const job of jobs) if (["missing", "stale"].includes(known(job, treeNow()).state)) takePrepared(job)
  const states = jobs.map((job) => ({ job, ...known(job, treeNow()) }))
  const busy = states.filter(({ job, state }) => state === "running" && !job.later)
  if (busy.length > 0) refuse(`another gate runs in this worktree: ${busy[0].job.name}, ${busy[0].detail}`)
  for (const { job, state } of states) if (state === "green" || state === "running") say(`kept   ${job.name} (${state})`)
  const open = states.filter(({ state }) => state !== "green" && state !== "running").map(({ job }) => job)
  const short = open.length === 0 ? null : noRoomHere()
  if (short !== null) refuse(short)
  const soon = open.length === 0 ? null : littleRoom({ folders: [root, "/tmp"] })
  if (soon !== null) say(soon)
  if (open.some(({ later }) => later)) {
    await startStress()
    say("the stress part of the front suite runs on its own: `node scripts/gate.mjs --wait` before the worktree is removed")
  }
  noteRound(root, tasksOf(values))
  const ok = (await leanIsWhole(open)) && (await runAll(open.filter(({ later }) => !later))) && hasAll(left)
  keylessLines([...ranHere].flatMap((name) => withoutKey(readFileSync(fileOf(name, "log"), "utf8")))).forEach(say)
  noteRound(root, tasksOf(values), ok)
  if (ok && values.above !== undefined) say(`the touches were counted above ${values.above.slice(0, 9)}: once that is on main, give the gate once more without --above, and then --merge`)
  say(ok ? `GREEN: ${jobs.length} checks on tree ${treeNow().slice(0, 9)}` : "RED: a check above is red, and the later ones did not run")
  if (ok) [...leftToTheSentinel(paths, jobs), ...jobs.flatMap(leftIn)].forEach(say)
  return ok
}

// --- the merge -------------------------------------------------------------

function requireDone(task) {
  const files = git(root, "ls-files", "--", `.plan/**/${task}-*.md`, `.tasks/**/${task}-*.md`).split("\n").filter(Boolean)
  if (files.length !== 1) refuse(`${files.length} task files of ${task}`)
  const status = /^status: *(\S+)/m.exec(readFileSync(path.join(root, files[0]), "utf8"))?.[1]
  if (status !== "done") refuse(`the status of ${task} is ${status}, not done (${files[0]})`)
}

/** Refuses unless every check of the change is green; only what the plan alone made old runs again. */
async function requireGreen(base, tasks, values) {
  const { jobs, left } = checksOf(base, tasks, values)
  const states = jobs.map((job) => ({ job, ...known(job, treeNow()) }))
  const byPlan = ({ state, changed }) => state === "stale" && changed.every(isPlan)
  const open = states.filter((entry) => entry.state !== "green" && !byPlan(entry) && !(entry.job.later && entry.state === "running"))
  if (open.length > 0) refuse(`not judged, run the gate:\n${open.map(({ job, state, detail }) => `  ${state} ${job.name}: ${detail}`).join("\n")}`)
  const again = states.filter(byPlan).map(({ job }) => job)
  if (again.length > 0) say(`the plan changed: ${again.map(({ name }) => name).join(", ")} again`)
  if (!(await runAll(again))) refuse("red on the plan as it is now")
  // A gate says it at its end. With `--only`, or after a gate that was ended before, nobody has compared yet.
  if (!hasAll(left)) refuse("a test file has no result, run the gate")
}

const MAX_ROUNDS = 5

/**
 * `main` has gained code, before a gate (T-P6-833) or at the merge (T-P6-437): rebases, and lets the gate of the rebased tree, which may be another one, judge it, and merge it at the merge. Resolves to its exit
 * code. The branch stays as it was when this refuses.
 */
async function followMain(main, gained, tasks, values, round) {
  const base = git(root, "merge-base", main, "HEAD")
  if (round === MAX_ROUNDS) refuse(`main gained code ${MAX_ROUNDS} times while the gate ran: try again`)
  const install = gained.filter(asksForInstall)
  if (install.length > 0) refuse(`main changed ${install.join(", ")}: rebase, run node scripts/new-worktree.mjs --packages, then the gate`)
  const [mine, theirs] = [changedPaths(root, base, treeNow()), changedPaths(root, base, main)]
  const both = [mine, theirs].map((paths) => unknownPaths(paths))
  if (both.every((unknown) => unknown.length > 0)) refuse(`this branch changed ${both[0].join(", ")} and main ${both[1].join(", ")}, which no rule knows: rebase, look at them together, then run the gate`)
  const made = unjudged(mine.filter((file) => theirs.includes(file)), checksOf(base, tasks, values).jobs.map(({ name }) => name))
  if (made.length > 0) refuse(`this branch and main both changed ${made.join(", ")}, which a command writes and no check here makes again: rebase, run that command, then the gate`)
  if (known(STRESS, treeNow()).state === "running") {
    say("the stress part of the front suite reads this worktree: the rebase waits for its end")
    while (known(STRESS, treeNow()).state === "running") await setTimeout(2000)
  }
  if (values.merge) await requireGreen(base, tasks, values)
  follow(main)
  say(`${hasGained(gained)}: rebased, and the gate runs again on what they can affect`)
  const args = [...tasks.flatMap((task) => ["--task", task]), ...(values.without ?? []).flatMap((id) => ["--without", id]), ...(values["whole-front"] ? ["--whole-front"] : [])]
  const child = spawn(process.execPath, [import.meta.filename, ...(values.merge ? ["--merge", "--round", String(round + 1), "--for", values.for ?? `${process.pid}:${processStart(process.pid)}`] : []), ...args], { cwd: root, stdio: ["ignore", "inherit", "inherit"], detached: true })
  second = child
  return new Promise((resolve, reject) => child.on("error", reject).on("exit", (code) => resolve(code ?? 1)))
}

function follow(main) {
  const { refused, left, trackers } = rebaseOnto(root, main)
  if (refused !== undefined) refuse(`${refused}. The branch is as it was: rebase by hand and look at each commit`)
  if (trackers) say("both sides changed the trackers: those of main stand, and they are made again of the task files after the merge")
  if (left.length > 0) say(`left out, main holds the same change already:\n${left.map((commit) => `  ${commit}`).join("\n")}`)
}

/** Refuses when an earlier landing of the task is no longer whole in what would land, and nobody has answered for it. */
function requireLandings(main, tasks, values) {
  const question = landingQuestion(root, { main, tasks, without: values.without })
  if (question !== null) refuse(question)
}

async function merge(values) {
  const unready = notReady(root)
  if (unready !== null) refuse(unready)
  const tasks = tasksOf(values)
  const task = tasks.join(", ")
  const primary = primaryCheckout(root)
  if (path.resolve(primary) === path.resolve(root)) refuse("this is the primary checkout: run it in the worktree of the branch")
  keepSuites(tasks, values)
  const first = Number(values.round ?? 1)
  if (first > 1 && !(await judge(values))) {
    say(`NOT MERGED: red on top of ${git(root, "merge-base", "main", "HEAD").slice(0, 9)}, the branch is rebased onto it`)
    process.exitCode = 1
    return
  }
  for (let round = first; ; round++) {
    requireCommitted(root)
    tasks.forEach(requireDone)
    const main = git(root, "rev-parse", "main")
    requireLandings(main, tasks, values)
    const gained = codeOnMain(root, main)
    if (gained.length > 0) {
      process.exitCode = await followMain(main, gained, tasks, values, round)
      return
    }
    if (git(root, "merge-base", main, "HEAD") !== main) {
      follow(main)
      tasks.forEach(requireDone)
    }
    await requireGreen(main, tasks, values)
    const head = git(root, "rev-parse", "HEAD")
    const merged = await withMainLock({ primary, who: "gate", what: `merge ${task}`, say }, () => {
      const [, pid, start] = /^(\d+):(.+)$/.exec(values.for ?? "") ?? []
      if (values.for !== undefined && (pid === undefined || processStart(Number(pid)) !== start)) refuse("the gate that started this one is gone: nothing is merged")
      if (git(root, "rev-parse", "main") !== main) return false
      if (git(primary, "branch", "--show-current") !== "main") refuse("the primary checkout is not on main")
      try {
        git(primary, "merge", "--ff-only", head)
      } catch (error) {
        if (git(root, "rev-parse", "main") !== head) throw error // else git was ended after it had moved main
      }
      // At once: whatever ends this gate or fails below, it is on main.
      say(`MERGED ${task} as ${head.slice(0, 9)}. What this merge added is taken back with: git revert --no-edit ${main.slice(0, 12)}..${head.slice(0, 12)}`)
      try {
        finish(primary, task, head)
      } catch (error) {
        throw error instanceof Refused ? new Unfinished(`${task} IS MERGED, but ${error.message}\nRepair the trackers and spec/CHANGES.md on main now`) : error
      }
      return true
    })
    if (merged) return
    if (round >= MAX_ROUNDS) refuse(`main moved ${MAX_ROUNDS} times in a row: try again`)
    say("main moved: once more")
  }
}

/** What is on main already, and what follows it there is not done. */
class Unfinished extends Error {}

/** Makes the trackers and spec/CHANGES.md of main again after a merge, and commits them. */
function finish(primary, task, head) {
  const made = (script, flag) => {
    const result = spawnSync("node", [`scripts/${script}`, flag], { cwd: primary, encoding: "utf8" })
    if (result.status !== 0) refuse(`${script} ${flag} failed: ${result.stderr}`)
  }
  made("check-plan.mjs", "--write")
  made("spec-changes.mjs", "--write")
  const authors = git(primary, "log", "-1", "--format=%(trailers:key=Co-Authored-By)", head) // those of the last commit of the task
  const trackers = [".plan/TRACKER.md", ".tasks/TRACKER.md", "spec/CHANGES.md"].filter((file) => existsSync(path.join(primary, file)))
  if (git(primary, "status", "--porcelain", "--", ...trackers) !== "") git(primary, "commit", "-q", "-m", `${task}: regenerate both trackers (done)${authors === "" ? "" : `\n\n${authors}`}`, "--", ...trackers)
  made("check-plan.mjs", "--check-trackers")
  made("spec-changes.mjs", "--check")
}

// --- the check no merge waits for --------------------------------------------

const STRESS = { name: "front-stress", check: CHECKS.find(({ name }) => name === "front-suite"), commands: FRONT_SUITE.stress, later: true }

/** The longest wait for its record, which it writes first of all. */
const STRESS_START_MS = Number(process.env.TSL_GATE_STRESS_START_MS ?? 120_000)

/** Starts the stress part, which outlives this gate, and waits until its record says so. */
async function startStress() {
  const part = spawn(process.execPath, [import.meta.filename, "--stress"], { cwd: root, detached: true, stdio: "ignore" })
  ownStress = part
  let ended = false
  for (const end of ["exit", "error"]) part.on(end, () => (ended = true))
  part.unref()
  const until = Date.now() + STRESS_START_MS
  const unknown = () => ["missing", "stale"].includes(known(STRESS, treeNow()).state)
  while (unknown()) {
    // It removes its record when it has no result. It can have written one between the two questions.
    if (ended && unknown()) refuse(`no result: the stress part of the front suite ended without one: ${noRoomHere() ?? fileOf(STRESS.name, "log")}`)
    if (Date.now() > until) {
      process.kill(-part.pid, "SIGTERM")
      refuse(`no result: the stress part of the front suite did not begin within ${seconds(STRESS_START_MS)}; it was stopped`)
    }
    await setTimeout(100)
  }
}

async function runStress() {
  await runCheck(STRESS)
}

async function waitForStress() {
  while (known(STRESS, treeNow()).state === "running") await setTimeout(2000)
  const { state, detail } = known(STRESS, treeNow())
  say(`${state === "red" ? "RED, and so is main if this is merged (PROTOCOL §9.2 rule 5): " : ""}${state} front-stress: ${detail}`)
  process.exitCode = state === "green" ? 0 : 1
}

const values = options()
try {
  if (values.help) console.log(readFileSync(import.meta.filename, "utf8").split("*/")[0].replace(/^\/\*\*\n|^ \* ?/gm, "").trimEnd())
  else if (withoutTools() !== null) refuse(withoutTools())
  else if (values.merge) await merge(values)
  else if (values.wait) await waitForStress()
  else if (values.stress) await runStress()
  else if (values.only !== undefined) await only(values)
  else if (values.prepare) await prepare()
  else await gate(values)
} catch (error) {
  if (!(error instanceof Refused || error instanceof LockRefused || error instanceof Unfinished)) throw error
  console.error(`gate: ${error instanceof Unfinished ? "" : "REFUSED: "}${error.message}`)
  process.exitCode = 3
}
