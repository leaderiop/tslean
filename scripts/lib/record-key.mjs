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
import { readdirSync, readFileSync, readlinkSync, realpathSync, statSync } from "node:fs"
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

/** Variables that name the calling session. Every other variable counts, also one nobody thought of. */
export const SESSION_ENV = /^(?:_|OLDPWD|SHLVL|AI_AGENT|CLAUDECODE|CLAUDE_\w+|HC_\w+|GPG_TTY|LS_COLORS|DBUS_SESSION_BUS_ADDRESS|XDG_RUNTIME_DIR|XDG_SESSION_\w+|SSH_\w+|INVOCATION_ID|MOTD_SHOWN)$/

/**
 * The word by which `tests/support/run-command.mjs` finds what a killed command had started: another one for each command, and only the
 * helper reads it. No part of `SESSION_ENV`, because a test run without it would leave processes behind.
 */
const TEST_COMMAND = "TSL_TEST_COMMAND"

/** The variables of `env` a key holds, the same text in every worktree. */
export function environment(root, env) {
  return Object.entries(env)
    .filter(([name, value]) => value !== undefined && name !== TEST_COMMAND && !SESSION_ENV.test(name))
    .map(([name, value]) => [name, (name === "PATH" ? [...new Set(value.split(":"))].join(":") : value).replaceAll(root, "<root>")])
    .sort(([a], [b]) => (a < b ? -1 : 1))
}
