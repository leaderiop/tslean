/**
 * Removes the compiled files of modules that no build of this check has made from the sources as they are (T-P6-713).
 *
 * Lake makes again only what a target needs. What nobody asks for stays in `.lake/build` as an earlier commit left it: `TsLean.Tests` when step 51 is
 * reused, and a module whose source is gone. `ts-lean verify` marks every compiled file it finds there (packages/cli/src/lean/compiled.ts), so a test that
 * starts it had read a build that is not of the sources, and its green run left no record (`builtFromSources` in test-record.mjs).
 *
 * To remove such a file costs nothing: Lake would make it again before it uses it. To build it costs minutes, for something that no test uses.
 */
import { globSync, readFileSync, readdirSync, rmSync } from "node:fs"
import path from "node:path"
import { leanRunText } from "./lean-run.mjs"

/** Where the compiled files of a module lie, and where its source can be. */
const BUILT = [".lake/build/lib/lean", ".lake/build/ir"]
const SOURCES = ["lean", "proof"]

const nameOf = (module) => module.replaceAll("/", ".")

/** The modules with a compiled file, as paths without an ending. */
export const compiledModules = (root) =>
  [...new Set(BUILT.flatMap((dir) => globSync("**/*", { cwd: path.join(root, dir), withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => path.relative(path.join(root, dir), path.join(entry.parentPath, entry.name.split(".")[0])))))].sort()

function sourceOf(root, module) {
  for (const dir of SOURCES) {
    try {
      return readFileSync(path.join(root, dir, `${module}.lean`), "utf8")
    } catch (error) {
      if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error
    }
  }
  return null
}

function remove(root, module) {
  for (const dir of BUILT) {
    const folder = path.join(root, dir, path.dirname(module))
    const start = `${path.basename(module)}.`
    let names = []
    try {
      names = readdirSync(folder)
    } catch (error) {
      if (error.code !== "ENOENT") throw error
    }
    for (const name of names) if (name.startsWith(start)) rmSync(path.join(folder, name), { recursive: true, force: true })
  }
}

/** `old`, and every module of `sources` that imports one of them, directly or not. */
function withImporters(old, sources) {
  const all = new Set(old)
  for (let size = -1; size !== all.size; ) {
    size = all.size
    for (const [module, text] of sources) if ([...text.matchAll(/\bimport\s+(?:all\s+)?([^\s]+)/g)].some(([, to]) => all.has(to.replaceAll(/[«»]/g, "").replaceAll(".", "/")))) all.add(module)
  }
  return all
}

/**
 * Removes them and gives the names of the modules, sorted. `lean` is a `LeanToolchain`. Lake says which modules it would have to build; it names only the
 * first ones, so what imports them goes too, and it is asked again until it would build nothing. Throws when Lake is not content and names none of them.
 */
export function removeOldCompiled(root, lean) {
  const removed = new Set()
  const drop = (modules) => {
    for (const module of modules) {
      remove(root, module)
      removed.add(nameOf(module))
    }
  }
  for (;;) {
    const sources = new Map(compiledModules(root).map((module) => [module, sourceOf(root, module)]))
    const gone = [...sources].filter(([, text]) => text === null).map(([module]) => module)
    drop(gone)
    for (const module of gone) sources.delete(module)
    if (sources.size === 0) break
    // The option goes before the targets: Lake then only says whether it would have to build.
    const run = lean.build(root, ["--no-build", ...[...sources.keys()].map((module) => `+${nameOf(module)}`)])
    if (run.exit === 0) break
    const text = leanRunText(run)
    const named = new Set([...text.matchAll(/^✖ \[\d+\/\d+\] \w+ ([^\s:]+)/gm)].map(([, name]) => name.replaceAll(/[«»]/g, "").replaceAll(".", "/")))
    const old = [...withImporters(named, sources)].filter((module) => sources.has(module))
    if (old.length === 0) throw new Error(`Lake would build something, and names no module with a compiled file (exit ${run.exit}):\n${text}`)
    drop(old)
  }
  return [...removed].sort()
}
