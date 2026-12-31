#!/usr/bin/env node
/**
 * Runs hand-made mutants (PROTOCOL §7, §9), each in a new test process (T-P6-392, D-33).
 *
 *   node scripts/hand-mutants.mjs <list.json>      ("-" reads the list from standard input)
 *
 * The list: { "tests": ["packages/x/test/a.test.ts"], "name": "<regex, optional>", "mutants": [
 *   { "id": "<optional>", "file": "packages/x/src/a.ts", "old": "a < b", "new": "a <= b" }, ...] }
 * A mutant may have `tests` and `name` of its own; `name` is the `-t` of vitest. `old` must be in the file exactly once.
 *
 * What it does: runs the tests without a mutant first, and stops when one is red. Then, for each mutant, it changes the file in
 * this worktree, runs the tests up to the first failure and puts the file back. At the end the tests of every kill must be green
 * again without a mutant: a mutant may leave something that fails the tests of the next ones. When they are red, every kill since
 * they were last green is named as one that does not count. A run that changed a file git ignores is followed by such a check at once.
 *
 * - KILLED: a test ran, and an assertion or an error of the code failed it or a hook, or an error escaped it; or the tests used
 *   more processor time than an endless loop would leave room for (ten times that of the run without a mutant, at least 30 s; child
 *   processes count in both).
 * - SURVIVED: tests ran and none failed.
 * - ERROR, never a kill: everything else, with its reason.
 *   - The mutant does not apply, does not change the file or does not parse (TypeScript, JavaScript and JSON; a kill in a file of
 *     another language, Lean for one, says that it was not parsed).
 *   - No test ran, a test file does not load, or a worker or the whole test process died.
 *   - A module is not found or cannot be compiled, also by an `import()` inside a test: nothing of the mutant ran. A module
 *     that is found and throws while a test imports it is a kill; when a test file itself imports it, no test ran.
 *   - Not answered: the tests timed out twice without that much processor time. A busy machine does that too, and so does a promise
 *     that never settles: decide by hand.
 *   - The machine refused: no space, no memory, too many open files.
 *
 * Two limits: a KILLED may be wrong, and its message is the only sign, when
 * - a time limit the test makes itself ran out on a busy machine (`expect.poll`, `vi.waitFor`, a timeout of a child process), or
 *   a child process of the test failed for a reason of the machine;
 * - an earlier mutant left something outside the worktree or in node_modules, and a later one took it away before the last green run.
 * Run such a mutant alone, on a quieter machine, before you cite it.
 *
 * Processor time: for the length of one call vitest keeps the transformed text of the files on disk, by their content, which saves
 * a third of a run. A mutant in a package.json or tsconfig does without: they decide how other files are transformed. A living
 * vitest instead of new processes was built and measured, and taken out: the task file of T-P6-392 has the figures.
 *
 * The file comes back on every end. The start version stays in the git directory of the worktree while a mutant is in place;
 * when this process is killed outright, a second one, in its own session, stops the tests and puts the file back, and
 * should both be killed, the next run does it. A file that somebody else changed meanwhile is not overwritten. At the end every
 * file of the worktree git does not ignore is compared with the start by hash. Do not edit or commit in the worktree during a run.
 *
 * It gives way to a landing (T-P6-447): after each run without a mutant and after each mutant it asks whether a run of a landing has waited
 * longer than 60 s in the queue of scripts/heavy.mjs. Then it compares the worktree as at the end, writes the list with the answers so far into the git directory, and ends
 * with 3. The same command with that file goes on from there and names all answers again at the end. The answers and the green runs count only while
 * every file of the worktree is the same; else all of it runs again. A kill whose tests were not green since gets that run at the end of the last part.
 *
 * Exit 0: every mutant was killed. 1: some survived, and no error. 2: a mutant is an error, or the run cannot be trusted; then the
 * last line says why, and which kills do not count. 3: a landing waits, and there is no result yet: the last line has the command for the rest.
 */
import "./lib/handed-over.mjs"
import { spawn, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import os from "node:os"
import path from "node:path"
import { landingWaits, processStart } from "./lib/check-slots.mjs"
import { whenRead } from "./lib/last-words.mjs"

/** Seconds of processor time after which a run counts as one that does not end: this, or ten times the run without a mutant. */
const MIN_LIMIT = Number(process.env.HAND_MUTANTS_LIMIT ?? 30)
/** Milliseconds after which a run hangs that has not used that time. Vitest bounds each test itself; this is for a worker it cannot stop. */
const HANGS_AFTER = 30 * 60_000

/** The exit code when a landing waits and something is left to run. */
const GAVE_WAY = 3

/** The run cannot be made, or cannot be trusted. */
class CannotRun extends Error {}

// ---------------------------------------------------------------------------
// The file: changed and put back.

/**
 * Puts the changed file back; `dir` is the record of the run that changed it. Gives null, or why it did not. May be called
 * by several processes at once, and again after any of its steps.
 */
function restore(dir) {
  const [original, mutant, target] = ["original", "mutant", "target"].map((name) => path.join(dir, name))
  try {
    clearBeside(dir)
    if (!existsSync(original)) return null
    const file = readFileSync(target, "utf8")
    const start = readFileSync(original)
    const now = existsSync(file) ? readFileSync(file) : null
    if (now === null || !(now.equals(start) || now.equals(readFileSync(mutant)))) {
      if (!existsSync(original)) return null // another process has just put it back
      return `${file} was changed by somebody else during the run and is left as it is; its start version is ${original}: put that back or delete it`
    }
    replace(dir, file, start, statSync(file).mode) // with a new time: a tool that compares times must see that the file changed again
    rmSync(original, { force: true })
  } catch (error) {
    if (error.code !== "ENOENT") throw error // another process has just put it back
  }
  return null
}

/**
 * Puts `content` in the place of `file` in one step. The record `dir` is in `.git`, and a worktree can be a file system of its own (T-P6-797): no rename and no
 * hard link goes from one to the other. So the new file is made beside its target. The record names it first: a run that is killed before the rename leaves it.
 */
function replace(dir, file, content, mode) {
  const next = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.hand-mutant`)
  const note = path.join(dir, `beside-${process.pid}`)
  writeFileSync(note, next)
  writeFileSync(next, content)
  chmodSync(next, mode)
  renameSync(next, file)
  rmSync(note, { force: true })
}

/** Removes what killed processes left beside a file. */
function clearBeside(dir) {
  for (const name of readdirSync(dir).filter((each) => each.startsWith("beside-"))) {
    if (!alive(Number(name.slice("beside-".length)))) rmSync(readFileSync(path.join(dir, name), "utf8"), { force: true })
  }
}

function apply(dir, { place, original, text }) {
  if (!existsSync(place) || readFileSync(place, "utf8") !== original) throw new CannotRun(`${place} was changed by somebody else during the run`)
  writeFileSync(path.join(dir, "target"), place)
  writeFileSync(path.join(dir, "mutant"), text)
  copyFileSync(place, path.join(dir, "next"))
  renameSync(path.join(dir, "next"), path.join(dir, "original")) // whole or not there
  replace(dir, place, text, statSync(place).mode)
}

const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === "EPERM"
  }
}

/** The record of this run. The records of runs that were killed are cleared first, and a second run beside a living one is refused. */
function openRecord(all) {
  const nameOf = (pid) => `${pid} ${processStart(pid)}`
  const own = path.join(all, nameOf(process.pid))
  mkdirSync(own, { recursive: true })
  for (const name of readdirSync(all)) {
    const other = path.join(all, name)
    if (other === own) continue
    const pid = Number(name.split(" ")[0])
    const problem = alive(pid) && nameOf(pid) === name ? `another run (pid ${pid}) is changing files in this worktree` : restore(other)
    if (problem !== null) {
      rmSync(own, { recursive: true, force: true })
      throw new CannotRun(problem)
    }
    rmSync(other, { recursive: true, force: true })
  }
  return own
}

/** `--guard <record>`: waits for the end of its standard input, which closes only when the run is gone. The last line it got is the process group of the tests, 0 for none. */
function guard(dir) {
  let heard = ""
  process.stdin.setEncoding("utf8")
  process.stdin.on("data", (text) => (heard = (heard + text).slice(-100)))
  process.stdin.on("end", () => {
    stopGroup(Number(heard.trimEnd().split("\n").at(-1)))
    if (restore(dir) === null) rmSync(dir, { recursive: true, force: true })
  })
}

function stopGroup(pid) {
  if (!Number.isInteger(pid) || pid < 2) return
  try {
    process.kill(-pid, "SIGKILL")
  } catch {
    // it is gone
  }
}

// ---------------------------------------------------------------------------
// The tree.

const git = (root, ...args) => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")))
  const result = spawnSync("git", args, { cwd: root, env, encoding: "utf8", maxBuffer: 1 << 28 })
  if (result.status !== 0) throw new CannotRun(`git ${args[0]}: ${String(result.stderr ?? result.error).trim()}`)
  return result.stdout
}

/** Every file git does not ignore → the hash of its content. */
function treeOf(root) {
  const tree = new Map()
  for (const file of git(root, "ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0")) {
    const place = path.join(root, file)
    const stat = file === "" ? undefined : lstatSync(place, { throwIfNoEntry: false })
    if (stat === undefined || stat.isDirectory()) continue
    tree.set(file, createHash("sha256").update(`${stat.mode} `).update(stat.isSymbolicLink() ? readlinkSync(place) : readFileSync(place)).digest("hex"))
  }
  return tree
}

/** Every file git ignores, but for installed packages → its time and size. */
function ignoredOf(root) {
  const ignored = new Map()
  const visit = (file) => {
    if (path.basename(file) === "node_modules") return
    const place = path.join(root, file)
    const stat = lstatSync(place, { throwIfNoEntry: false })
    if (stat === undefined) return
    if (!stat.isDirectory()) return ignored.set(file, `${stat.mtimeMs} ${stat.size} ${stat.ino}`)
    try {
      for (const name of readdirSync(place)) visit(path.join(file, name))
    } catch (error) {
      if (error.code !== "ENOENT") throw error // it went away meanwhile
    }
  }
  for (const file of git(root, "ls-files", "-z", "--others", "--ignored", "--exclude-standard", "--directory").split("\0")) if (file !== "") visit(path.normalize(file).replace(/\/$/, ""))
  return ignored
}

const changedBetween = (from, to) => [...new Set([...from.keys(), ...to.keys()])].filter((file) => from.get(file) !== to.get(file)).sort()

// ---------------------------------------------------------------------------
// What a run says.

const PARSED = { ".ts": "ts", ".mts": "ts", ".cts": "ts", ".tsx": "tsx", ".js": "js", ".mjs": "js", ".cjs": "js", ".jsx": "jsx" }

const isParsed = (file) => path.extname(file) === ".json" || path.extname(file) in PARSED

/** Why `mutant` does not parse; null when it does, or when that cannot be told: another language, or the file did not parse before. */
function syntaxError(parseAst, { place, original, text: mutant }) {
  const extension = path.extname(place)
  const parse = extension === ".json" ? JSON.parse : extension in PARSED ? (text) => parseAst(text, { lang: PARSED[extension] }) : null
  const problem = (text) => {
    try {
      return parse(text), null
    } catch (error) {
      return error.message.replace(/\s+/g, " ")
    }
  }
  return parse === null || problem(original) !== null ? null : problem(mutant)
}

const firstLine = (error) => String(error?.message ?? error).split("\n")[0].slice(0, 200)

/** Why an error is no answer of the code under test; null when it is one. */
function noAnswer({ code, message } = {}) {
  if (/^(?:Test|Hook) timed out in \d+ms/.test(message)) return "timeout"
  if (/^\[vitest-(?:pool|worker)/.test(message)) return "a worker of the tests died"
  if (/^(?:ENOSPC|EDQUOT|ENOMEM|EMFILE|ENFILE|EAGAIN|ERR_WORKER_OUT_OF_MEMORY)$/.test(code)) return "the machine refused"
  if (/^(?:ERR_)?MODULE_NOT_FOUND$|^ERR_PACKAGE_PATH_NOT_EXPORTED$/.test(code)) return "a module does not load"
  if (/^(?:Transform failed with |Unknown variable dynamic import: |Failed to (?:resolve import|load url) )|does not provide an export named/.test(message)) return "a module does not load"
  return null
}

/** What one run of vitest says, as data. */
function verdictOf(testModules, unhandledErrors, root) {
  const failures = []
  const broken = []
  let passed = 0
  const fail = (test, errors) => {
    const none = errors.find((error) => noAnswer(error) !== null)
    failures.push({ why: `${test}: ${firstLine(none ?? errors[0])}`, none: noAnswer(none) })
  }
  for (const module of testModules) {
    const file = path.relative(root, module.moduleId)
    const tests = [...module.children.allTests()]
    for (const test of tests) {
      const { state, errors } = test.result()
      if (state === "passed") passed += 1
      if (state === "failed") fail(`${file} > ${test.fullName}`, errors)
    }
    for (const suite of module.children.allSuites()) if (suite.errors().length > 0) fail(`${file} > a hook of ${suite.fullName}`, suite.errors())
    if (module.errors().length > 0) {
      if (tests.length > 0) fail(`${file} > a hook of the file`, module.errors())
      else broken.push(`${file}: ${firstLine(module.errors()[0])}`)
    }
  }
  for (const error of unhandledErrors) fail("an error outside the tests", [error])
  return { files: testModules.map(({ moduleId }) => path.relative(root, moduleId)), failures, broken, passed }
}

/** This file is also the reporter of the vitest it starts: it writes the verdict where the run waits for it. */
export default class {
  onInit(vitest) {
    this.root = vitest.config.root
  }
  onTestRunEnd(testModules, unhandledErrors) {
    writeFileSync(process.env.HAND_MUTANTS_ANSWER, JSON.stringify({ ...verdictOf(testModules, unhandledErrors, this.root), used: usedBy(process.pid) }))
  }
}

// ---------------------------------------------------------------------------
// The run.

const isTexts = (value) => Array.isArray(value) && value.length > 0 && value.every((text) => typeof text === "string")

/** The `mutants` of a list, each with its own tests, and what an earlier part of the run left (`giveWay`), or null. Throws when the list has another form than the one described above. */
function mutantsOf(text) {
  let list
  try {
    list = JSON.parse(text)
  } catch (error) {
    throw new CannotRun(`the list is not JSON: ${error.message}`)
  }
  const onlyKeys = (value, keys, what) => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) throw new CannotRun(`${what} is not an object`)
    const other = Object.keys(value).find((key) => !keys.includes(key))
    if (other !== undefined) throw new CannotRun(`${what} has an unknown field "${other}" (known: ${keys.join(", ")})`)
  }
  onlyKeys(list, ["tests", "name", "mutants", "earlier"], "the list")
  if (!Array.isArray(list.mutants) || list.mutants.length === 0) throw new CannotRun("the list has no mutants")
  const mutants = list.mutants.map((entry, index) => {
    const what = `mutant ${entry?.id ?? index + 1}`
    onlyKeys(entry, ["id", "file", "old", "new", "tests", "name"], what)
    const { tests = list.tests, name = list.name } = entry
    for (const key of ["file", "old", "new"]) if (typeof entry[key] !== "string") throw new CannotRun(`${what} needs "${key}", a text`)
    if (entry.old === "") throw new CannotRun(`${what}: "old" is empty`)
    if (!isTexts(tests)) throw new CannotRun(`${what} needs "tests", a list of test files`)
    if (name !== undefined) {
      try {
        if (typeof name !== "string" || name === "") throw new Error("it is not a text")
        new RegExp(name)
      } catch (error) {
        throw new CannotRun(`${what}: "name" is no regular expression: ${error.message}`)
      }
    }
    return { id: String(entry.id ?? index + 1), file: entry.file, old: entry.old, new: entry.new, tests: [...new Set(tests.map((test) => path.normalize(test)))].sort(), name }
  })
  return { mutants, earlier: list.earlier ?? null }
}

/** The file and the two texts of a mutant, or why it does not apply. */
function planned(root, mutant) {
  const asked = path.resolve(root, mutant.file)
  if (!existsSync(asked)) return { error: `there is no file ${mutant.file}` }
  const place = realpathSync(asked)
  const inside = path.relative(root, place)
  if (inside.startsWith("..") || path.isAbsolute(inside) || inside.split(path.sep).some((part) => part === "node_modules" || part === ".git")) return { error: `${mutant.file} is no file of this worktree` }
  if (!statSync(place).isFile()) return { error: `${mutant.file} is no file` }
  const bytes = readFileSync(place)
  const original = bytes.toString("utf8")
  if (!Buffer.from(original).equals(bytes)) return { error: `${mutant.file} is not a text in UTF-8` }
  let times = 0
  for (let at = original.indexOf(mutant.old); at !== -1; at = original.indexOf(mutant.old, at + 1)) times += 1
  if (times !== 1) return { error: times === 0 ? "does not apply: the old text is not in the file" : `does not apply: the old text is ${times} times in the file; give more of the text around it` }
  const at = original.indexOf(mutant.old)
  const text = original.slice(0, at) + mutant.new + original.slice(at + mutant.old.length)
  return text === original ? { error: "does not change the file" } : { place, original, text }
}

/** Seconds of processor time the processes of a group have used, with that of the children they have waited for. */
function usedBy(group) {
  let used = 0
  if (process.platform === "linux") {
    // `ps S` of procps 4 leaves the children out.
    for (const pid of readdirSync("/proc")) {
      if (!/^\d+$/.test(pid)) continue
      try {
        const stat = readFileSync(`/proc/${pid}/stat`, "utf8")
        const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ").map(Number) // from the third field on
        if (fields[2] === group) used += (fields[11] + fields[12] + fields[13] + fields[14]) / 100
      } catch {
        // it is gone
      }
    }
    return used
  }
  const { stdout } = spawnSync("ps", ["-S", "-A", "-o", "pgid=,time="], { encoding: "utf8", env: { ...process.env, LC_ALL: "C" } })
  for (const line of (stdout ?? "").split("\n")) {
    const [pgid, time] = line.trim().split(/\s+/)
    if (Number(pgid) !== group) continue
    const [seconds, minutes, hours = 0, days = 0] = time.split(/[-:]/).reverse().map(Number)
    used += seconds + 60 * (minutes + 60 * (hours + 24 * days))
  }
  return used
}

/** One run of vitest. `started` gets its process group, and 0 when it has ended. */
async function runTests({ root, dir, cached = true, tests, name, limit, started }) {
  // The vitest of the worktree, also when this script is called from another checkout.
  const vitest = path.join(path.dirname(createRequire(path.join(root, "package.json")).resolve("vitest/package.json")), "vitest.mjs")
  const answer = path.join(dir, "answer.json")
  rmSync(answer, { force: true })
  // No new snapshot is written: a mutant would leave its own.
  const args = [vitest, "run", "--bail=1", "--update=none", `--reporter=${import.meta.filename}`, ...(cached ? ["--experimental.fsModuleCache", `--experimental.fsModuleCachePath=${path.join(dir, "transformed")}`] : []), ...(name === undefined ? [] : [`--testNamePattern=${name}`]), ...tests]
  const child = spawn(process.execPath, args, { cwd: root, detached: true, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, HAND_MUTANTS_ANSWER: answer } })
  started(child.pid)
  let said = ""
  child.stderr.on("data", (text) => (said = (said + text).slice(-4000)))
  let stopped = null
  const from = Date.now()
  const timer = setInterval(() => {
    const used = limit === undefined ? 0 : usedBy(child.pid)
    if (used > limit) stopped = { endless: used }
    else if (Date.now() - from > HANGS_AFTER) stopped = { died: `it hung for ${HANGS_AFTER / 60_000} min` }
    if (stopped !== null) stopGroup(child.pid)
  }, 2000)
  const end = await new Promise((resolve) => {
    child.on("error", (error) => resolve(error.message))
    child.on("exit", () => stopGroup(child.pid)) // what the tests left running, which has the pipe too
    whenRead(child, (code, signal) => resolve(signal ?? `exit ${code}`))
  })
  clearInterval(timer)
  started(0)
  if (stopped !== null) return stopped
  const last = said.trim().split("\n").slice(-3).join(" ")
  if (!existsSync(answer)) return { died: last === "" ? end : `${end}, ${last}` }
  const verdict = JSON.parse(readFileSync(answer, "utf8"))
  return end !== "exit 0" && judge(verdict).state === "SURVIVED" ? { died: `${end} after green tests, ${last}` } : verdict
}

/** The answer of a run with a mutant in place: a kill needs a test that ran, and an answer of the code. */
function judge({ failures = [], broken = [], passed = 0, endless, died }) {
  if (endless !== undefined) return { state: "KILLED", why: `the tests do not end: stopped after ${Math.round(endless)} s of processor time` }
  if (died !== undefined) return { state: "ERROR", why: `the test process died: ${died}` }
  const outside = (failure) => failure.why.startsWith("an error outside the tests")
  const kill = failures.find((failure) => failure.none === null && (!outside(failure) || passed > 0))
  if (kill !== undefined) return { state: "KILLED", why: kill.why }
  const [none] = failures.filter((failure) => failure.none !== null)
  if (none !== undefined) return { state: "ERROR", why: none.none === "timeout" ? `not answered, the tests timed out: ${none.why}` : `${none.none}: ${none.why}` }
  if (broken.length > 0) return { state: "ERROR", why: `a test file does not load, so no test of it ran: ${broken[0]}` }
  if (passed === 0) return { state: "ERROR", why: `no test ran${failures.length > 0 ? `: ${failures[0].why}` : ""}` }
  return { state: "SURVIVED", why: `${passed} test${passed === 1 ? "" : "s"} passed` }
}

const timedOut = (answer) => judge(answer).why.startsWith("not answered")

/** One hash for all that decides the answers. */
const hashOf = (tree) => createHash("sha256").update(JSON.stringify([process.version, MIN_LIMIT, [...tree].sort(([a], [b]) => (a < b ? -1 : 1))])).digest("hex")

/** Writes the list `text` with what this part of the run knows, for the next one, and gives the place. One file for each list. */
function giveWay(root, text, earlier) {
  const { earlier: _, ...list } = JSON.parse(text)
  const dir = path.join(git(root, "rev-parse", "--absolute-git-dir").trimEnd(), "hand-mutants-rest")
  const place = path.join(dir, `${createHash("sha256").update(JSON.stringify(list)).digest("hex").slice(0, 12)}.json`)
  mkdirSync(dir, { recursive: true })
  writeFileSync(`${place}.new`, JSON.stringify({ ...list, earlier }))
  renameSync(`${place}.new`, place)
  return place
}

/** Runs the mutants of `text` in the worktree `root` and gives their `states`, and `rest`, the file to go on from when it gave way, else null. `say` gets every answer at once. */
async function runMutants(root, text, say) {
  const { mutants, earlier } = mutantsOf(text)
  const dir = openRecord(path.join(git(root, "rev-parse", "--absolute-git-dir").trimEnd(), "hand-mutants"))
  const watch = spawn(process.execPath, [import.meta.filename, "--guard", dir], { detached: true, stdio: ["pipe", "ignore", "ignore"] })
  watch.stdin.on("error", () => {})
  let group = 0
  const started = (pid) => {
    group = pid
    watch.stdin.write(`${pid}\n`)
  }
  const run = ({ tests, name }, more) => runTests({ root, dir, tests, name, started, ...more })
  // The one end of the run, whatever ends it.
  process.on("exit", () => {
    stopGroup(group)
    const problem = restore(dir)
    if (problem === null) rmSync(dir, { recursive: true, force: true })
    else console.error(`hand-mutants: ${problem}`)
  })
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => process.exit(128 + os.constants.signals[signal]))

  const before = treeOf(root)
  const tree = hashOf(before)
  const known = earlier?.tree === tree ? earlier : null
  if (earlier !== null && known === null) say("hand-mutants: the worktree is not that of the earlier part, so its answers do not count: every mutant runs")
  const requireSame = () => {
    const others = changedBetween(before, treeOf(root))
    if (others.length > 0) throw new CannotRun(`the worktree is not what it was at the start, by a test or by somebody else: ${others.join(", ")}`)
  }
  const { parseAst } = await import("vitest/node")
  const plans = mutants.map((mutant) => {
    const plan = planned(root, mutant)
    const error = plan.error === undefined ? syntaxError(parseAst, plan) : null
    return error === null ? plan : { error: `does not parse: ${error}` }
  })
  const keyOf = ({ tests, name }) => JSON.stringify([tests, name])
  const limits = new Map(known?.limits)
  const results = known?.results ?? []
  const done = results.length
  /** The kills whose tests were not green since: key of the tests → ids. */
  const open = new Map(known?.open)
  /** What `runMutants` gives when a landing waits, else null. Each part does something, however often a landing waits. */
  let moved = false
  const pause = () => {
    if (!moved || !landingWaits()) return null
    requireSame()
    return { states: results.map(({ state }) => state), rest: giveWay(root, text, { tree, results, limits: [...limits], open: [...open] }) }
  }
  for (const [index, mutant] of mutants.entries()) {
    if (plans[index].error !== undefined || limits.has(keyOf(mutant))) continue
    const paused = pause()
    if (paused !== null) return paused
    const answer = await run(mutant)
    const { state, why } = judge(answer)
    if (state !== "SURVIVED") throw new CannotRun(`the tests are not green without a mutant: ${why}`)
    const missing = mutant.tests.filter((test) => !answer.files.includes(test))
    if (missing.length > 0) throw new CannotRun(`not a test file of vitest: ${missing.join(", ")}`)
    limits.set(keyOf(mutant), Math.max(MIN_LIMIT, 10 * answer.used))
    say(`GREEN  without a mutant  ${why}, ${Math.round(answer.used)} s of processor time; a mutant gets ${Math.round(limits.get(keyOf(mutant)))} s  ${mutant.tests.join(" ")}`)
    moved = true
  }

  for (const { line } of results) say(line)
  const stop = (why) => {
    const ids = [...open.values()].flat()
    return new CannotRun(`${why}${ids.length === 0 ? "" : `. These kills do not count, their tests were not green again after them: ${ids.join(", ")}`}`)
  }
  /** Runs the tests of `mutant` without a mutant. Null when they are green, or why they are not. */
  const greenAgain = async (mutant) => {
    const more = { limit: limits.get(keyOf(mutant)) }
    let answer = await run(mutant, more)
    if (timedOut(answer)) answer = await run(mutant, more)
    const { state, why } = judge(answer)
    if (state !== "SURVIVED") return `the tests are not green any more without a mutant: ${why}`
    open.delete(keyOf(mutant))
    return null
  }
  const ignoredAtStart = ignoredOf(root)
  let ignored = ignoredAtStart
  for (const [index, mutant] of mutants.entries()) {
    if (index < done) continue
    const paused = pause()
    if (paused !== null) return paused
    moved = true
    const plan = plans[index]
    let verdict = { state: "ERROR", why: plan.error }
    if (plan.error === undefined) {
      const key = keyOf(mutant)
      try {
        apply(dir, plan)
      } catch (error) {
        throw stop(error instanceof CannotRun ? error.message : `${mutant.id} was not put in place, ${mutant.file} is as it was: ${error.message}`)
      }
      const more = { limit: limits.get(key), cached: !/^(?:package|tsconfig.*)\.json$/.test(path.basename(plan.place)) }
      let answer = await run(mutant, more)
      if (timedOut(answer)) answer = await run(mutant, more)
      if (restore(dir) !== null) throw stop(`${mutant.id} has no answer, and the mutants after it did not run`) // the end of the process says why
      verdict = judge(answer)
      if (verdict.state === "KILLED" && !isParsed(plan.place)) verdict.why += ` (${path.extname(plan.place) || "this file"} is not parsed here: check that the mutant compiles, or this is no kill)`
      if (verdict.state === "KILLED") open.set(key, [...(open.get(key) ?? []), mutant.id])
    }
    const line = [verdict.state, mutant.id, mutant.file, verdict.why].join("  ")
    results.push({ state: verdict.state, line })
    say(line)
    if (plan.error !== undefined) continue
    const now = ignoredOf(root)
    if (changedBetween(ignored, now).length > 0) {
      const red = await greenAgain(mutant)
      if (red !== null) throw stop(`${red}. The run of ${mutant.id} changed files git ignores: ${some(changedBetween(ignored, now))}`)
      ignored = ignoredOf(root)
    }
  }
  const red = []
  for (const mutant of mutants) {
    const why = open.has(keyOf(mutant)) && !red.some(({ key }) => key === keyOf(mutant)) ? await greenAgain(mutant) : null
    if (why !== null) red.push({ key: keyOf(mutant), why })
  }
  if (red.length > 0) throw stop(red[0].why)
  requireSame()
  const left = changedBetween(ignoredAtStart, ignoredOf(root))
  if (left.length > 0) say(`hand-mutants: the tests created or changed files git ignores: ${some(left)}`)
  return { states: results.map(({ state }) => state), rest: null }
}

const some = (files) => `${files.slice(0, 5).join(", ")}${files.length > 5 ? ` and ${files.length - 5} more` : ""}`

async function main([source, ...rest]) {
  if (source === "--help" || source === "-h") {
    const text = readFileSync(import.meta.filename, "utf8")
    console.log(text.slice(text.indexOf("/**") + 4, text.indexOf("\n */")).replace(/^ \* ?/gm, ""))
    return 0
  }
  if (source === undefined || rest.length > 0 || (source !== "-" && source.startsWith("-"))) {
    console.error("usage: node scripts/hand-mutants.mjs <list.json>   (- for standard input; --help says what the list holds)")
    return 2
  }
  try {
    const text = readFileSync(source === "-" ? 0 : source, "utf8")
    const { states, rest } = await runMutants(realpathSync(git(process.cwd(), "rev-parse", "--show-toplevel").trimEnd()), text, (line) => console.log(line))
    if (rest !== null) {
      console.log(`hand-mutants: GIVES WAY to a landing after ${states.length} mutants, no result yet; the worktree is unchanged. When it has merged: node scripts/hand-mutants.mjs ${rest}`)
      return GAVE_WAY
    }
    const count = (state) => states.filter((other) => other === state).length
    if (count("KILLED") > 0) console.log("hand-mutants: read the message of each kill; one from a time limit inside the test, from a child process, or from a state outside the worktree may be no kill: run that mutant alone (--help, two limits)")
    console.log(`hand-mutants: ${states.length} mutants, ${count("KILLED")} killed, ${count("SURVIVED")} survived, ${count("ERROR")} errors; green before and after, the worktree is unchanged`)
    return count("ERROR") > 0 ? 2 : count("SURVIVED") > 0 ? 1 : 0
  } catch (error) {
    console.error(`hand-mutants: ${error instanceof CannotRun ? error.message : error.stack}`)
    return 2
  }
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === import.meta.filename) {
  const [mode, dir] = process.argv.slice(2)
  if (mode === "--guard") guard(dir)
  else process.exit(await main(process.argv.slice(2)))
}
