/**
 * Translates the modules that many test files import to JavaScript, once for the runs of one check (T-P6-479). A test file that runs alone
 * (test-record.mjs) takes them from there; it cost each of them a second and more to do it again.
 *
 * A cache can hide a fault in two ways, and has an answer for both:
 *
 * - **A wrong entry.** Vitest names an entry by the path and the text of the module and by its own settings, not by the tsconfig.json, the
 *   `exports` of a package or a new file that wins an import. So a cache lives for one check, whose files stay as they are, in a folder of its own that
 *   is read-only once it is made. `intact` says at the end whether it is as it was made; a file that changed since then, also one that was
 *   put back, or that was there only while the modules were made, sends each test file that reads it back to a run without the cache (`measure`).
 * - **A missing input.** A run that takes a module from here does not look at what its translation depends on. One process under the tracer makes all of
 *   them, so its looks are known: they go on the list of each run that took one. That is more than the run needs, never less.
 *   A module that was not foreseen, and the test file itself, the run translates as before, and looks itself.
 */
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { sha256 } from "./record-key.mjs"
import { changedDuring, gitFoldersOf, MEASURE, readLog, removeRun, runAlone, staticImports, toolFolders } from "./test-record.mjs"

/** A module that fewer test files import is not worth a place: making it costs as much as it saves. */
const SHARED_BY = 3

/**
 * The modules that at least {@link SHARED_BY} of `files` can reach by imports. The looks at these modules are left out of `looks` below: the list of each test file
 * has those it can reach. That holds as long as `staticImports` sees every import between them; it does not see `import(/* why *\/ "./x.ts")`.
 */
export function sharedBy(tree, files, least = SHARED_BY) {
  const uses = new Map()
  const known = new Map()
  for (const file of files) for (const module of staticImports(tree, file, known)) uses.set(module, (uses.get(module) ?? 0) + 1)
  return [...uses].filter(([module, count]) => count >= least && /\.[cm]?tsx?$/.test(module) && !module.endsWith(".d.ts")).map(([module]) => module).sort()
}

/** With the times of change: an entry that was another one for a moment is not intact. */
const stateOf = (dir) => sha256(readdirSync(dir).sort().map((name) => `${name} ${statSync(path.join(dir, name)).ctimeMs} ${sha256(readFileSync(path.join(dir, name)))}`).join("\n"))

/** `{ folder, files, looks, lists, changed, intact, remove }`, or `{ none }` with the reason when they cannot be made. The folder is under TMPDIR (`withScratch`).
 * `changed(tree, read)`: a path these were made from that is not as it was, for a run that looked at `read`; else undefined.
 *
 * @param {{ root: string, modules: readonly string[], settings: object, tracer: string | null, env?: NodeJS.ProcessEnv, signal?: AbortSignal }} run */
export async function prepareModules({ root, modules, settings, tracer, env = process.env, signal }) {
  const folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), `${MEASURE}${process.pid}-modules-`)))
  const entries = path.join(folder, "entries")
  const remove = () => removeRun(folder)
  try {
    mkdirSync(entries)
    const list = path.join(folder, "files.json")
    writeFileSync(list, JSON.stringify(modules.map((file) => path.join(root, file))))
    const run = await runAlone({ root, file: list, settings, env, tracer, signal, modules: folder, program: "shared-modules-run.mjs" })
    const log = run.ended === 0 && run.spent === null ? readLog(run.log, { root, own: [run.own, folder], gitFolders: gitFoldersOf(root), tools: toolFolders(env) }) : { none: `the run that makes them ended with ${run.ended}: ${run.output.slice(-1000)}` }
    if (log.none !== null) throw new Error(log.none)
    chmodSync(entries, 0o500)
    const made = stateOf(entries)
    const files = new Set(modules)
    const intact = () => {
      try {
        return stateOf(entries) === made
      } catch {
        return false
      }
    }
    const changed = (tree, read) => {
      const concerns = new Set(read)
      const counts = (name) => !files.has(name) || concerns.has(name)
      return changedDuring(root, tree, { ...log, looks: log.looks.filter(counts), seen: [...log.seen].filter(([name]) => counts(name)) }, run.startedAt)
    }
    return { folder, files, looks: log.looks.filter((name) => !files.has(name)), lists: log.lists, changed, ms: run.ms, count: readdirSync(entries).length, intact, remove }
  } catch (error) {
    remove()
    return { none: error.message }
  }
}
