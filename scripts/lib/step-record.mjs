/**
 * The green results of slow check-steps (T-P6-118).
 *
 * A check-step module opts in by exporting `inputs`: everything its result depends on. When the step passes, the hash of
 * those inputs is recorded outside the worktrees, and a later full check in which every one of them has the same content
 * reuses the result (`REUSED <step> <hash> <recorded at>`) instead of running the step. A step without `inputs` always runs.
 *
 *   export const inputs = {
 *     files: ["lean/TsLean", …],     files, directories (everything below them) and globs; each must exist
 *     optional: ["lakefile.lean"],   files that change the result if someone adds them
 *     tools: ["lean"],               keys of TOOLS: what the tool says it is, asked at that moment
 *     values: { … },                 anything else, as JSON
 *   }
 *
 * `inputs` may be a function of `{ root, env }` that returns such an object, or throws when it cannot state the inputs.
 *
 * Always part of the hash, declared or not: the step's module, this file, the Node binary, the time zone, and every
 * environment variable that ENVIRONMENT matches. When anything cannot be read, resolved or named there is no hash: the
 * step runs and nothing is recorded. The hash is of content, never of a time or of the worktree's path (which pnpm writes
 * into its launchers: see launcherContent), so a result recorded in one worktree answers in another.
 *
 * An input left out hides a failure. The lists of the present steps come from a system-call trace of each step (the
 * handoff of T-P6-118); tests/step-record.test.ts holds a table of what each must cover, and checks that the imports of what
 * they declare are declared too and that the variables this code reads are inputs.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, globSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { processToolchain, resolveLake } from "../../packages/cli/src/lean/index.ts"
import { counts, mark, marksScript, newRun, noteTaken, unmark } from "./marks.mjs"

/** A record older than this is not used: whatever the inputs miss is found at the latest then. */
export const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

/** The variables that can change what a step computes. Where a step reads a variable outside this list, its `inputs` puts it
 * in `values` or throws when it is set. */
const ENVIRONMENT = /^(?:TSL_|QADI|NODE_|LEAN|LAKE|ELAN|LD_|GIT_|GO[A-Z]|UV_|Z3|LC_|LANG|TZ$|CI$)/
/** The TSL_ variables that say how the check is scheduled. Only the runner, the queue, vitest and check-step 10 read them. `TSL_TEST_COMMAND`
 * is another word for each command that a test starts (`tests/support/run-command.mjs`), and only the helper reads it, to end what is left. */
const SCHEDULING = /^TSL_(?:CHECK_(?:FRESH|JOBS|PROFILE|SLOT_HELD|STEPS_DIR|TRACKERS)|HEAVY_\w+|SLOTS|SLOT_\w+|VITEST_\w+|PARTIAL_OK|MIN_FREE_GB|LEAN_PROBE_CACHE|KNOWN_FAILURES_FILE|TEST_COMMAND)$/

/** What the `ts-lean` CLI reads of this repository whatever its arguments: its packages and the installed packages they load. */
export const TS_LEAN_FILES = Object.freeze([
  "package.json",
  "packages/*/package.json",
  "packages/*/src",
  "packages/*/node_modules",
  "node_modules/effect",
  "node_modules/typescript",
  "node_modules/.bin/tsc",
  ...["@typescript+*", "async-mutex", "effect", "fast-check", "pure-rand", "tslib", "typescript", "z3-solver"].map((name) => `node_modules/.pnpm/${name}@*`),
])
/** A Lake build of the TsLean library. */
export const TSLEAN_FILES = Object.freeze(["lakefile.toml", "lake-manifest.json", "lean-toolchain", "lean/TsLean.lean", "lean/TsLean"])
/** Paths nobody has today that Node, TypeScript or Lake look for beside the ones above. */
export const TS_LEAN_OPTIONAL = Object.freeze([
  ...["packages", "scripts", "scripts/lib", "scripts/check-steps", "fixtures"].map((dir) => `${dir}/package.json`),
  ...["packages", "scripts", "scripts/lib", "fixtures"].map((dir) => `${dir}/node_modules`),
])
export const TSLEAN_OPTIONAL = Object.freeze([
  "lakefile.lean",
  // The audit looks for a module's source in every source directory of the workspace.
  ...["TsLean", "TsLeanCorpus", "TsLeanProofs", "TsLeanProject", "lean/TsLeanProofs", "lean/TsLeanProject", "proof/TsLean", "proof/TsLeanCorpus", "proof/TsLeanProject"].flatMap((name) => [name, `${name}.lean`]),
])

const sha256 = (data) => createHash("sha256").update(data).digest("hex")

function reported(command, args, root, env) {
  const result = spawnSync(command, args, { cwd: root, env, encoding: "utf8" })
  if (result.error !== undefined || result.status !== 0 || result.stdout.trim() === "") throw new Error(`${command} ${args.join(" ")} does not answer`)
  return result.stdout.trim()
}

const hashes = new Map()
/** The hash of a program of 150 MB: 0.1 s of processor time, for each step twice. Read again when its place, size or times are others. */
function hashOfProgram(file) {
  const { dev, ino, size, mtimeNs, ctimeNs } = statSync(file, { bigint: true })
  const state = [file, dev, ino, size, mtimeNs, ctimeNs].join(" ")
  if (!hashes.has(state)) hashes.set(state, sha256(readFileSync(file)))
  return hashes.get(state)
}

/** What each tool says it is. */
const TOOLS = {
  lean: (root, env) => processToolchain(resolveLake(env), { timeoutMs: 60_000 }).version(root),
  git: (root, env) => reported("git", ["--version"], root, env),
}

/** Stands for the worktree's root in the hash of a launcher. */
const OWN_ROOT = "<the root of the worktree>"

/**
 * The content of a launcher in a `node_modules/.bin`, where pnpm writes the absolute path of the worktree: `root` is
 * replaced by OWN_ROOT, and everything else stays. Only a whole entry of an `export NODE_PATH="…:…"` line that lies below
 * `root` counts; one that leads elsewhere (another worktree, a longer name, a way out through `..`) stays as it is.
 */
function launcherContent(data, root) {
  // Latin-1 keeps every byte.
  const text = data.toString("latin1")
  if (text.includes(OWN_ROOT)) throw new Error("a launcher holds the text that stands for the root")
  const own = `${Buffer.from(root).toString("latin1")}/`
  const relocated = (entry) => (entry.startsWith(own) && path.posix.normalize(entry) === entry ? `${OWN_ROOT}/${entry.slice(own.length)}` : entry)
  return text.replace(/^( *export NODE_PATH=")([^"\n]*)("$)/gm, (_, before, entries, after) => `${before}${entries.split(":").map(relocated).join(":")}${after}`)
}

/** The content of `file`, a directory with everything below it: one row per name, in name order, pushed to `rows`. */
function describe(file, label, rows, root) {
  const stat = lstatSync(file)
  if (stat.isDirectory()) {
    rows.push([label, "directory"])
    for (const name of readdirSync(file).sort()) describe(path.join(file, name), `${label}/${name}`, rows, root)
  } else if (stat.isSymbolicLink()) {
    const target = statSync(file, { throwIfNoEntry: false })
    // A link to a directory is one place more to declare. pnpm's are known: the packages they lead to are declared.
    if (target?.isDirectory() && !label.split("/").includes("node_modules")) throw new Error(`${label} is a link to a directory`)
    rows.push([label, "link", readlinkSync(file), target?.isFile() ? sha256(readFileSync(file)) : null])
  } else if (stat.isFile()) {
    const data = readFileSync(file)
    const content = /(?:^|\/)node_modules\/\.bin\/[^/]+$/.test(label) ? launcherContent(data, root) : data
    rows.push([label, "file", (stat.mode & 0o111) !== 0, sha256(content)])
  } else throw new Error(`${label} is not a file, a directory or a link`)
}

/** The declared `inputs` of a step, evaluated. */
function declared(step, root, env) {
  const inputs = typeof step.inputs === "function" ? step.inputs({ root, env }) : step.inputs
  const { files, optional = [], tools = [], values = {}, ...unknown } = inputs
  if (Object.keys(unknown).length > 0) throw new Error(`unknown kind of input: ${Object.keys(unknown).join(", ")}`)
  if (!Array.isArray(files) || files.length === 0) throw new Error("it declares no files")
  return { files, optional, tools, values }
}

/** The hash of everything the result of `step` (`{ file, path, inputs }`) depends on. Throws when something is unknown. */
export function stepHash(step, { root, env = process.env }) {
  const { files, optional, tools, values } = declared(step, root, env)
  const rows = []
  for (const pattern of [...files].sort()) {
    const matches = globSync(pattern, { cwd: root }).sort()
    if (matches.length === 0) throw new Error(`${pattern} does not exist`)
    for (const match of matches) describe(path.resolve(root, match), match.split(path.sep).join("/"), rows, path.resolve(root))
  }
  for (const file of [...optional].sort()) {
    if (lstatSync(path.resolve(root, file), { throwIfNoEntry: false }) === undefined) rows.push([file, "absent"])
    else describe(path.resolve(root, file), file, rows, path.resolve(root))
  }
  return sha256(JSON.stringify({
    step: step.file,
    code: [...[step.path, fileURLToPath(import.meta.url)].map((file) => sha256(readFileSync(file))), marksScript()],
    node: [process.version, process.platform, process.arch, hashOfProgram(process.execPath)],
    zone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
    env: Object.entries(env).filter(([name]) => ENVIRONMENT.test(name) && !SCHEDULING.test(name)).sort(([a], [b]) => (a < b ? -1 : 1)),
    tools: tools.map((name) => {
      if (!Object.hasOwn(TOOLS, name)) throw new Error(`unknown tool ${name}`)
      return [name, TOOLS[name](root, env)]
    }),
    values,
    rows,
  }))
}

/** Why no record may be read, or `null`. Throws on a TSL_CHECK_FRESH that is neither unset nor "1". */
export function freshReason(env = process.env) {
  const fresh = env.TSL_CHECK_FRESH ?? ""
  if (fresh !== "" && fresh !== "1") throw new Error(`TSL_CHECK_FRESH must be "1" or unset, got "${fresh}"`)
  if ((env.GITHUB_ACTIONS ?? "") !== "") return "GitHub CI"
  if (env.TSL_CHECK_PROFILE === "local") return "TSL_CHECK_PROFILE=local"
  return fresh === "1" ? "TSL_CHECK_FRESH=1" : null
}

/** Where records are kept: outside every worktree. `null` on GitHub CI, and without a home directory. */
export function recordDirectory(env = process.env) {
  if ((env.GITHUB_ACTIONS ?? "") !== "") return null
  for (const [base, below] of [[env.XDG_CACHE_HOME, ""], [env.HOME, ".cache"]]) {
    if (base !== undefined && path.isAbsolute(base)) return path.join(base, below, "tslean", "check-steps")
  }
  return null
}

const checksum = (hash, step, startedAt, recordedAt) => sha256(JSON.stringify([hash, step, startedAt, recordedAt]))

/** Beside the records and not among them: older copies of this file remove only files there. */
const marksOf = (dir) => `${dir}-marks`

/** When the step was recorded green under `hash`, or `null`: no record, a damaged one, one of another step or hash, a marked one, or one out of date. */
function readRecord(dir, hash, step, now) {
  try {
    const { startedAt, recordedAt, sum } = JSON.parse(readFileSync(path.join(dir, `${hash}.json`), "utf8"))
    const age = now - Date.parse(recordedAt)
    return sum === checksum(hash, step, startedAt, recordedAt) && age >= 0 && age <= MAX_AGE_MS && counts(marksOf(dir), hash, startedAt) ? recordedAt : null
  } catch {
    return null
  }
}

/** Written beside its place and renamed, so a reader sees a whole record or none. Records out of date are dropped. */
function writeRecord(dir, hash, step, startedAt, now) {
  mkdirSync(dir, { recursive: true })
  const recordedAt = new Date(now).toISOString()
  const temporary = path.join(dir, `${hash}.${process.pid}.tmp`)
  writeFileSync(temporary, `${JSON.stringify({ step, startedAt, recordedAt, sum: checksum(hash, step, startedAt, recordedAt) })}\n`)
  // Times of files are compared with that of the file just written, not with the clock of this process: under another date each record would drop all others.
  const written = statSync(temporary).mtimeMs
  renameSync(temporary, path.join(dir, `${hash}.json`))
  for (const name of readdirSync(dir)) {
    const stat = statSync(path.join(dir, name), { throwIfNoEntry: false })
    if (stat !== undefined && written - stat.mtimeMs > MAX_AGE_MS) rmSync(path.join(dir, name), { force: true })
  }
}

/** Does a green record answer for the step on this tree? Nothing is run or marked. An input that cannot be read has no answer. */
export function hasRecord(step, { root, env = process.env, now = Date.now }) {
  const dir = recordDirectory(env)
  if (dir === null || step.inputs === undefined) return false
  try {
    return readRecord(dir, stepHash(step, { root, env }), step.file, now()) !== null
  } catch {
    return false
  }
}

/**
 * Looks `step` up before it runs. Returns `reused` (`{ hash, recordedAt }`, or `null`: run it), `note` (why the step has no
 * hash, or `null`) and `settle(green)`, to call with the outcome of the run. `settle` records a green result only when the
 * inputs still have the hash they had before the run. A step that is not reused has a mark before it runs (`marks.mjs`), so after every
 * other end, also that of the process, no record of the same inputs counts. `read: false` never reuses. The caller that has decided it once for
 * a whole check gives it: the environment may be another one since.
 */
export function openRecord(step, { root, env = process.env, read = freshReason(env) === null, now = Date.now }) {
  const none = { reused: null, note: null, settle() {} }
  if (step.inputs === undefined) return none
  const dir = recordDirectory(env)
  if (dir === null) return none
  let hash
  try {
    hash = stepHash(step, { root, env })
  } catch (error) {
    return { ...none, note: error.message }
  }
  const file = path.join(dir, `${hash}.json`)
  const recordedAt = read ? readRecord(dir, hash, step.file, now()) : null
  if (recordedAt !== null) {
    noteTaken("steps")
    return { ...none, reused: { hash, recordedAt } }
  }
  const run = newRun()
  const startedAt = now()
  const marked = () => {
    try {
      mark(marksOf(dir), hash, run, now())
    } catch (error) {
      // Where nothing can be written nothing is recorded either. But a record that is there would stay green.
      if (existsSync(file)) throw error
    }
  }
  marked()
  return {
    reused: null,
    note: null,
    settle(green) {
      if (!green) return marked()
      try {
        if (stepHash(step, { root, env }) !== hash) return
        writeRecord(dir, hash, step.file, startedAt, now())
        unmark(marksOf(dir), hash, run)
      } catch {
        // an input that went away, or a directory that cannot be written: nothing is recorded
      }
    },
  }
}
