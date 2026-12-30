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
 * A red run replaces the green record of its key and is never reused. A run that ends without a result leaves its mark (`marks.mjs`), and the
 * record does not count. A record is dropped after `MAX_AGE_MS`, a bound on
 * what no key can hold (the date, system libraries). Deleting the directory (`${XDG_CACHE_HOME:-~/.cache}/tslean/suite-record`)
 * is always safe. The checksum finds a damaged or edited record; it is no defence against a forger.
 */
import { createHash } from "node:crypto"
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import { environment, git, installedPackages, isKnown, keyScript, machine, MAX_AGE_MS, recordDirectoryOf, sha256, toolVersions, Unknown } from "./record-key.mjs"
import { counts as isCurrent, mark, unmark } from "./marks.mjs"
import { PARTS, partArgument, SPLIT_PACKAGE } from "./stress-lane.mjs"

export { MAX_AGE_MS }

/** Where records are kept, or null when none may be read or written. */
export const recordDirectory = (env = process.env) => recordDirectoryOf("suite-record", env)

/** Is this command a whole package suite, `features/`, or one part of the front suite, and nothing else? Every other command always runs, without a record. */
export function isPackageSuite(command) {
  const [npx, vitest, run, ...rest] = command
  if (npx !== "npx" || vitest !== "vitest" || run !== "run") return false
  if (PARTS.some((part) => rest.at(-1) === partArgument(part))) return rest.length === 2 && rest[0].replace(/\/$/, "") === SPLIT_PACKAGE
  return rest.length > 0 && rest.every((filter) => /^(?:packages\/[a-z][a-z0-9-]*|features)\/?$/.test(filter))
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
      script: [sha256(readFileSync(import.meta.filename)), keyScript()],
      command,
      tree,
      installed: installedPackages(root),
      tools,
      machine: machine(),
      // The setup of vitest (`test-variables.mjs`) takes every other variable from the tests.
      env: environment(root, Object.fromEntries(Object.entries(env).filter(([name]) => isKnown(name)))),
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

/** Beside the records and not among them: older copies of this file remove only files there. */
export const marksOf = (dir) => `${dir}-marks`

/** Says before the suite of `key` runs that no record of it counts until it is green. Throws when it cannot and there is one. */
export function markSuite(dir, key, run) {
  try {
    mark(marksOf(dir), key, run)
  } catch (error) {
    if (existsSync(path.join(dir, `${key}.json`))) throw error
  }
}

export const unmarkSuite = (dir, key, run) => unmark(marksOf(dir), key, run)

/**
 * The green records of suites on the committed files of `root`, whatever their command: `[{ key, folders }]`. They say of the same test files
 * that they are green, so a run that does these again marks them too (`test-reuse.mjs`). None in a worktree that is not clean.
 */
export function greenSuites(dir, root) {
  const records = dir === null || !existsSync(dir) ? [] : readdirSync(dir).flatMap((name) => (name.endsWith(".json") ? [readRecord(dir, name.slice(0, -5))] : [])).filter((record) => record !== null)
  if (records.length === 0) return []
  let tree
  try {
    tree = committedTree(realpathSync(root)).hash
  } catch {
    return []
  }
  return records.filter((record) => record.tree === tree).map(({ key, command }) => ({ key, folders: command.slice(3).filter((word) => !word.startsWith("-")).map((word) => `${word.replace(/\/$/, "")}/`) }))
}

/** The green record of `key`, or null: none, a red one, a marked one, an old one, or a file that is not exactly what was written. */
export function readRecord(dir, key, now = Date.now()) {
  try {
    const record = JSON.parse(readFileSync(path.join(dir, `${key}.json`), "utf8"))
    const age = now - record.endedAt
    return record.key === key && record.sum === checksum(record) && record.exitCode === 0 && age >= 0 && age <= MAX_AGE_MS && isCurrent(marksOf(dir), key, record.startedAt) ? record : null
  } catch {
    return null
  }
}

/** Keeps the result of a run, green or red, in place of an earlier one. Records past their age are dropped. */
export function writeRecord(dir, record) {
  mkdirSync(dir, { recursive: true })
  const temporary = path.join(dir, `.${record.key}.${process.pid}`)
  writeFileSync(temporary, JSON.stringify({ ...record, sum: checksum(record) }))
  // Times of files are compared with that of the file just written, not with the clock of this process: a recorded test has another date.
  const now = statSync(temporary).mtimeMs
  renameSync(temporary, path.join(dir, `${record.key}.json`))
  for (const name of readdirSync(dir)) {
    const stat = statSync(path.join(dir, name), { throwIfNoEntry: false })
    if (stat !== undefined && now - stat.mtimeMs > MAX_AGE_MS) rmSync(path.join(dir, name), { force: true })
  }
}

/** One line for the log and the handoff. */
export function describeRecord(record) {
  return `${record.command.join(" ")} → exit ${record.exitCode}, ${record.tests}, files ${record.files}; record ${record.key.slice(0, 16)}, tree ${record.tree.slice(0, 16)}, ${Math.round((record.endedAt - record.startedAt) / 1000)} s, ended ${new Date(record.endedAt).toISOString()} in ${record.root}`
}
