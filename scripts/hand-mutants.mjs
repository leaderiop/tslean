#!/usr/bin/env node
/**
 * Runs hand-made mutants (PROTOCOL §7, §9) one after the other in one living test process (T-P6-392, D-33).
 *
 *   node scripts/hand-mutants.mjs <list.json>      ("-" reads the list from standard input)
 *
 * The list: { "tests": ["packages/x/test/a.test.ts"], "name": "<regex, optional>", "mutants": [
 *   { "id": "<optional>", "file": "packages/x/src/a.ts", "old": "a < b", "new": "a <= b" }, ...] }
 * A mutant may have `tests` and `name` of its own; `name` is the `-t` of vitest. `old` must be in the file exactly once.
 *
 * What it does: runs the tests without a mutant first, and stops when one is red. Then, for each mutant, it changes the file in
 * this worktree, runs the tests up to the first failure and puts the file back.
 *
 * - KILLED: a test or a hook failed, an error escaped the tests, or the tests did not end (a bound of processor time, so
 *   that a full machine changes no answer).
 * - SURVIVED: tests ran and none failed. Asked again in a new process before it is said.
 * - ERROR, never a kill: the mutant does not apply, does not change the file or does not parse, no test ran, a test file no
 *   longer loads, or the test process died.
 *
 * Why the answers are those of a new process per mutant: every run gets new worker threads, so no module state is left from the
 * mutant before; what stays open is vitest with the transformed text of the files that did not change. A mutant in
 * a file that this process itself has read (the vitest configuration, a package.json, a tsconfig) runs in a new process only. A
 * run whose only failures are timeouts is repeated in a new process. At the end the tests must be green again.
 *
 * The file comes back on every end. The start version stays in the git directory of the worktree while a mutant is in place;
 * when this process is killed outright, a second one, in its own session, stops the tests and puts the file back, and
 * should both be killed, the next run does it. A file that somebody else changed meanwhile is not overwritten. At the end every
 * file of the worktree git does not ignore is compared with the start by hash. Do not edit or commit in the worktree during a run.
 *
 * Exit 0: every mutant was killed. 1: some survived, and no error. 2: a mutant is an error, or the run cannot be trusted.
 */
import { fork, spawn, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { chmodSync, existsSync, linkSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { processStart } from "./lib/check-slots.mjs"

/** Seconds of processor time after which a run counts as one that does not end: this, or ten times the run without a mutant. */
const MIN_LIMIT = 30
/** Milliseconds after which a run hangs that has not used that time. Vitest bounds each test itself; this is for a worker it cannot stop. */
const HANGS_AFTER = 30 * 60_000

/** The run cannot be made, or cannot be trusted. */
export class CannotRun extends Error {}

// ---------------------------------------------------------------------------
// The file: changed and put back.

const read = (file) => (existsSync(file) ? readFileSync(file) : null)

/**
 * Puts the changed file back; `dir` is the record of the run that changed it. Gives null, or why it did not. May be called
 * by several processes at once, and again after any of its steps.
 */
export function restore(dir) {
  const [original, mutant, target] = ["original", "mutant", "target"].map((name) => path.join(dir, name))
  try {
    if (existsSync(original)) {
      const file = readFileSync(target, "utf8")
      const now = read(file)
      if (now !== null && !now.equals(readFileSync(original)) && !now.equals(readFileSync(mutant))) return `${file} was changed by somebody else during the run and is left as it is; its start version is ${original}: put that back or delete it`
      utimesSync(original, new Date(), new Date()) // a tool that compares times must see that the file changed again
      renameSync(original, file)
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error // another process has just done it
  }
  return null
}

function apply(dir, file, text) {
  const next = path.join(dir, "next")
  writeFileSync(path.join(dir, "target"), file)
  writeFileSync(path.join(dir, "mutant"), text)
  writeFileSync(next, text)
  chmodSync(next, statSync(file).mode)
  linkSync(file, path.join(dir, "original"))
  renameSync(next, file)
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
function openRecord(gitDir) {
  const all = path.join(gitDir, "hand-mutants")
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

/** `--guard <record>`: waits for the end of its standard input, which closes only when the run is gone. The last line it got names the process groups of the tests. */
function guard(dir) {
  let heard = ""
  process.stdin.setEncoding("utf8")
  process.stdin.on("data", (text) => (heard += text))
  process.stdin.on("end", () => {
    for (const pid of heard.trimEnd().split("\n").at(-1).split(" ")) stopGroup(Number(pid))
    if (existsSync(dir) && restore(dir) === null) rmSync(dir, { recursive: true, force: true })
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

const changedBetween = (from, to) => [...new Set([...from.keys(), ...to.keys()])].filter((file) => from.get(file) !== to.get(file)).sort()

// ---------------------------------------------------------------------------
// `--host`: the process that holds vitest open.

const PARSED = { ".ts": "ts", ".mts": "ts", ".cts": "ts", ".tsx": "tsx", ".js": "js", ".mjs": "js", ".cjs": "js", ".jsx": "jsx" }

/** Why `mutant` does not parse; null when it does, or when that cannot be told: another language, or the file did not parse before. */
function syntaxError(parseAst, { file, original, mutant }) {
  const extension = path.extname(file)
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

const TIMED_OUT = /^(?:Test|Hook) timed out in \d+ms/
const firstLine = (error) => String(error?.message ?? error).split("\n")[0].slice(0, 200)

/** What one run of vitest says, as data. */
function verdictOf({ testModules, unhandledErrors }, root) {
  const failures = []
  const broken = []
  let passed = 0
  for (const module of testModules) {
    const file = path.relative(root, module.moduleId)
    const tests = [...module.children.allTests()]
    const fail = (name, errors) => failures.push({ test: `${file} > ${name}`, message: firstLine(errors[0]), timeout: errors.length > 0 && errors.every((error) => TIMED_OUT.test(error?.message)) })
    for (const test of tests) {
      const { state, errors } = test.result()
      if (state === "passed") passed += 1
      if (state === "failed") fail(test.fullName, errors ?? [])
    }
    for (const suite of module.children.allSuites()) if (suite.errors().length > 0) fail(`a hook of ${suite.fullName}`, suite.errors())
    if (module.errors().length > 0) {
      if (tests.length > 0) fail("a hook of the file", module.errors())
      else broken.push(`${file}: ${firstLine(module.errors()[0])}`)
    }
  }
  return { failures, broken, passed, unhandled: unhandledErrors.map(firstLine) }
}

async function host(root) {
  process.on("disconnect", () => process.exit(1))
  const { createVitest, parseAst } = await import(import.meta.resolve("vitest/node", pathToFileURL(path.join(root, "package.json"))))
  for (const name of ["TEST", "VITEST"]) process.env[name] = "true" // as the command line of vitest does
  process.env.NODE_ENV ??= "test"
  // No new snapshot is written: a mutant would leave its own.
  const vitest = await createVitest({ root, watch: false, run: true, bail: 1, update: "none", reporters: [{}] })
  await vitest.standalone()

  async function run({ changed, tests, name, limit }) {
    for (const file of changed) {
      for (const { vite } of vitest.projects) {
        for (const { moduleGraph } of Object.values(vite.environments)) {
          // What a plugin made of the file goes into the module that asked for it.
          for (const module of moduleGraph.getModulesByFile(file) ?? []) for (const { file: importer } of module.importers) if (importer) vitest.invalidateFile(importer)
        }
      }
      vitest.invalidateFile(file)
    }
    // `bail` counts the failures of every run this process has made.
    for (const kept of [vitest.state.filesMap, vitest.state.idMap, vitest.state.pathsSet]) kept.clear()
    vitest.setGlobalTestNamePattern(name ?? "")
    const wanted = tests.map((test) => path.resolve(root, test))
    const found = (await vitest.getRelevantTestSpecifications(wanted)).filter(({ moduleId }) => wanted.includes(moduleId))
    const missing = tests.filter((_, index) => !found.some(({ moduleId }) => moduleId === wanted[index]))
    if (missing.length > 0) return { missing }
    const from = process.cpuUsage()
    const used = () => Object.values(process.cpuUsage(from)).reduce((a, b) => a + b) / 1e6
    let timer
    const endless = new Promise((resolve) => {
      timer = setInterval(() => limit !== undefined && used() > limit && resolve({ endless: used() }), 200)
    })
    const ended = vitest.runTestSpecifications(found).then((result) => ({ ...verdictOf(result, root), used: used() }))
    return Promise.race([ended, endless]).finally(() => clearInterval(timer))
  }

  process.on("message", async (message) => {
    try {
      if (message.end) {
        await vitest.close()
        process.exit(0)
      }
      process.send(message.parse === undefined ? await run(message) : message.parse.map((change) => syntaxError(parseAst, change)))
    } catch (error) {
      process.send({ problem: error.stack })
    }
  })
  const configured = vitest.projects.flatMap(({ vite, config }) => [...(vite.config.configFileDependencies ?? []), ...[config.globalSetup ?? []].flat()])
  process.send({ configured: [...new Set(configured)] })
}

// ---------------------------------------------------------------------------
// The run.

const isTexts = (value) => Array.isArray(value) && value.length > 0 && value.every((text) => typeof text === "string")

/** The mutants of a list, each with its own tests. Throws when the list has another form than the one described above. */
export function mutantsOf(text) {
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
  onlyKeys(list, ["tests", "name", "mutants"], "the list")
  if (!Array.isArray(list.mutants) || list.mutants.length === 0) throw new CannotRun("the list has no mutants")
  return list.mutants.map((entry, index) => {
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
  const times = original.split(mutant.old).length - 1
  if (times !== 1) return { error: times === 0 ? "does not apply: the old text is not in the file" : `does not apply: the old text is ${times} times in the file; give more of the text around it` }
  const at = original.indexOf(mutant.old)
  const text = original.slice(0, at) + mutant.new + original.slice(at + mutant.old.length)
  return text === original ? { error: "does not change the file" } : { place, original, text }
}

/** The answer of a run with a mutant in place: a kill needs a test that ran. */
export function judge({ failures = [], broken = [], passed = 0, unhandled = [], endless, died, missing, problem }) {
  if (endless !== undefined) return { state: "KILLED", why: `the tests do not end: stopped after ${Math.round(endless)} s of processor time` }
  if (died !== undefined) return { state: "ERROR", why: `the test process died: ${died}` }
  if (problem !== undefined) return { state: "ERROR", why: problem }
  if (missing !== undefined) return { state: "ERROR", why: `not a test file of vitest: ${missing.join(", ")}` }
  if (failures.length > 0) return { state: "KILLED", why: `${failures[0].test}: ${failures[0].message}` }
  if (broken.length > 0) return { state: "ERROR", why: `a test file does not load, so no test of it ran: ${broken[0]}` }
  if (passed === 0) return { state: "ERROR", why: `no test ran${unhandled.length > 0 ? `: ${unhandled[0]}` : ""}` }
  if (unhandled.length > 0) return { state: "KILLED", why: `an error outside the tests: ${unhandled[0]}` }
  return { state: "SURVIVED", why: `${passed} test${passed === 1 ? "" : "s"} passed` }
}

const onlyTimeouts = ({ failures = [] }) => failures.length > 0 && failures.every(({ timeout }) => timeout)

/** One host process. Its `ask` answers with `{ died }` when the process ends or hangs. */
function startHost(root) {
  const child = fork(import.meta.filename, ["--host", root], { cwd: root, detached: true, stdio: ["ignore", "ignore", "pipe", "ipc"] })
  let said = ""
  child.stderr.on("data", (text) => (said = (said + text).slice(-4000)))
  let answer = () => {}
  let gone = null
  child.on("error", (error) => (said += error.message))
  child.on("exit", (code, signal) => {
    // Its last words are on the way. What it leaves running may hold the pipe open, so this does not wait for "close".
    setTimeout(() => {
      gone = { died: `${signal ?? `exit ${code}`}${said.trim() === "" ? "" : `, ${said.trim().split("\n").slice(-3).join(" ")}`}` }
      answer(gone)
    }, 100)
  })
  const next = () =>
    new Promise((resolve) => {
      if (gone !== null) return resolve(gone)
      const timer = setTimeout(() => resolve({ died: `it hung for ${HANGS_AFTER / 60_000} min` }), HANGS_AFTER)
      answer = (value) => (clearTimeout(timer), resolve(value))
    })
  child.on("message", (value) => answer(value))
  return {
    pid: child.pid,
    ready: next(),
    ask: (message) => {
      const reply = next()
      if (gone === null) child.send(message, () => {})
      return reply
    },
    /** Files changed since its last run. */
    changed: new Set(),
    async close() {
      if (gone === null) {
        const timer = setTimeout(() => stopGroup(child.pid), 10_000)
        await this.ask({ end: true })
        clearTimeout(timer)
      }
    },
    stop: () => stopGroup(child.pid),
  }
}

/**
 * Runs the mutants of `text` in the worktree `root` and gives each with its `state` and `why`. `say` gets every answer at once.
 */
export async function runMutants({ root, text, say = () => {}, minLimit = MIN_LIMIT }) {
  const mutants = mutantsOf(text)
  const dir = openRecord(git(root, "rev-parse", "--absolute-git-dir").trimEnd())
  const watch = spawn(process.execPath, [import.meta.filename, "--guard", dir], { detached: true, stdio: ["pipe", "ignore", "ignore"] })
  watch.stdin.on("error", () => {})
  const hosts = new Set()
  const start = () => {
    const made = startHost(root)
    hosts.add(made)
    tellGuard()
    return made
  }
  const tellGuard = () => watch.stdin.write(`${[...hosts].map(({ pid }) => pid).join(" ")}\n`)
  const drop = (made) => (made.stop(), hosts.delete(made), tellGuard())
  let ended = false
  const end = () => {
    if (ended) return null
    ended = true
    for (const made of hosts) made.stop()
    const problem = restore(dir)
    if (problem === null) rmSync(dir, { recursive: true, force: true })
    return problem
  }
  const onExit = () => {
    const problem = end()
    if (problem !== null) console.error(`hand-mutants: ${problem}`)
  }
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"].map((signal) => [signal, () => process.exit(128 + os.constants.signals[signal])])
  process.on("exit", onExit)
  for (const [signal, stop] of signals) process.on(signal, stop)

  let warm = null
  let configured = []
  const limits = new Map()
  const keyOf = ({ tests, name }) => JSON.stringify([tests, name])
  /** One run in `made`; a process that did not end its run is not used again. */
  const runIn = async (made, { tests, name }) => {
    const changed = [...made.changed]
    made.changed.clear()
    const answer = await made.ask({ changed, tests, name, limit: limits.get(keyOf({ tests, name })) })
    if (answer.endless !== undefined || answer.died !== undefined || answer.problem !== undefined) drop(made)
    return answer
  }
  const inNew = async (job) => {
    const made = start()
    const ready = await made.ready
    const answer = ready.died === undefined ? await runIn(made, job) : ready
    if (hosts.has(made)) await made.close().then(() => drop(made))
    return answer
  }
  const inWarm = async (job) => {
    if (warm === null || !hosts.has(warm)) {
      warm = start()
      const ready = await warm.ready
      if (ready.died !== undefined) throw new CannotRun(`vitest does not start: ${ready.died}`)
      configured = ready.configured
    }
    const answer = await runIn(warm, job)
    return onlyTimeouts(answer) || answer.died !== undefined ? inNew(job) : answer
  }
  const green = async (job, when) => {
    const answer = await inWarm(job)
    const { state, why } = judge(answer)
    if (state !== "SURVIVED") throw new CannotRun(`the tests are not green ${when}: ${why}`)
    return answer
  }

  const before = treeOf(root)
  const results = []
  let corrected = 0
  try {
    const plans = mutants.map((mutant) => planned(root, mutant))
    const applying = plans.filter(({ error }) => error === undefined)
    const jobs = new Map(mutants.filter((_, index) => plans[index].error === undefined).map((mutant) => [keyOf(mutant), mutant]))
    for (const [key, job] of jobs) limits.set(key, Math.max(minLimit, 10 * (await green(job, "without a mutant")).used))
    if (applying.length > 0) {
      const errors = await warm.ask({ parse: applying.map(({ place, original, text: mutant }) => ({ file: place, original, mutant })) })
      if (!Array.isArray(errors)) throw new CannotRun(`the mutants cannot be parsed: ${errors.died ?? errors.problem}`)
      errors.forEach((error, index) => error !== null && (applying[index].error = `does not parse: ${error}`))
    }
    for (const [index, mutant] of mutants.entries()) {
      const { error, place, text: changed } = plans[index]
      let verdict = { state: "ERROR", why: error }
      if (error === undefined) {
        const readByVitest = configured.includes(place) || /^(?:package|tsconfig.*)\.json$/.test(path.basename(place))
        apply(dir, place, changed)
        for (const made of hosts) made.changed.add(place)
        verdict = judge(await (readByVitest ? inNew(mutant) : inWarm(mutant)))
        if (verdict.state === "SURVIVED" && !readByVitest) {
          verdict = judge(await inNew(mutant))
          if (verdict.state !== "SURVIVED") corrected += 1
        }
        const problem = restore(dir)
        if (problem !== null) throw new CannotRun(problem)
        for (const made of hosts) made.changed.add(place)
      }
      results.push({ ...mutant, ...verdict })
      say(results.at(-1))
    }
    for (const job of jobs.values()) await green(job, "after the mutants, so no answer above counts")
    if (hosts.has(warm)) await warm.close()
  } finally {
    const problem = end()
    process.off("exit", onExit)
    for (const [signal, stop] of signals) process.off(signal, stop)
    watch.stdin.end("\n")
    if (problem !== null) say({ id: "", state: "ERROR", why: problem })
  }
  const others = changedBetween(before, treeOf(root))
  if (others.length > 0) throw new CannotRun(`the worktree is not what it was at the start, by a test or by somebody else: ${others.join(", ")}`)
  return { results, corrected }
}

async function main([source, ...rest]) {
  if (source === undefined || rest.length > 0) {
    console.error("usage: node scripts/hand-mutants.mjs <list.json>   (- for standard input)")
    return 2
  }
  try {
    const text = readFileSync(source === "-" ? 0 : source, "utf8")
    const { results, corrected } = await runMutants({ root: realpathSync(git(process.cwd(), "rev-parse", "--show-toplevel").trimEnd()), text, say: ({ id, file, state, why }) => console.log([state, id, ...(file === undefined ? [] : [file]), why].join("  ")) })
    const count = (state) => results.filter((result) => result.state === state).length
    console.log(`hand-mutants: ${results.length} mutants, ${count("KILLED")} killed, ${count("SURVIVED")} survived, ${count("ERROR")} errors; green before and after, the worktree is unchanged${corrected > 0 ? `; a new process answered differently for ${corrected} that had survived` : ""}`)
    return count("ERROR") > 0 ? 2 : count("SURVIVED") > 0 ? 1 : 0
  } catch (error) {
    console.error(`hand-mutants: ${error instanceof CannotRun ? error.message : error.stack}`)
    return 2
  }
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === import.meta.filename) {
  const [mode, argument] = process.argv.slice(2)
  if (mode === "--guard") guard(argument)
  else if (mode === "--host") await host(argument)
  else process.exit(await main(process.argv.slice(2)))
}
