/**
 * Removes the compiled files of modules that no build of this check has made from the sources as they are (T-P6-713).
 *
 * Lake makes again only what a target needs. What nobody asks for stays in `.lake/build` as an earlier commit left it: `TsLean.Tests` when step 51 is
 * reused, and a module whose source is gone. `ts-lean verify` marks every compiled file it finds there (packages/cli/src/lean/compiled.ts), so a test that
 * starts it had read a build that is not of the sources, and its green run left no record (`builtFromSources` in test-record.mjs).
 *
 * To remove such a file costs nothing: Lake would make it again before it uses it. To build it costs minutes, for something that no test uses.
 *
 * It removes only under the lock on the worktree that every build takes (`flock` on the folder, packages/cli/src/lean/adapter.ts), so no build runs meanwhile;
 * only after Lake has answered, and only what that answer calls out of date, what imports it, and what has no source; and only in folders that are really
 * those of this worktree, not behind a link. In every other case it throws and has removed nothing.
 */
import { spawnSync } from "node:child_process"
import { globSync, readFileSync, readdirSync, realpathSync, rmSync } from "node:fs"
import path from "node:path"
import { processToolchain, readLakefile, resolveLake } from "../../packages/cli/src/lean/index.ts"
import { leanRunText } from "./lean-run.mjs"

/** Where the compiled files of a module lie. */
const BUILT = [".lake/build/lib/lean", ".lake/build/ir"]
/** What Lake ends with, and says below the name of a module, when it would build and may not. */
const OUT_OF_DATE = { exit: 3, line: "error: target is out-of-date and needs to be rebuilt" }
/** What `flock` ends with when it did not get the lock in time. */
const HELD = 75

const nameOf = (module) => module.replaceAll("/", ".")

/** The modules with a compiled file, as paths without an ending. */
export const compiledModules = (root) =>
  [...new Set(BUILT.flatMap((dir) => globSync("**/*", { cwd: path.join(root, dir), withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => path.relative(path.join(root, dir), path.join(entry.parentPath, entry.name.split(".")[0])))))].sort()

const orNull = (read) => {
  try {
    return read()
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return null
    throw error
  }
}

function sourceOf(root, folders, module) {
  for (const dir of folders) {
    const text = orNull(() => readFileSync(path.join(root, dir, `${module}.lean`), "utf8"))
    if (text !== null) return text
  }
  return null
}

/** The folder `relative` of the worktree, or null when there is none. Throws when it is another folder than its path says: what is behind a link is not ours. */
function ownFolder(root, relative) {
  const folder = path.join(realpathSync(root), relative)
  const real = orNull(() => realpathSync(folder))
  if (real !== null && real !== folder) throw new Error(`${folder} leads to ${real}: nothing is removed there`)
  return real
}

/** The compiled files of a module. */
const filesOf = (root, module) => BUILT.flatMap((dir) => {
  const folder = ownFolder(root, path.join(dir, path.dirname(module)))
  return folder === null ? [] : readdirSync(folder).filter((name) => name.startsWith(`${path.basename(module)}.`)).map((name) => path.join(folder, name))
})

/** `old`, and every module of `sources` that imports one of them, directly or not. */
function withImporters(old, sources) {
  const all = new Set(old)
  for (let size = -1; size !== all.size; ) {
    size = all.size
    for (const [module, text] of sources) if ([...text.matchAll(/\bimport\s+(?:all\s+)?([^\s]+)/g)].some(([, to]) => all.has(to.replaceAll(/[«»]/g, "").replaceAll(".", "/")))) all.add(module)
  }
  return all
}

/** The modules that Lake calls out of date. Throws when it says anything else: that is no word about a compiled file. The warnings and notes in the answer are
 * no such thing: Lake gives those of the modules that are up to date again. */
function outOfDate(run) {
  const named = run.lines.flatMap((line, i) => (line.startsWith("✖") ? [[/^✖ \[\d+\/\d+\] \w+ (\S+)$/.exec(line)?.[1], run.lines[i + 1]]] : []))
  if (run.exit !== OUT_OF_DATE.exit || run.diagnostics.some(({ severity }) => severity === "error") || named.length === 0 || named.some(([name, below]) => name === undefined || below !== OUT_OF_DATE.line))
    throw new Error(`Lake does not say which modules are out of date (exit ${run.exit}); nothing is removed:\n${leanRunText(run)}`)
  return named.map(([name]) => name.replaceAll(/[«»]/g, "").replaceAll(".", "/"))
}

/**
 * Removes them and gives the names of the modules, sorted. `lean` is a `LeanToolchain`. The caller holds the lock. Lake names only the first modules that it
 * would have to build, so what imports them goes too, and it is asked again until it would build nothing.
 */
export function removeUnderLock(root, lean) {
  for (const dir of BUILT) ownFolder(root, dir)
  const folders = readLakefile(root).srcDirs
  const removed = new Set()
  const drop = (modules) => {
    // Every folder is looked at before the first file goes.
    const files = modules.flatMap((module) => filesOf(root, module))
    for (const file of files) rmSync(file, { recursive: true, force: true })
    for (const module of modules) removed.add(nameOf(module))
  }
  for (;;) {
    const sources = new Map(compiledModules(root).map((module) => [module, sourceOf(root, folders, module)]))
    if (sources.size === 0) break
    const gone = [...sources].filter(([, text]) => text === null).map(([module]) => module)
    for (const module of gone) sources.delete(module)
    if (sources.size === 0) throw new Error(`no compiled module has a source in the folders that ${path.join(root, "lakefile.toml")} names (${folders.join(", ")}): is it right? Nothing is removed`)
    // The option goes before the targets: Lake then only says whether it would have to build.
    const run = lean.build(root, ["--no-build", ...[...sources.keys()].map((module) => `+${nameOf(module)}`)])
    const old = run.exit === 0 ? [] : [...withImporters(outOfDate(run), sources)].filter((module) => sources.has(module))
    if (run.exit !== 0 && old.length === 0) throw new Error(`Lake would build something, and names no module with a compiled file; nothing is removed:\n${leanRunText(run)}`)
    drop([...gone, ...old])
    if (run.exit === 0) break
  }
  return [...removed].sort()
}

/** {@link removeUnderLock} in a process that holds the lock. It waits for a build that runs, up to `waitSeconds`; without the lock it throws. */
export function removeOldCompiled(root, { waitSeconds = 1200 } = {}) {
  const { status, stdout, stderr, error } = spawnSync("flock", ["--timeout", String(waitSeconds), "--conflict-exit-code", String(HELD), "--no-fork", ".", process.execPath, import.meta.filename], { cwd: root, encoding: "utf8", maxBuffer: 2 ** 28 })
  if (error !== undefined) throw new Error(`nothing is removed: the lock on ${root} cannot be taken (${error.message})`)
  if (status === HELD) throw new Error(`nothing is removed: another build has held the lock on ${root} for ${waitSeconds} s`)
  if (status !== 0) throw new Error(`${stderr.trim()}\n(exit ${status})`)
  return JSON.parse(stdout)
}

if (import.meta.main) {
  try {
    process.stdout.write(JSON.stringify(removeUnderLock(process.cwd(), processToolchain(resolveLake()))))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
