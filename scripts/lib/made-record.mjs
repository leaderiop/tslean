/**
 * The answers of the generators that a landing asks behind each branch (`MAKERS` of ./gate-rules.mjs), kept by the content of all they read (T-P6-718).
 *
 * There is one answer: "it moves nothing". `runRecorded` runs a generator under the tracer of the test records (test-record.mjs), which sees every file that the run looks at, in whatever
 * process. The key is made of the content of these files, the names in the folders that were listed, and what every record holds: Node, Lean, the installed packages, the environment, the
 * machine. As long as the key is the same, the generator does the same again. `reads` of `MAKERS` is no part of it: it was written to choose generators, and it is not complete.
 *
 * A generator writes most of its files without a look at the old ones, so the tracer does not name them as inputs. They are one all the same: the answer is about them. Every file and every
 * folder that `writes` names is in the key.
 *
 * No answer is kept, and the generator is asked again, when the run
 * - was red (that ends the older answers too), or a file moved;
 * - removed a file that `writes` does not name. One that it names may go and come back: its state is compared before and after the run (T-P6-744);
 * - wrote a path that `writes` does not name, also with the same content, and also one that git ignores or that it removed again: no key would see a change of it;
 * - has no key by the rules of the test records: it asked git, the network, the processes of the machine or how busy it is, or read an old build of Lean;
 * - saw a file change that it did not write itself.
 *
 * The day is in no key: a generator whose files depend on it would keep an old answer. None is known, and the check behind each generator compares its files all the same.
 *
 * The answers are outside the worktrees, each in a file that is put in place whole, so all worktrees share them and two processes can write at once.
 */
import { spawn, spawnSync } from "node:child_process"
import { globSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { insideSlot, matchesAny } from "./gate-rules.mjs"
import { recordDirectoryOf, sha256 } from "./record-key.mjs"
import { freshReason } from "./step-record.mjs"
import { buildTracer, changedDuring, commitOf, completeList, dropRecord, gitFoldersOf, keyMaker, lookUp, oldBuild, readLog, runEnvironment, sharedPart, toolFolders, worktree, writeRecord } from "./test-record.mjs"

/** How long what a generator leaves alive may take to end. */
const GRACE_MS = 5_000
/** They say which place of the queue a run has, and nothing that a generator writes depends on it. What it starts asks for no second place then. */
const PLACE = ["TSL_CHECK_SLOT_HELD", "TSL_HEAVY_TOKEN", "TSL_HEAVY_LIVE_DIR", "TSL_RUN_MARK"]

const directoryOf = (env) => recordDirectoryOf("made-record", env)
const patternsOf = (writes) => writes.map(([pattern]) => pattern)
/** Is `file` one that `patterns` name, or a folder that they name? */
const named = (patterns, file) => matchesAny(patterns, file) || matchesAny(patterns, `${file}/`)
/** The name of the records of a generator: its command and what it may write, so that another row of the table asks again. */
function nameOf(command, patterns) {
  const script = command.find((word) => /\.(?:mjs|ts)$/.test(word)) ?? command[0]
  return `${path.basename(script)}-${sha256(JSON.stringify([command, patterns])).slice(0, 16)}`
}

/** The command that runs `maker` and keeps its answer, `inside` a place of the queue or with its own. */
export function recorded(maker, inside = false) {
  const command = insideSlot(maker.run)
  const before = inside ? [] : maker.run.slice(0, maker.run.length - command.length)
  return [...before, "node", "scripts/make-recorded.mjs", JSON.stringify(patternsOf(maker.writes)), ...command]
}

/** All that `patterns` name in `root`, as looks and lists: each file, and each folder, whose names count, since a file that no generator makes any more is old too. */
function outputs(root, patterns) {
  const looks = new Set()
  const lists = new Set()
  const whole = (dir) => {
    lists.add(dir)
    if (!statSync(path.join(root, dir), { throwIfNoEntry: false })?.isDirectory()) return
    for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
      if (entry.isDirectory()) whole(`${dir}/${entry.name}`)
      else looks.add(`${dir}/${entry.name}`)
    }
  }
  for (const pattern of patterns) {
    if (pattern.endsWith("/")) whole(pattern.slice(0, -1))
    else if (!pattern.includes("*")) looks.add(pattern)
    else {
      lists.add(path.dirname(pattern))
      for (const file of globSync(pattern, { cwd: root })) looks.add(file)
    }
  }
  return { looks: [...looks], lists: [...lists] }
}

/** The state of the outputs, and of everything git sees changed, as one text. */
function stateOf(root, patterns) {
  const tree = worktree(root)
  const { looks, lists } = outputs(root, patterns)
  const { status, stdout } = spawnSync("git", ["status", "--porcelain", "-z", "--untracked-files=all"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 })
  if (status !== 0) throw new Error("git status failed")
  const changed = stdout.split("\0").filter(Boolean).map((line) => `${line} ${tree.state(line.slice(3))}`)
  return JSON.stringify([looks.sort().map((file) => [file, tree.state(file)]), lists.sort().map((dir) => [dir, tree.names(dir)]), changed])
}

/**
 * Asks the kept answers for the tree of `root`: `answer(maker)` is the record of a run that moved nothing and had these inputs, or undefined. What the keys share is read once, so a caller
 * that goes from commit to commit asks the same one, until it installs other packages: then it asks a new one.
 */
export function madeAnswers(root, env = process.env) {
  const directory = directoryOf(env)
  if (directory === null || freshReason(env) !== null) return () => undefined
  let shared
  return (maker) => {
    try {
      shared ??= sharedPart(root, env)
      const tree = worktree(root)
      return lookUp(directory, nameOf(insideSlot(maker.run), patternsOf(maker.writes)), tree, keyMaker(tree, shared, [])).record
    } catch {
      return undefined // what cannot be known is asked
    }
  }
}

const plain = (command, options) =>
  new Promise((resolve, reject) => {
    const child = spawn(command[0], command.slice(1), { stdio: "inherit", ...options })
    child.on("error", reject)
    child.on("exit", (code) => resolve(code ?? 1))
  })

/** Runs `command` in `root` and keeps its answer when there is one. Resolves to `{ code, kept }`, `kept` being true or why not. */
export async function runRecorded({ root: given, command, patterns, env = process.env }) {
  const root = realpathSync(given)
  const directory = directoryOf(env)
  const name = nameOf(command, patterns)
  let tracer, shared, before
  try {
    if (directory === null) throw new Error("no answers are kept here")
    tracer = buildTracer(directory)
    shared = sharedPart(root, env)
    before = stateOf(root, patterns)
  } catch (error) {
    return { code: await plain(command, { cwd: root }), kept: error.message }
  }
  const own = realpathSync(mkdtempSync(path.join(os.tmpdir(), "tsl-made-")))
  let code = 1
  try {
    const log = path.join(own, "trace.log")
    for (const folder of ["t", "cache"]) mkdirSync(path.join(own, folder))
    const place = Object.fromEntries(PLACE.filter((key) => env[key] !== undefined).map((key) => [key, env[key]]))
    const startedAt = Date.now()
    code = await plain([tracer, "-g", String(GRACE_MS), log, ...command], { cwd: root, env: { ...runEnvironment(env), ...place, PWD: root, TMPDIR: path.join(own, "t"), XDG_CACHE_HOME: path.join(own, "cache") } })
    if (code !== 0) {
      dropRecord(directory, name)
      return { code, kept: "it was red" }
    }
    const read = readLog(readFileSync(log), { root, own: [own], gitFolders: gitFoldersOf(root), tools: toolFolders(env), isOutput: (file) => named(patterns, file) })
    if (read.none !== null) return { code, kept: read.none }
    const stray = read.wrote.find((file) => !named(patterns, file))
    if (stray !== undefined) return { code, kept: `it wrote ${stray}, which its row does not name` }
    const tree = worktree(root)
    const listed = completeList(root, tree, name, read)
    const written = outputs(root, patterns)
    const looks = [...new Set([...listed.looks, ...written.looks])].sort()
    const lists = [...new Set([...listed.lists, ...written.lists])].sort()
    // First the texts, then whether one of them changed: a change in between is seen.
    const key = keyMaker(tree, shared, [])({ file: name, looks, lists })
    if (stateOf(root, patterns) !== before) return { code, kept: "files moved" }
    const old = await oldBuild(root, tree, read.looks, env)
    if (old !== null) return { code, kept: `it read a build of Lean that is not made from these sources (${old})` }
    // What it wrote itself has a new time, and the same content as before.
    const changed = changedDuring(root, tree, { looks, lists, installed: read.installed, seen: read.seen }, startedAt, (file) => named(patterns, file))
    if (changed !== undefined) return { code, kept: `${changed || "the root"} changed while it ran` }
    writeRecord(directory, { file: name, looks, lists, key, none: null, self: tree.state(name), counts: { skipped: 0 }, startedAt, endedAt: Date.now(), ms: Date.now() - startedAt, root, commit: commitOf(root) })
    return { code, kept: true }
  } catch (error) {
    // What the generator said stands.
    return { code, kept: error.message }
  } finally {
    rmSync(own, { recursive: true, force: true })
  }
}
