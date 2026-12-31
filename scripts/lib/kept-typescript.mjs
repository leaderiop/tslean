/**
 * One TypeScript process for many programs, for `scripts/record-tsir.mjs` (T-P6-795). Half of a run was TypeScript, which started
 * again for each program and parsed the same libraries each time.
 *
 * What is shared is what the process has parsed. The type checker is not: it numbers its types in the order it is asked for them, so
 * each program gets a new one, and its answers do not depend on the program before it. This is what the tests of the front end do
 * (`packages/front/test/support/kept-checker.ts`, which also counts for them and follows the mutants).
 *
 * A process serves only programs with the same key of {@link shareKeys}: the same root, compiler options and resolution.
 */
import path from "node:path"

/** The key of the kept process, the process, and the programs that are open in it with the snapshot that holds what was parsed. */
let kept
/** A program is open in the kept process, and its reader is not done. */
let inUse = false

/** Ends the kept process, also when it was ended from outside. */
export function dropKept() {
  const { client } = kept ?? {}
  kept = undefined
  inUse = false
  try {
    client?.close()
  } catch {
    // nothing is left to end
  }
}

/** A new program with a new checker, over what is parsed already. */
function open(row, asked) {
  const before = row.open
  row.open = undefined
  // A file may have changed since the process read it, and it does not look by itself. The configuration has to be named, or its list
  // of files stays the old one. What was parsed is found by content.
  if (before !== undefined) row.client.updateSnapshot({ closeProjects: before.projects, fileChanges: { invalidateAll: true } }).dispose()
  const snapshot = row.client.updateSnapshot({ ...asked, fileChanges: { changed: asked.openProjects } })
  // Only now: until here the last snapshot kept the parsed files alive.
  before?.snapshot.dispose()
  row.open = { projects: asked.openProjects, snapshot }
  return snapshot
}

/** What `use` gives, with its program opened in the kept process of `key`. Without a key each program has a process of its own. When
 * `use` throws, the process is ended, and the next program starts a new one.
 * @param {{ startCheckersWith: Function }} tsapi `packages/front/src/tsapi.ts` @param {string | undefined} key @param {() => Promise<any>} use */
export async function onKept({ startCheckersWith }, key, use) {
  if (key === undefined) return use()
  startCheckersWith((_cwd, start) => {
    // The front end opens the program of the specs while that of the user is open: the inner one has its own process.
    if (inUse) return start()
    if (kept?.key !== key) {
      dropKept()
      kept = { key, client: start(), open: undefined }
    }
    const row = kept
    inUse = true
    return {
      client: { echo: (text) => row.client.client.echo(text) },
      updateSnapshot: (asked) => open(row, asked),
      parseConfigFile: (file) => row.client.parseConfigFile(file),
      clearSourceFileCache: () => row.client.clearSourceFileCache(),
      close: () => void (inUse = false),
    }
  })
  try {
    return await use()
  } catch (error) {
    dropKept()
    throw error
  } finally {
    startCheckersWith(undefined)
  }
}

/** For each tsconfig of the repository `root`, which programs it can share a process with: those with the same text. It is made of the
 * root and of every compiler option as TypeScript reads it, so also of what decides how an import is resolved. `undefined` for one that
 * TypeScript cannot read: it gets a process of its own.
 * @param {{ withApi: Function }} tsapi @param {string} root @param {readonly string[]} tsconfigs @returns {ReadonlyMap<string, string | undefined>} */
export function shareKeys({ withApi }, root, tsconfigs) {
  if (tsconfigs.length === 0) return new Map()
  return withApi(root, (session) => new Map([...new Set(tsconfigs)].map((tsconfig) => [tsconfig, keyOf(root, session.parseConfig(path.resolve(root, tsconfig))?.options)])))
}

/** The key of these options. The path of the tsconfig is among them, and says nothing about how a program is read. */
export function keyOf(root, options) {
  if (options === undefined) return undefined
  const { configFilePath: _path, ...rest } = options
  return JSON.stringify([root, Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1))])
}
