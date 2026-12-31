/**
 * What the key of every recorded test result holds beside the code: the environment, the installed packages, the tools and
 * the machine. One module for the whole suites (`suite-record.mjs`), the single test files (`test-record.mjs`) and the
 * compared outputs (`output-baseline.mjs`), so that an input one of them learns of counts for all. The two kinds
 * of records have the text of this file in their keys.
 *
 * What cannot be known throws `Unknown`: then there is no key, and the tests run.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readdirSync, readFileSync, readlinkSync, realpathSync, statSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { marksScript } from "./marks.mjs"
import { LeanToolchainMissing, processToolchain, resolveLake } from "../../packages/cli/src/lean/index.ts"

/** A bound on what no key can hold (the date, system libraries). */
export const MAX_AGE_MS = 3 * 24 * 3_600_000

/** Something the result could depend on is not known. */
export class Unknown extends Error {}

export const sha256 = (data) => createHash("sha256").update(data).digest("hex")

/** Where records of a kind are kept, or null when none may be read or written. */
export function recordDirectoryOf(kind, env = process.env) {
  if (env.GITHUB_ACTIONS === "true" || env.TSL_CHECK_PROFILE === "local") return null
  const xdg = env.XDG_CACHE_HOME ?? ""
  return path.join(path.isAbsolute(xdg) ? xdg : path.join(os.homedir(), ".cache"), "tslean", kind)
}

/** The output of git. The caller's GIT_* variables could name another tree. */
export function git(root, args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")))
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8", env, maxBuffer: 1 << 28 })
  if (result.error !== undefined || result.status !== 0) throw new Unknown(`git ${args[0]} failed`, { cause: result.error ?? result.stderr })
  return result.stdout
}

/** What pnpm and vitest keep about the installation and earlier runs: times and paths, no code. */
const NOT_INSTALLED_CODE = new Set([".modules.yaml", ".pnpm-workspace-state-v1.json", ".vite", ".vite-temp"])

/**
 * Is a path of the worktree, relative to it, a part of the installation, which `installedPackages` answers for? Another `node_modules` and
 * the other notes above are files like all others. Every run of vitest reads `.modules.yaml`, which has the time of the installation:
 * it stays out, so a test of its own content would not be run again.
 */
export function isInstalled(file) {
  const [, inside] = /^(?:packages\/[^/]+\/)?node_modules(?:\/(.*))?$/s.exec(file) ?? [null, null]
  if (inside === null) return false
  const parts = `node_modules/${inside ?? ""}`.split("/")
  return !parts.some((name, at) => parts[at - 1] === "node_modules" && NOT_INSTALLED_CODE.has(name) && name !== ".modules.yaml")
}

/**
 * The text of a start script of pnpm in `dir`, the same in every worktree. It names the worktree. And it names its program by one of two ways
 * to the same file, through a link or not, as the installation happened to go: here by the place of the file.
 */
function launcher(root, dir, text) {
  const place = (way, to) => {
    try {
      const file = path.relative(root, realpathSync(path.join(root, dir, to)))
      return file.startsWith("..") ? way : `<root>/${file}`
    } catch {
      return way
    }
  }
  return text.replaceAll(/\$basedir\/(\.\.\/[^"]*)/g, place).replaceAll(root, "<root>")
}

/** The content of every installed package, the same in every worktree with the same installation. */
export function installedPackages(root) {
  if (statSync(path.join(root, "node_modules", ".pnpm", "lock.yaml"), { throwIfNoEntry: false }) === undefined) throw new Unknown("no packages are installed")
  const hash = createHash("sha256")
  const walk = (dir) => {
    for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const file = path.join(dir, entry.name)
      if (path.basename(dir) === "node_modules" && NOT_INSTALLED_CODE.has(entry.name)) continue
      if (entry.isDirectory()) walk(file)
      else if (entry.isSymbolicLink()) {
        const target = readlinkSync(path.join(root, file))
        if (path.isAbsolute(target) || path.join(dir, target).startsWith("..")) throw new Unknown(`${file} links out of the worktree`)
        hash.update(`link ${file}\0${target}\0`)
      } else {
        const text = readFileSync(path.join(root, file))
        hash.update(`file ${file}\0${sha256(path.basename(dir) === ".bin" ? launcher(root, dir, text.toString("latin1")) : text)}\0`)
      }
    }
  }
  walk("node_modules")
  for (const name of readdirSync(path.join(root, "packages")).sort()) {
    const modules = path.join("packages", name, "node_modules")
    if (statSync(path.join(root, modules), { throwIfNoEntry: false }) !== undefined) walk(modules)
  }
  return hash.digest("hex")
}

/** What the tools the suites start say they are. A missing tool is a known state too: its tests fail or skip. */
export function toolVersions(root, env) {
  const ask = (command, args) => {
    const result = spawnSync(command, args, { cwd: root, encoding: "utf8", env })
    if (result.error?.code === "ENOENT") return "absent"
    if (result.error !== undefined || result.status !== 0) throw new Unknown(`${command} does not report a version`)
    return result.stdout.trim()
  }
  const compiler = () => {
    try {
      return processToolchain(resolveLake(env)).version(root)
    } catch (error) {
      if (error instanceof LeanToolchainMissing) return "absent"
      throw error
    }
  }
  return { node: ask("node", ["-p", "JSON.stringify(process.versions)"]), lean: compiler(), z3: ask("z3", ["--version"]) }
}

/**
 * The machine: its name, its kernel, its processor cores (all, and those this process may use, which what it starts inherits), its
 * time zone. Node counts a CPU quota of the control group in `availableParallelism()`: a run in a slice with a cap has other keys, and
 * finds no record of a run without one (seen with T-P6-709).
 */
export const machine = () => [os.hostname(), os.release(), os.arch(), os.cpus().length, os.availableParallelism(), Intl.DateTimeFormat().resolvedOptions().timeZone]

/** The text of this module and of the marks, for the keys. */
export const keyScript = () => sha256(sha256(readFileSync(import.meta.filename)) + marksScript())

/** Variables that name the calling session. No test alone gets them. */
export const SESSION_ENV = /^(?:_|OLDPWD|SHLVL|AI_AGENT|CLAUDECODE|CLAUDE_\w+|HC_\w+|GPG_TTY|LS_COLORS|DBUS_SESSION_BUS_ADDRESS|XDG_RUNTIME_DIR|XDG_SESSION_\w+|SSH_\w+|INVOCATION_ID|MOTD_SHOWN)$/

/** What the package managers, the heavy-run queue and the check tell their children about a run: which one it is and how it is scheduled. No test alone gets them. */
const RUN_ENV = /^(?:PWD|TMPDIR|XDG_CACHE_HOME|INIT_CWD|NODE|NODE_PATH|COLOR|NO_COLOR|FORCE_COLOR|npm_\w+|pnpm_\w+|PNPM_(?:SCRIPT_SRC_DIR|PACKAGE_NAME)|COREPACK_\w+|TSL_HEAVY_TOKEN|TSL_HEAVY_LIVE_DIR|TSL_RUN_MARK|TSL_CHECK_(?:SLOT_HELD|PROFILE|TRACKERS|FRESH)|TSL_VITEST_(?:WORKERS|SPAWN_WORKERS|ERRORS_FILE|TIMES_FILE)|TSL_TEST_MARKS|TSL_NET_STOP)$/

/** The variables that our own sources read by name; `tests/test-variables.test.ts` looks for one that is missing here. */
const OURS = new Set(`CI EL_PARSER ELAN_HOME FUZZ_STATS GITHUB_ACTIONS GITHUB_EVENT_NAME GITHUB_EVENT_PATH GITHUB_OUTPUT GITHUB_STEP_SUMMARY GIT_SSH GIT_SSH_COMMAND GOGC HAND_MUTANTS_ANSWER HAND_MUTANTS_LIMIT
MUTATION_DEMO_OUT PANIC_BY_CALLER PANIC_BY_CALLER_SPREAD PANIC_COMPARE PANIC_FIXTURES PANIC_QUERIES PANIC_REACH_DUMP PANIC_SAMPLES PANIC_SITE PANIC_SITE_ALL PANIC_STATIC
QADI_PIN QADI_ROOT QADI_SRC SOURCE_DATE_EPOCH TSL_BUILD_STORE TSL_CHECK_JOBS TSL_CHECK_STEPS_DIR TSL_GATE_STRESS_START_MS TSL_HEAVY_IDLE_WINDOW_MS TSL_HEAVY_LEFT_MS TSL_HEAVY_MAX_LOAD
TSL_HEAVY_MEMINFO TSL_HEAVY_MEMORY_LIMIT TSL_HEAVY_MEMORY_WAIT_MS TSL_HEAVY_MIN_IDLE TSL_HEAVY_NAME_HOLDERS_MS TSL_HEAVY_NO_SCOPE TSL_HEAVY_POLL_MS TSL_HEAVY_PRESSURE TSL_HEAVY_PROC
TSL_HEAVY_SETTLE_MS TSL_HEAVY_SLICE TSL_HEAVY_STAT TSL_HEAVY_YIELD_LOOK_MS TSL_HIDDEN_ARGUMENTS TSL_INSPECT_KEY TSL_INSPECT_PATH TSL_INSPECT_REPORT TSL_KNOWN_FAILURES_FILE TSL_LAKE TSL_LAKE_TIMEOUT
TSL_LEAN_PROBE TSL_LEAN_PROBE_CACHE TSL_LEDGER_MUTATE TSL_LEDGER_PUSH TSL_LEDGER_PUSH_TIMEOUT TSL_LEDGER_REMOTE TSL_LEDGER_SCOPE TSL_LOAD_FOR_TESTS TSL_MAIN_LOCK_HELD TSL_MIN_FREE_GB
TSL_MUTATION TSL_MUTATION_BASE TSL_MUTATION_PLAN TSL_MUTATION_PR_EVIDENCE TSL_MUTATION_RELEASE TSL_MUTATION_RUNNER_STATE TSL_ORACLE_BUILD_TIMEOUT TSL_PARTIAL_OK TSL_RATCHET_VITEST_STATUS
TSL_RATCHET_VITEST_TEXT TSL_RECORD_TSIR TSL_RECORD_TSIR_DIRECTORY TSL_RUNNER_ADVISORY TSL_SCALE_LOG TSL_SLOTS TSL_SLOT_DIR TSL_SLOT_WAIT_MIN TSL_STRYKER_BREAK TSL_STRYKER_CONCURRENCY
TSL_STRYKER_INCREMENTAL TSL_STRYKER_MUTATE TSL_STRYKER_PACKAGE TSL_STRYKER_PHASE TSL_STRYKER_PROFILE TSL_STRYKER_SKIP_FILE TSL_STRYKER_SKIP_TESTS TSL_TEST_COMMAND TSL_TEST_FRESH
TSL_TEST_MODULES TSL_TEST_TIME_REPORTS TSL_TEXT_PROGRAMS TSL_TEXT_SEED TSL_UPDATE_CATALOGUE_GOLDEN TSL_VITEST_SERIAL TSL_ZONE TUPLES_DUMP WIDE_N XDG_STATE_HOME`.split(/\s+/))

/** Does a test get the variable `name`, and its key hold it? Of the shell what every program reads, what nvm and Node read, and `OURS`. */
export const isGiven = (name) => /^(?:HOME|USER|LOGNAME|LANG|LC_\w+|TZ|SHELL|TERM|PATH|NVM_(?:DIR|BIN|INC|CD_FLAGS)|NODE_(?:OPTIONS|ENV|COMPILE_CACHE|DISABLE_COMPILE_CACHE|EXTRA_CA_CERTS))$/.test(name) || OURS.has(name)

/** Has a list a word about the variable? In vitest a test sees also those of the session and the run, and those of the two runners. */
export const isKnown = (name) => isGiven(name) || SESSION_ENV.test(name) || RUN_ENV.test(name) || /^(?:VITEST|__?STRYKER|STRYKER)/.test(name)

/** The folders `npx`, `npm` and `pnpm` put before a PATH. */
const ADDED_TO_PATH = /(?:^|\/)(?:node_modules\/\.bin|node-gyp-bin)\/?$/

/** The folder of the guard that a session puts before the PATH, for `rm`. A run keeps it, for it is a guard, and another session has another name for it. */
const GUARD = /\/\.claude\/rm-guard\/[^/]+$/
/** That folder when the entry `dir` of a PATH names it, however it is written, or null. */
function guardOf(dir) {
  const folder = path.normalize(dir).replace(/(?<=.)\/$/, "")
  return GUARD.test(folder) ? folder : null
}

/**
 * What a key holds of that folder: not its name, and all that is in it once it has a program, since that stands before every other program of its name. Where a file names the folder, the name is left out too.
 * Without one nothing in it can be started, and its other files are notes of the session.
 */
function guardIn(dir) {
  const files = existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => !entry.isDirectory()).map((entry) => path.join(entry.parentPath, entry.name)).sort() : []
  const isProgram = (file) => path.dirname(file) === dir && (statSync(file, { throwIfNoEntry: false })?.mode ?? 0) & 0o111
  if (!files.some(isProgram)) return "<guard without a program>"
  return `<guard ${sha256(JSON.stringify(files.map((file) => [path.relative(dir, file), statSync(file, { throwIfNoEntry: false })?.mode ?? null, existsSync(file) ? sha256(readFileSync(file, "latin1").replaceAll(path.basename(dir), "<session>")) : null])))}>`
}

/** The programs outside the worktree that tests start. A folder of the PATH with none of them is no matter of a test. */
const PROGRAMS = ["bash", "busctl", "bwrap", "cc", "corepack", "elan", "git", "lake", "lean", "node", "npm", "npx", "pnpm", "ps", "python3", "sh", "strace", "systemctl", "systemd-run", "tar", "z3"]

/** Of a PATH what a test alone gets: each folder once, where it stands first. A shell can have more of them than another. */
export const pathOfTests = (value) =>
  [...new Set(value.split(":"))].filter((dir) => !ADDED_TO_PATH.test(dir) && (guardOf(dir) !== null || PROGRAMS.some((name) => existsSync(path.join(dir, name))))).join(":")

/**
 * The word by which `tests/support/run-command.mjs` finds what a killed command had started: another one for each command, and only the
 * helper reads it. No part of `SESSION_ENV`, because a test run without it would leave processes behind.
 */
const TEST_COMMAND = "TSL_TEST_COMMAND"

/** The variables of `env` a key holds, the same text in every worktree. */
export function environment(root, env) {
  return Object.entries(env)
    .filter(([name, value]) => value !== undefined && name !== TEST_COMMAND && !SESSION_ENV.test(name))
    .map(([name, value]) => [name, (name === "PATH" ? [...new Set(value.split(":"))].map((dir) => (guardOf(dir) === null ? dir : guardIn(guardOf(dir)))).join(":") : value).replaceAll(root, "<root>")])
    .sort(([a], [b]) => (a < b ? -1 : 1))
}
