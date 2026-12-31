/**
 * The output of every fixture program under the code of one commit or worktree, kept for all agents of the machine
 * (T-P6-390, D-33). `scripts/compare-outputs.mjs` is its command.
 *
 * A PROGRAM is a `tsconfig*.json` below `packages/<pkg>/test/fixtures` or `fixtures`. It has two stages, `front` (TypeScript →
 * TSIR) and `translate` (TSIR → Lean), and each result is kept under a key made of the content of everything that made it:
 *
 * - `front`: the sources of the front end and of the packages it depends on, the installed packages, Node, and the program: its
 *   fixture directory, every directory a path in one of those files names, and the `package.json` and `node_modules` above them;
 * - `translate`: the sources of the translator and of the packages it depends on, Node, and the TSIR document.
 *
 * So there is no question which programs a change can reach: a program whose keys are the same is not run, and a change of
 * the front end that leaves a TSIR document as it was does not run the translator. Both sides of a comparison are asked in the
 * same way, and the second agent on a commit finds what the first one stored.
 *
 * What makes a key wrong is found and not stored: a run reports the code and the sources it read, and one outside the key
 * is an error (code) or leaves the result out of the store (sources). A result of a worktree is stored only when no file changed
 * during the run. A program that throws or whose process dies is asked again in a new process: the second answer counts, and
 * is stored only when both threw the same error. When the second one is no answer of the program either (its process died or
 * hung, or it threw another error than before), that stage of the program is NOT COMPARED: two failures that read the same say
 * nothing about the output.
 *
 * The store is `${XDG_CACHE_HOME:-~/.cache}/tslean/output-baseline`; deleting it is always safe.
 */
import { fork, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { isDeepStrictEqual } from "node:util"
import { acquireSlot } from "./check-slots.mjs"
import { whenRead } from "./last-words.mjs"
import { marksScript, newRun } from "./marks.mjs"
import { markResult, prune, readBlob, readResult, sha256, storeDirectory, unmarkResult, writeBlob, writeResult } from "./output-store.mjs"
import { storeOptions } from "./package-store.mjs"
import { installedPackages } from "./record-key.mjs"

const WORKER = path.join(import.meta.dirname, "output-worker.mjs")
/**
 * Seconds of processor time after which a job counts as one that does not end. The slowest program takes 11 s in the front end
 * and a tenth of a second in the translator.
 */
export const LIMITS = { front: 120, translate: 20 }
/**
 * Milliseconds after which a job hangs that has not used its processor time: its process is ended like one that died. A job
 * that gets a twentieth of a processor on a full machine does not hang.
 */
const hangsAfter = (limit) => Math.max(10 * 60_000, limit * 20_000)

/** The programs that make a result, in every key: a new version of them starts a new store. */
const CODE = [...[import.meta.filename, WORKER].map((file) => sha256(readFileSync(file))), marksScript()]

const SCRATCH = "tsl-compare-outputs-"

/** The comparison cannot be made, or cannot be trusted. */
export class CannotCompare extends Error {}

const isUnder = (file, dir) => file === dir || file.startsWith(dir.endsWith("/") ? dir : `${dir}/`)

// ---------------------------------------------------------------------------
// What a commit or a worktree holds: `files`, the path of every file that counts → the id git gives its content.

const AREAS = ["packages", "fixtures", "patches", "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", ".npmrc"]
const LINK = "link "

/** The output of git. The caller's GIT_* variables could name another tree. */
export function git(root, args, options = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")))
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8", env, maxBuffer: 1 << 28, ...options })
  if (result.error !== undefined || result.status !== 0) throw new CannotCompare(`git ${args.join(" ")}: ${String(result.stderr ?? result.error).trim()}`)
  return result.stdout
}

function filesOfCommit(root, commit) {
  const files = new Map()
  for (const entry of git(root, ["ls-tree", "-r", "-z", "--full-tree", commit, "--", ...AREAS]).split("\0")) {
    const [, mode, id, file] = /^(\d+) blob (\w+)\t(.*)$/s.exec(entry) ?? []
    if (file !== undefined) files.set(file, (mode === "120000" ? LINK : "") + id)
  }
  return files
}

/** The files whose text is part of a decision: which directories a program leads to, which packages code depends on. */
const IS_READ = /\.(?:[cm]?[jt]sx?|json)$/

/** The texts of files of a commit, `[path, id]` each, from one git process. */
function textsOfCommit(root, files) {
  const out = git(root, ["cat-file", "--batch"], { encoding: "buffer", input: Buffer.from(files.map(([, id]) => `${id.replace(LINK, "")}\n`).join("")) })
  const texts = new Map()
  let at = 0
  for (const [file] of files) {
    const start = out.indexOf(10, at) + 1
    const size = Number(out.toString("latin1", at, start - 1).split(" ")[2])
    texts.set(file, out.toString("utf8", start, start + size))
    at = start + size + 1
  }
  return texts
}

/** Every file on the disk, tracked or not: an ignored one is read by a program like any other. */
function filesOnDisk(root, hashOf) {
  const files = new Map()
  const times = new Map()
  const visit = (file) => {
    const place = path.join(root, file)
    const stat = lstatSync(place, { throwIfNoEntry: false })
    if (stat === undefined || /^packages\/[^/]+\/node_modules$/.test(file)) return
    if (stat.isDirectory()) return readdirSync(place).sort().forEach((name) => visit(`${file}/${name}`))
    const link = stat.isSymbolicLink()
    const content = link ? Buffer.from(readlinkSync(place)) : readFileSync(place)
    files.set(file, (link ? LINK : "") + createHash(hashOf).update(`blob ${content.length}\0`).update(content).digest("hex"))
    times.set(file, stat.ctimeMs)
  }
  AREAS.forEach(visit)
  return { files, times }
}

const sameFiles = (a, b) => a.size === b.size && [...a].every(([file, value]) => b.get(file) === value)

/** What decides the installation: a package.json without what pnpm does not read. */
function installationOf(side) {
  const parts = []
  for (const [file, id] of side.files) {
    if (/^(?:pnpm-|\.npmrc$|patches\/)/.test(file)) parts.push([file, id])
    else if (/^(?:packages\/[^/]+\/)?package\.json$/.test(file)) {
      const { scripts: _scripts, description: _description, license: _license, exports: _exports, ...rest } = JSON.parse(side.read(file))
      parts.push([file, rest])
    }
  }
  return JSON.stringify(parts.sort(([a], [b]) => (a < b ? -1 : 1)))
}

function worktree(root) {
  const algorithm = git(root, ["rev-parse", "--show-object-format"]).trim()
  const { files, times } = filesOnDisk(root, algorithm)
  const side = { label: "the worktree", files, read: (file) => readFileSync(path.join(root, file), "utf8"), checkout: () => root }
  side.installed = once(() => installedPackages(root))
  side.unchanged = () => {
    const now = filesOnDisk(root, algorithm)
    return sameFiles(files, now.files) && sameFiles(times, now.times) && installedPackages(root) === side.installed()
  }
  return side
}

/**
 * TypeScript looks for packages in every directory above a program. Above a checkout it may find those of the worktree when they
 * are the same ones, and what the worktree finds above itself, but nothing else.
 */
export function refusePackagesAbove(checkout, root, sameInstallation) {
  for (let dir = path.dirname(checkout); !isUnder(root, dir) || dir === root; dir = path.dirname(dir)) {
    if (existsSync(path.join(dir, "node_modules")) && !(dir === root && sameInstallation)) throw new CannotCompare(`a program of another commit would find the packages of ${dir}: set TMPDIR to a directory outside it`)
  }
}

/** The side of a commit. Its checkout is made when a program has to run, with the packages of the worktree when it has the same. */
function commitSide(commit, here, root, scratch) {
  const files = filesOfCommit(root, commit)
  const side = { label: commit.slice(0, 9), files, unchanged: () => true }
  const texts = once(() => textsOfCommit(root, [...files].filter(([file]) => IS_READ.test(file))))
  side.read = (file) => texts().get(file)
  const sameInstallation = once(() => installationOf(side) === installationOf(here))
  side.checkout = once(() => {
    const dir = path.join(scratch(), `checkout-${readdirSync(scratch()).length}`)
    refusePackagesAbove(dir, root, sameInstallation())
    mkdirSync(dir)
    const run = (command, args, options = {}) => {
      const result = spawnSync(command, args, { cwd: dir, encoding: "utf8", ...options })
      if (result.error !== undefined || result.status !== 0) throw new CannotCompare(`${command} ${args.join(" ")}: ${String(result.error ?? result.stderr + result.stdout).trim()}`)
    }
    const archive = `${dir}.tar`
    git(root, ["archive", "--format=tar", `--output=${archive}`, commit, "--", ...AREAS.filter((area) => [...files.keys()].some((file) => isUnder(file, area)))])
    run("tar", ["-xf", archive])
    if (sameInstallation()) {
      const modules = ["node_modules", ...readdirSync(path.join(dir, "packages")).map((name) => `packages/${name}/node_modules`)]
      for (const name of modules) if (existsSync(path.join(root, name))) run("cp", ["-a", "--reflink=auto", path.join(root, name), path.join(dir, name)])
      if (installedPackages(root) !== here.installed()) throw new CannotCompare("the installed packages changed during the run: start it again")
    } else run("pnpm", ["install", "--offline", "--frozen-lockfile", "--ignore-scripts", ...storeOptions(dir, root)])
    return dir
  })
  side.installed = once(() => (sameInstallation() ? here.installed() : installedPackages(side.checkout())))
  return side
}

function once(make) {
  let made
  return () => (made ??= { value: make() }).value
}

// ---------------------------------------------------------------------------
// The programs of a side and their keys

const FIXTURES = /^(packages\/[^/]+\/test\/fixtures|fixtures)(?:\/([^/]+))?/

/** The programs: every tsconfig below a fixture directory. */
export const programsOf = (files) => [...files.keys()].filter((file) => FIXTURES.test(file) && !file.includes("/node_modules/") && /\/tsconfig[^/]*\.json$/.test(file)).sort()

/**
 * The directory that is read as a whole when `file` is: a fixture directory with all of its variants, else a whole package. A
 * pattern in the place of its name means every fixture.
 */
export function unitOf(file) {
  const [, area, name] = FIXTURES.exec(file) ?? []
  if (area !== undefined) return name === undefined || /[*?]/.test(name) ? area : `${area}/${name}`
  return file.split("/").slice(0, file.startsWith("packages/") ? 2 : 1).join("/")
}

/** The paths a source or a tsconfig can mean: every string with a relative path in it, whether it is an import or not. */
const STRING = /["'`](?=([^"'`\n]*)["'`])/g
const IS_RELATIVE = /^\.\.?(?:\/|$)|\/\.\./
const INSTALLED = /^(?:packages\/[^/]+\/)?node_modules\//
const OWN_PACKAGE = /@ts-lean\/([a-z0-9-]+)/g

export function unitsNamedIn(file, text) {
  const units = new Set()
  for (const [, target] of text.matchAll(STRING)) {
    if (!IS_RELATIVE.test(target)) continue
    const named = path.posix.join(path.posix.dirname(file), target)
    if (!named.startsWith("..")) units.add(unitOf(named))
  }
  for (const [, name] of text.matchAll(OWN_PACKAGE)) units.add(`packages/${name}`)
  return units
}

/** Everything about a side that keys are made of. */
function keysOf(side, limits) {
  const memo = (make) => {
    const known = new Map()
    return (name) => (known.has(name) ? known.get(name) : known.set(name, make(name)).get(name))
  }
  const sorted = [...side.files].sort(([a], [b]) => (a < b ? -1 : 1))
  const filesIn = memo((dir) => sorted.filter(([file]) => isUnder(file, dir)))
  const hashOf = memo((dir) => sha256(JSON.stringify(filesIn(dir))))
  const named = memo((unit) => filesIn(unit).filter(([file]) => IS_READ.test(file)).flatMap(([file]) => [...unitsNamedIn(file, side.read(file))]))
  /** The directories a program reads: its own, and all they lead to. */
  const unitsOf = memo((program) => {
    const units = new Set([unitOf(path.posix.dirname(program))])
    for (const unit of units) if (FIXTURES.test(unit)) for (const next of named(unit)) units.add(next)
    return units
  })
  /** The packages the code of a stage is in. */
  const packagesOf = memo((name) => {
    const packages = new Set([name])
    for (const each of packages) {
      if (!side.files.has(`packages/${each}/package.json`)) throw new CannotCompare(`${side.label} has no packages/${each}`)
      for (const other of Object.keys(JSON.parse(side.read(`packages/${each}/package.json`)).dependencies ?? {})) if (other.startsWith("@ts-lean/")) packages.add(other.slice("@ts-lean/".length))
    }
    return packages
  })
  const isTest = (file) => /^packages\/[^/]+\/test\//.test(file)
  const code = memo((name) => sha256(JSON.stringify([...packagesOf(name)].sort().map((each) => filesIn(`packages/${each}`).filter(([file]) => !isTest(file))))))
  /** What TypeScript finds on its way up from a directory. The `node_modules` of the repository and of a package are in `installed`. */
  const above = memo((unit) => {
    const dirs = unit.split("/").map((_, index, names) => names.slice(0, index).join("/"))
    return dirs.map((dir) => [side.files.get(path.posix.join(dir, "package.json")), filesIn(path.posix.join(dir, "node_modules"))])
  })
  const common = once(() => [CODE, limits, process.version, process.arch, os.platform(), side.installed()])
  const key = (...parts) => sha256(JSON.stringify([common(), ...parts]))
  return {
    unitsOf,
    /** Is this file, loaded as code, in the key of a stage? */
    isKnownCode: (name, file) => INSTALLED.test(file) || ([...packagesOf(name)].some((each) => isUnder(file, `packages/${each}`)) && !isTest(file)),
    isKnownSource: (program, file) => INSTALLED.test(file) || [...unitsOf(program)].some((unit) => isUnder(file, unit)),
    code: () => key(code("front"), code("translate")),
    front: (program) => key("front", code("front"), program, [...unitsOf(program)].sort().map((unit) => [unit, hashOf(unit), above(unit)])),
    translate: (tsir) => key("translate", code("translate"), tsir),
  }
}

// ---------------------------------------------------------------------------
// Running jobs

/** Seconds of processor time a process has used, or null when it is gone. */
function processorTime(pid) {
  try {
    const fields = readFileSync(`/proc/${pid}/stat`, "utf8").replace(/^.*\) /s, "").split(" ")
    return (Number(fields[11]) + Number(fields[12])) / 100
  } catch {
    return null
  }
}

/** One process of the checkout `root`. `run(job, limit)` resolves to its answer, `{ unfinished }` or `{ died }`. */
function startWorker({ root, store, temp, children, hangs }) {
  if (children.closed === true) throw new CannotCompare("the comparison is over")
  const env = { PATH: process.env.PATH, HOME: os.homedir(), TMPDIR: temp, LANG: "C.UTF-8", TZ: "UTC" }
  const child = fork(WORKER, [store], { cwd: root, env, execArgv: ["--no-warnings", "--max-old-space-size=4096"], stdio: ["ignore", "ignore", "pipe", "ipc"] })
  children.add(child)
  let said = ""
  let settle = () => {}
  let ended = null
  child.stderr.on("data", (data) => (said = (said + data).slice(-600)))
  const end = (why) => {
    ended ??= { died: why }
    children.delete(child)
    settle(ended)
  }
  child.on("error", (error) => {
    if (child.exitCode === null && child.signalCode === null) end(error.message)
  })
  whenRead(child, (code, signal) => end(`its process ended with ${signal ?? code}: ${said.trim()}`))
  child.on("message", (message) => settle(message))
  const answer = () => (ended === null ? new Promise((resolve) => (settle = resolve)) : Promise.resolve(ended))
  const ready = answer()
  return {
    async run(job, limit) {
      const started = await ready
      if (ended !== null) return ended
      if (started.ready !== true) return started
      const reply = answer()
      child.send(job)
      const before = processorTime(child.pid) ?? 0
      const since = performance.now()
      const watch = setInterval(() => {
        const used = (processorTime(child.pid) ?? before) - before
        if (used > limit) ended = { unfinished: true }
        else if (performance.now() - since > hangs(limit)) ended = { died: "it waited without an end" }
        else return
        child.kill("SIGKILL")
        settle(ended)
      }, 250)
      try {
        return await reply
      } finally {
        clearInterval(watch)
      }
    },
    get alive() {
      return ended === null
    },
    stop() {
      children.delete(child)
      child.kill("SIGKILL")
    },
  }
}

/** Runs every job, `parts` at a time. `begin(job)` is called before it runs, and `accept(job, answer)` takes the answers that stand. */
async function runJobs(jobs, context, begin, accept) {
  const waiting = [...jobs]
  const lane = async () => {
    let worker = null
    const ask = async (job) => {
      if (worker?.alive !== true) worker = startWorker(context)
      return worker.run(job, context.limits[job.stage])
    }
    for (let job = waiting.shift(); job !== undefined; job = waiting.shift()) {
      begin(job)
      let answer = await ask(job)
      if (answer.died !== undefined || answer.threw !== undefined) {
        // The machine or the program? A new process says which.
        worker.stop()
        worker = startWorker(context)
        const again = await ask(job)
        answer = { ...again, unsteady: again.threw === undefined || again.threw !== answer.threw }
      }
      accept(job, answer)
    }
    worker?.stop()
  }
  await Promise.all(Array.from({ length: Math.min(context.parts, jobs.length) }, lane))
}

// ---------------------------------------------------------------------------
// The two sides

/** Why a stage gave no text: `failed` of its result. The first two are answers of the program, the last one is none. */
const ENDLESS = "endless"
const THROWS = "throws"
const NO_ANSWER = "no answer"

/** What became of a job that gave no text, in words, or null when it gave one. */
function failureOf(stage, answer, limit) {
  if (answer.unfinished === true) return { failed: ENDLESS, words: `${stage} does not end within ${limit} s of processor time` }
  if (answer.died !== undefined) return { failed: NO_ANSWER, words: `${stage} ends its process (${answer.died})` }
  // What else the translator made beside its own error is not looked at.
  if (answer.defect === true) return { failed: NO_ANSWER, words: `${stage} gives an error of its own beside its result: ${answer.threw}` }
  if (answer.threw !== undefined) return { failed: answer.unsteady === true ? NO_ANSWER : THROWS, words: `${stage} throws ${answer.threw}` }
  return null
}

/**
 * The results of `programs` on one side: `{ results: program → { front, translate? }, ran, stored, unlike, unsteady }`, where the
 * result of a stage is `{ text, outcome, failed? }`.
 */
async function outputsOf(side, programs, context) {
  const { store, fresh, stages, log } = context
  const keys = keysOf(side, context.limits)
  const results = new Map(programs.map((program) => [program, {}]))
  const counts = { ran: new Set(), unlike: [], unsteady: [] }
  /** The texts that were read and are whole. A missing one is asked for again: another agent may have made it since. */
  const whole = new Set()
  const intact = (id) => whole.has(id) || (readBlob(store, id) !== null && whole.add(id) !== null)
  const toStore = new Map()
  const run = newRun()
  /** Of a fresh run: what was stored under the key of each job it began. */
  const before = new Map()
  /** From here until its answer is the stored one, or is stored itself, nothing stored under the key counts, whatever ends this run (T-P6-589). */
  const begin = (job) => {
    job.startedAt = Date.now()
    if (!fresh) return
    before.set(job.key, readResult(store, job.key))
    markResult(store, job.key, run)
  }

  const runStage = async (stage) => {
    const jobs = new Map()
    for (const program of programs) {
      const front = results.get(program).front
      if (stage === "translate" && front.text === null) {
        results.get(program).translate = { text: null, outcome: null, ...(front.failed === NO_ANSWER ? { failed: NO_ANSWER } : {}) }
        continue
      }
      const key = stage === "front" ? keys.front(program) : keys.translate(front.text)
      const job = jobs.get(key) ?? jobs.set(key, { stage, key, program, tsir: front?.text, programs: [] }).get(key)
      job.programs.push(program)
    }
    const take = (job, result) => job.programs.forEach((program) => (results.get(program)[stage] = result))
    const missing = [...jobs.values()].filter((job) => {
      const result = fresh ? null : readResult(store, job.key, intact)
      if (result !== null) take(job, result)
      return result === null
    })
    if (missing.length === 0) return
    log(`${side.label}: ${missing.length} of ${programs.length} programs to run (${stage})`)
    await runJobs(missing, { ...context, root: side.checkout() }, begin, (job, answer) => {
      const stray = (answer.code ?? []).filter((file) => !keys.isKnownCode(stage, file))
      if (stray.length > 0) throw new CannotCompare(`the code of ${stage} loads ${stray[0]}, which is in no package it depends on: its results have no key`)
      if (answer.unknown !== undefined) throw new CannotCompare(`${job.program} (${stage}): ${answer.unknown}, which output-worker.mjs cannot write down in full: teach it to`)
      const failure = failureOf(stage, answer, context.limits[stage])
      const result = failure === null ? { text: answer.text, outcome: answer.outcome } : { text: null, outcome: writeBlob(store, failure.words), failed: failure.failed }
      take(job, result)
      job.programs.forEach((program) => counts.ran.add(program))
      if (answer.unsteady === true) counts.unsteady.push(`${job.program} (${stage})`)
      else if ((answer.read ?? []).every((file) => keys.isKnownSource(job.program, file))) {
        toStore.set(job.key, { job, result })
        if (fresh && isDeepStrictEqual(before.get(job.key), result)) return unmarkResult(store, job.key, run)
      }
      if (fresh) markResult(store, job.key, run)
    })
  }

  const runAll = async () => {
    for (const stage of stages) await runStage(stage)
    if (toStore.size === 0) return
    if (!side.unchanged()) throw new CannotCompare("a file changed during the run: nothing is stored; start it again")
    for (const [key, { job, result }] of toStore) {
      const stored = before.get(key) ?? null
      if (stored !== null && !isDeepStrictEqual(stored, result)) counts.unlike.push(`${job.program} (${job.stage})`)
      writeResult(store, key, result, job.startedAt)
      if (fresh) unmarkResult(store, key, run)
    }
  }
  const complete = () => programs.every((program) => {
    const front = readResult(store, keys.front(program), intact)
    return front !== null && (stages.length === 1 || front.text === null || readResult(store, keys.translate(front.text), intact) !== null)
  })
  if (fresh || complete()) await runAll()
  else {
    // Agents that start on the same commit at once: one runs the programs, the others wait for its results.
    const slot = await acquireSlot({ dir: path.join(store, "locks", keys.code()), slots: 1, signals: false, log })
    try {
      await runAll()
    } finally {
      slot.release()
    }
  }
  return { results, ran: counts.ran.size, stored: programs.length - counts.ran.size, unlike: counts.unlike, unsteady: counts.unsteady }
}

/**
 * Compares the output of every program at `base` with that of the worktree at `root`, or of the commit `head`.
 * `stage` "front" or "translate" compares the output of one package only. A program of `notCompared` has a side with no answer, one of
 * `unfinished` does not end on either side: whether it changed is not known. One of `throwing` throws the same error on both sides.
 * One of `added` has only the side after: `why` says in words what it gave in place of a result, or is null; `answered` is false when
 * that is no answer, and `ended` is false when it has no end.
 * @param {object} options
 * @param {string} options.root
 * @param {string} options.base
 * @param {string | null} [options.head]
 * @param {readonly string[]} [options.filters]
 * @param {"front" | "translate" | null} [options.stage]
 * @param {number} options.parts
 * @param {boolean} [options.fresh]
 * @param {{ readonly front: number, readonly translate: number }} [options.limits]
 * @param {(limit: number) => number} [options.hangs]
 * @param {string} [options.store]
 * @param {(line: string) => unknown} [options.log]
 */
export async function compareOutputs({ root, base, head = null, filters = [], stage = null, parts, fresh = false, limits = LIMITS, hangs = hangsAfter, store = storeDirectory(), log = () => {} }) {
  const children = new Set()
  let temporary = null
  const scratch = () => (temporary ??= realpathSync(mkdtempSync(path.join(os.tmpdir(), `${SCRATCH}${process.pid}-`))))
  const cleanUp = () => {
    children.closed = true
    for (const child of children) child.kill("SIGKILL")
    if (temporary !== null) rmSync(temporary, { recursive: true, force: true })
  }
  process.on("exit", cleanUp)
  try {
    sweepScratch()
    const here = worktree(root)
    const before = commitSide(base, here, root, scratch)
    const after = head === null ? here : commitSide(head, here, root, scratch)
    const temp = path.join(scratch(), "tmp")
    mkdirSync(temp)
    const context = { store, fresh, parts, limits, hangs, log, temp, children, stages: stage === "front" ? ["front"] : ["front", "translate"] }
    const chosen = (side) => programsOf(side.files).filter((program) => filters.length === 0 || filters.some((filter) => program.includes(filter)))
    const [old, now] = [chosen(before), chosen(after)]
    if (old.length + now.length === 0) throw new CannotCompare("no program has a name like that")
    const was = await outputsOf(before, old, context)
    const is = await outputsOf(after, now, context)
    prune(store)
    const text = (id) => (id === null ? null : readBlob(store, id))
    const failureText = ({ failed, outcome }) => (failed === undefined ? null : text(outcome))
    const compared = stage === null ? ["front", "translate"] : [stage]
    const changed = []
    const notCompared = []
    const failedOnBoth = { [ENDLESS]: [], [THROWS]: [] }
    for (const program of now) {
      const [a, b] = [was.results.get(program), is.results.get(program)]
      if (a === undefined) continue
      const unanswered = (name) => a[name].failed === NO_ANSWER || b[name].failed === NO_ANSWER
      const silent = context.stages.find(unanswered)
      if (silent !== undefined) notCompared.push({ program, stage: silent, before: failureText(a[silent]), after: failureText(b[silent]) })
      for (const [failed, programs] of Object.entries(failedOnBoth)) {
        const stage = context.stages.find((name) => a[name].failed === failed && b[name].failed === failed)
        if (stage !== undefined) programs.push({ program, stage })
      }
      const parts = compared.filter((name) => !unanswered(name)).flatMap((name) => [
        { kind: "outcome", name, from: a[name].outcome, to: b[name].outcome },
        { kind: name === "front" ? "TSIR" : "Lean", name, from: a[name].text, to: b[name].text },
      ]).filter(({ from, to }) => from !== to)
      if (parts.length > 0) changed.push({ program, parts: parts.map((part) => ({ ...part, from: text(part.from), to: text(part.to) })) })
    }
    return {
      programs: now.length,
      changed,
      added: now.filter((program) => !was.results.has(program)).map((program) => {
        const stages = context.stages.map((name) => is.results.get(program)[name])
        const failure = stages.find(({ failed }) => failed !== undefined)
        return { program, why: failure === undefined ? null : failureText(failure), answered: failure?.failed !== NO_ANSWER, ended: failure?.failed !== ENDLESS }
      }),
      removed: old.filter((program) => !is.results.has(program)),
      notCompared,
      unfinished: failedOnBoth[ENDLESS],
      throwing: failedOnBoth[THROWS],
      before: { ran: was.ran, stored: was.stored },
      after: { ran: is.ran, stored: is.stored },
      unlike: [...new Set([...was.unlike, ...is.unlike])],
      unsteady: [...new Set([...was.unsteady, ...is.unsteady])],
    }
  } finally {
    cleanUp()
    process.off("exit", cleanUp)
  }
}

/** Removes the checkouts of runs that were killed. */
function sweepScratch() {
  for (const name of readdirSync(os.tmpdir())) {
    if (name.startsWith(SCRATCH) && processorTime(Number.parseInt(name.slice(SCRATCH.length), 10)) === null) rmSync(path.join(os.tmpdir(), name), { recursive: true, force: true })
  }
}
