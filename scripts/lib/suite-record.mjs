/**
 * The recorded results of whole package suites (T-P6-116). Written and read only by `scripts/heavy.mjs --kind suite`;
 * a full check, `ts-lean verify`, the audit, the oracle and every check-step never read them.
 *
 * A record answers for a later run only when everything the suite could depend on is the same. `suiteKey` hashes it:
 * the command, the committed files, the installed packages, the versions of the tools and the environment. When a part
 * is not known, there is no key, and the suite runs. So there is no key for:
 *
 * - a command that is not exactly `npx vitest run packages/<pkg>…` at the root of the worktree, or one part of the front suite (T-P6-376: the
 *   command then ends in the argument of the part, so each part has a record of its own and none answers for the whole suite);
 * - a worktree with a modified, untracked or unusual ignored file;
 * - `TSL_LAKE` (a compiler of unknown content), GitHub Actions, `TSL_CHECK_PROFILE=local`.
 *
 * The `.md` and `.json` files of `.plan/` and `.tasks/` are left out: no package suite reads them (tests/suite-record.test.ts checks the sources). The
 * suites under `tests/` do read them, which is one reason why only package suites have a record. Not in the key, because
 * the suites bring it up to date themselves: `.lake/build`, which Lake rebuilds from the committed sources.
 *
 * A red run replaces the green record of its key and is never reused. A record is dropped after `MAX_AGE_MS`, a bound on
 * what no key can hold (the date, system libraries). Deleting the directory (`${XDG_CACHE_HOME:-~/.cache}/tslean/suite-record`)
 * is always safe. The checksum finds a damaged or edited record; it is no defence against a forger.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { PARTS, partArgument, SPLIT_PACKAGE } from "./stress-lane.mjs"
import { LeanToolchainMissing, processToolchain, resolveLake } from "../../packages/cli/src/lean/index.ts"

export const MAX_AGE_MS = 3 * 24 * 3_600_000

/** Something the result could depend on is not known. */
class Unknown extends Error {}

const sha256 = (data) => createHash("sha256").update(data).digest("hex")

/** Where records are kept, or null when none may be read or written. */
export function recordDirectory(env = process.env) {
  if (env.GITHUB_ACTIONS === "true" || env.TSL_CHECK_PROFILE === "local") return null
  const xdg = env.XDG_CACHE_HOME ?? ""
  return path.join(path.isAbsolute(xdg) ? xdg : path.join(os.homedir(), ".cache"), "tslean", "suite-record")
}

/** Is this command a whole package suite, or one part of the front suite, and nothing else? Every other command always runs, without a record. */
export function isPackageSuite(command) {
  const [npx, vitest, run, ...rest] = command
  if (npx !== "npx" || vitest !== "vitest" || run !== "run") return false
  if (PARTS.some((part) => rest.at(-1) === partArgument(part))) return rest.length === 2 && rest[0].replace(/\/$/, "") === SPLIT_PACKAGE
  return rest.length > 0 && rest.every((filter) => /^packages\/[a-z][a-z0-9-]*\/?$/.test(filter))
}

/** The output of git. The caller's GIT_* variables could name another tree. */
function git(root, args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")))
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8", env, maxBuffer: 1 << 28 })
  if (result.error !== undefined || result.status !== 0) throw new Unknown(`git ${args[0]} failed`)
  return result.stdout
}

/** The documents of the plan. A program there would count: the seam gate, a test of packages/cli, scans every one of the repository. */
const NOT_AN_INPUT = /^\.(?:plan|tasks)\/.*\.(?:md|json)$/
/** Ignored files that are installed packages (hashed apart), build products or scratch. */
const KNOWN_IGNORED = /^(?:(?:packages\/[^/]+\/)?node_modules|\.lake\/build|\.tmp|\.reports\/(?:bdd\/out|bdd\/gen|tmp|tsl\/mutation))\/$/

/**
 * The committed files that count, `{ hash, files }`. Unknown when the worktree holds anything else. Every file is read:
 * `git status` trusts sizes and times, and an index can be told to hide an edit.
 */
function committedTree(root) {
  const status = git(root, ["status", "--porcelain", "-z", "--no-renames", "--untracked-files=all", "--ignored=matching"])
  for (const entry of status.split("\0")) {
    const file = entry.slice(3)
    if (entry === "" || NOT_AN_INPUT.test(file) || (entry.startsWith("!! ") && KNOWN_IGNORED.test(file))) continue
    throw new Unknown(`the worktree is not clean: ${file}`)
  }
  const files = []
  const hash = createHash("sha256")
  for (const entry of git(root, ["ls-tree", "-r", "-z", "HEAD"]).split("\0")) {
    const [, mode, id, file] = /^(\d+) \w+ (\w+)\t(.*)$/s.exec(entry) ?? []
    if (file === undefined || NOT_AN_INPUT.test(file)) continue
    const place = path.join(root, file)
    const stat = lstatSync(place)
    const link = stat.isSymbolicLink()
    const content = link ? Buffer.from(readlinkSync(place)) : readFileSync(place)
    const found = createHash(id.length === 40 ? "sha1" : "sha256").update(`blob ${content.length}\0`).update(content).digest("hex")
    if (found !== id || mode !== (link ? "120000" : stat.mode & 0o100 ? "100755" : "100644")) throw new Unknown(`the worktree is not clean: ${file}`)
    files.push(file)
    hash.update(`${entry}\0`)
  }
  return { hash: hash.digest("hex"), files }
}

/** What pnpm and vitest keep about the installation and earlier runs: times and paths, no code. */
const NOT_INSTALLED_CODE = new Set([".modules.yaml", ".pnpm-workspace-state-v1.json", ".vite", ".vite-temp"])

/** The content of every installed package, the same in every worktree with the same installation. Also in the keys of `output-baseline.mjs`. */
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
        // The start scripts of pnpm name the worktree.
        const text = readFileSync(path.join(root, file))
        hash.update(`file ${file}\0${sha256(path.basename(dir) === ".bin" ? text.toString("latin1").replaceAll(root, "<root>") : text)}\0`)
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
function toolVersions(root, env) {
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

/** Variables that name the calling session. Every other variable counts, also one nobody thought of. */
const SESSION_ENV = /^(?:_|OLDPWD|SHLVL|AI_AGENT|CLAUDECODE|CLAUDE_\w+|HC_\w+|GPG_TTY|LS_COLORS|DBUS_SESSION_BUS_ADDRESS|XDG_RUNTIME_DIR|XDG_SESSION_\w+|SSH_\w+|MOTD_SHOWN)$/

function environment(root, env) {
  return Object.entries(env)
    .filter(([name, value]) => value !== undefined && !SESSION_ENV.test(name))
    .map(([name, value]) => [name, (name === "PATH" ? [...new Set(value.split(":"))].join(":") : value).replaceAll(root, "<root>")])
    .sort(([a], [b]) => (a < b ? -1 : 1))
}

/**
 * The key of a suite run in `cwd`: `{ key, root, tree, tools, files }`, or `{ unknown }` with the reason why the suite
 * has to run and gets no record.
 */
export function suiteKey(command, cwd = process.cwd(), env = process.env) {
  try {
    if (!isPackageSuite(command)) throw new Unknown("only `npx vitest run packages/<pkg>` has a record")
    if (env.TSL_LAKE) throw new Unknown("TSL_LAKE names another lake")
    const root = realpathSync(cwd)
    if (git(root, ["rev-parse", "--show-toplevel"]).trimEnd() !== root) throw new Unknown("not started at the root of a worktree")
    const { hash: tree, files } = committedTree(root)
    const tools = toolVersions(root, env)
    const key = sha256(JSON.stringify({
      script: sha256(readFileSync(import.meta.filename)),
      command,
      tree,
      installed: installedPackages(root),
      tools,
      machine: [os.hostname(), os.release(), os.arch(), Intl.DateTimeFormat().resolvedOptions().timeZone],
      env: environment(root, env),
    }))
    return { key, root, tree, tools, files }
  } catch (error) {
    // A file that cannot be read is unknown too.
    return { unknown: error.message }
  }
}

/**
 * Did the worktree stay as it was since `startedAt` (`before` is its key at that time)? The key alone does not see an edit
 * that was taken back during the run; the change time of the file does.
 */
export function unchangedSince(before, startedAt, command, env = process.env) {
  const after = suiteKey(command, before.root, env)
  if (after.key !== before.key) return false
  // A file system stamps with the time of the last clock tick, a few ms ago.
  return before.files.every((file) => lstatSync(path.join(before.root, file)).ctimeMs < startedAt - 20)
}

/** The summary lines of vitest, `{ files, tests }`, or null when the output does not end in one of a green run. */
export function greenCounts(output) {
  const text = output.replace(/\u001b\[[\d;]*m/g, "")
  const line = (name) => text.match(new RegExp(`^ *${name} +(\\d+ passed.*\\(\\d+\\))$`, "gm"))?.at(-1)?.trim().slice(name.length).trim()
  const files = line("Test Files")
  const tests = line("Tests")
  return files === undefined || tests === undefined || /failed/.test(files + tests) ? null : { files, tests }
}

const checksum = ({ sum, ...rest }) => sha256(JSON.stringify(rest))

/** The green record of `key`, or null: none, a red one, an old one, or a file that is not exactly what was written. */
export function readRecord(dir, key, now = Date.now()) {
  try {
    const record = JSON.parse(readFileSync(path.join(dir, `${key}.json`), "utf8"))
    const age = now - record.endedAt
    return record.key === key && record.sum === checksum(record) && record.exitCode === 0 && age >= 0 && age <= MAX_AGE_MS ? record : null
  } catch {
    return null
  }
}

/** Keeps the result of a run, green or red, in place of an earlier one. Records past their age are dropped. */
export function writeRecord(dir, record) {
  mkdirSync(dir, { recursive: true })
  const temporary = path.join(dir, `.${record.key}.${process.pid}`)
  writeFileSync(temporary, JSON.stringify({ ...record, sum: checksum(record) }))
  renameSync(temporary, path.join(dir, `${record.key}.json`))
  for (const name of readdirSync(dir)) {
    const stat = statSync(path.join(dir, name), { throwIfNoEntry: false })
    if (stat !== undefined && Date.now() - stat.mtimeMs > MAX_AGE_MS) rmSync(path.join(dir, name), { force: true })
  }
}

/** One line for the log and the handoff. */
export function describeRecord(record) {
  return `${record.command.join(" ")} → exit ${record.exitCode}, ${record.tests}, files ${record.files}; record ${record.key.slice(0, 16)}, tree ${record.tree.slice(0, 16)}, ${Math.round((record.endedAt - record.startedAt) / 1000)} s, ended ${new Date(record.endedAt).toISOString()} in ${record.root}`
}
