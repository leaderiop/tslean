import { lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { extractProgram, type FrontExtractOptions } from "../../src/extract.ts"
import type { Program } from "../../src/tsapi.ts"
import { reuse } from "./reuse.ts"

/** What `extractProgram` resolves to. */
export type Extraction = Awaited<ReturnType<typeof extractProgram>>

/** The parts of Stryker's global namespace (`globalThis.__stryker__`, `INSTRUMENTER_CONSTANTS.NAMESPACE`) a memo reads.
 * Outside a mutation run it does not exist and `memoInTests` is a plain memo. */
export interface StrykerNamespace {
  /** The mutant of the current mutant run (unset in the dry run and outside Stryker). */
  readonly activeMutant?: string | undefined
  /** The test running now, during the dry run only (Stryker's setup file sets it in a `beforeEach`). */
  readonly currentTestId?: string | undefined
  /** The dry run's coverage: hit counts by mutant id, per test and outside any test (`static`). */
  readonly mutantCoverage?: { readonly static: Record<string, number>; readonly perTest: Record<string, Record<string, number> | undefined> }
}

const stryker = (): StrykerNamespace | undefined => (globalThis as { __stryker__?: StrykerNamespace }).__stryker__

/** The hit counts the instrumented code is adding to now: the current test's, or the static ones outside a test. */
function countsNow(ns: StrykerNamespace | undefined, testId: string | undefined): Record<string, number> | undefined {
  const coverage = ns?.mutantCoverage
  if (coverage === undefined) return undefined
  if (testId === undefined) return coverage.static
  return (coverage.perTest[testId] ??= {})
}

interface Memo<T> {
  /** The mutant active when the value was computed (`undefined` outside a mutant run). */
  readonly mutant: string | undefined
  readonly value: Promise<T>
  /** The mutant ids the computation reached (dry run only; filled when it settles, before any reader resumes). */
  readonly covered: readonly string[]
}

/** T-P2-121: a value computed in the first test that asks for it and shared with the later ones, without making the code it
 * runs look static or under-covered to Stryker (D-15 Decision 13; `.reports/tsl/mutation-cost/README.md` row 1).
 *
 * Call the returned function from a test or a `beforeEach` (Stryker's own `beforeEach` has set the current test by then),
 * never at collection or in a `beforeAll`: code run outside a test is static coverage, and a static mutant runs the whole
 * suite.
 *
 * - **Coverage.** In Stryker's dry run the mutants the computation reaches are recorded against the test that computed it.
 *   Every later test that reads the memo is recorded as covering them too, so a mutant run of one of them runs every test
 *   that reads the value, as it did when the value was computed at collection, and its status cannot change for want of
 *   the test that would have killed it.
 * - **Freshness.** A memo is reused only under the mutant it was computed under. Without test isolation (front's mutation
 *   run, `isolate: false`) a module-level memo can outlive a mutant run; a value computed under another mutant, or unmutated
 *   in the dry run, is computed again.
 * - Outside Stryker it is a plain memo: one computation per worker. A rejected computation is not kept, so a retry is not
 *   poisoned.
 *
 * `namespace` reads Stryker's namespace; its own tests pass a fake one. */
export function memoInTests<T>(compute: () => Promise<T>, namespace: () => StrykerNamespace | undefined = stryker): () => Promise<T> {
  let memo: Memo<T> | undefined
  return () => {
    const ns = namespace()
    const testId = ns?.currentTestId
    if (memo !== undefined && memo.mutant === ns?.activeMutant) {
      const hit = memo
      return hit.value.then((value) => {
        // The reader, in a test, covers what the computation reached, wherever it ran. Outside a test there is nothing to add:
        // the static counts already hold what a computation outside a test reached, and a mutant run sets no current test.
        const counts = testId === undefined ? undefined : countsNow(ns, testId)
        if (counts !== undefined) for (const id of hit.covered) counts[id] = (counts[id] ?? 0) + 1
        return value
      })
    }
    const before = { ...countsNow(ns, testId) }
    const covered: string[] = []
    const value = (async () => {
      const computed = await compute()
      const after = countsNow(ns, testId) ?? {}
      covered.push(...Object.keys(after).filter((id) => after[id]! > (before[id] ?? 0)))
      return computed
    })()
    const entry: Memo<T> = { mutant: ns?.activeMutant, value, covered }
    memo = entry
    entry.value.catch(() => {
      if (memo === entry) memo = undefined
    })
    return entry.value
  }
}

/** The options that can be part of a key: plain data that says all of what it changes. */
type KeyedOptions = Omit<FrontExtractOptions, "repoRoot" | "onLoaded" | "registry">

/** Every option of `extractProgram` is here or refused, so a new option does not compile until somebody has decided. `onLoaded` is
 * called by the extraction, so a shared one would call the first caller's only; a `registry` has no text that identifies it. */
const OPTIONS: Record<Exclude<keyof FrontExtractOptions, "repoRoot">, "keyed" | "refused"> = {
  numberInputs: "keyed",
  onlyModule: "keyed",
  keepReceiverMutation: "keyed",
  reportOwnershipOnly: "keyed",
  onLoaded: "refused",
  registry: "refused",
}

function keyOf(options: KeyedOptions): readonly (readonly [string, unknown])[] {
  // An option that is `undefined` is one that is not given.
  const given = Object.entries(options).filter(([, value]) => value !== undefined)
  for (const [name] of given)
    if (!Object.hasOwn(OPTIONS, name) || OPTIONS[name as keyof typeof OPTIONS] !== "keyed")
      throw new Error(`extractCached: \`${name}\` is not an option that tells two extractions apart; call extractProgram`)
  return given.sort(([a], [b]) => (a < b ? -1 : 1))
}

const writtenRoot = (): string => `${realpathSync(tmpdir())}/`

/** The key of a project that a test wrote must say all that the extraction read. So a file of the program that `files` does not hold
 * (one of another temporary directory that a path names, not a link) is refused, and a configuration that extends one by such a path:
 * a later call would get the answer from before that file changed. */
function assertHeld(program: Program, files: ReturnType<typeof writtenFiles>): void {
  const [written, held] = [writtenRoot(), new Set(files.map(([path]) => path))]
  const paths = program.getSourceFileNames().filter((name) => name.startsWith(written) || name.startsWith(`${resolve(tmpdir())}/`))
  const missed = paths.map((name) => realpathSync(name)).find((path) => path.startsWith(written) && !held.has(path))
  const extending = files.find(([path, text]) => path.endsWith(".json") && /"extends"\s*:\s*(\[[^\]]*)?"(\.\.|\/)/.test(text))?.[0]
  if (missed !== undefined || extending !== undefined)
    throw new Error(`extractCached: the project reads ${missed ?? `what ${extending} extends`}, outside its own temporary directory; call extractProgram`)
}

/** What a project that a test wrote holds now: every file of the temporary directory the test made for it, with its text, and what a
 * link of it names there. Tests write below `tmpdir()` only (`tests/test-tree-purity.test.ts`), so every other file, a linked one
 * too, stays as it is for the whole run and needs no reading. */
export function writtenFiles(tsconfig: string, repoRoot: string): readonly (readonly [string, string])[] {
  const written = writtenRoot()
  const files: (readonly [string, string])[] = []
  const seen = new Set<string>()
  const add = (path: string): void => {
    const real = realpathSync(path)
    files.push([path, real])
    if (!real.startsWith(written) || seen.has(real)) return
    seen.add(real)
    if (lstatSync(real).isFile()) files.push([real, readFileSync(real, "utf8")])
    else for (const name of readdirSync(real).sort()) add(join(real, name))
  }
  for (const path of [resolve(repoRoot, tsconfig), resolve(repoRoot)]) {
    const real = realpathSync(path)
    if (real.startsWith(written)) add(join(written, real.slice(written.length).split("/")[0]!))
  }
  return files
}

/** T-M0-21, T-P6-393: one `extractProgram` per project, repository root and options, per test worker.
 *
 * The tests of a worker that ask for the same extraction read one result. It is frozen, so none of them can change what the next one
 * reads. A rejected extraction is not kept. A test that compares two extractions, or that changes something in the front end before it
 * extracts, calls `extractProgram`: this function could answer it with an extraction from before.
 *
 * T-P2-121: the memo is `memoInTests`, so call it from a test or a `beforeEach`, never at collection. */
const cache = new Map<string, () => Promise<Extraction>>()

export function extractCached(tsconfig: string, repoRoot: string, options: KeyedOptions = {}): Promise<Extraction> {
  const given = keyOf(options)
  const files = writtenFiles(tsconfig, repoRoot)
  const key = JSON.stringify([repoRoot, tsconfig, given, files])
  const compute = async (): Promise<Extraction> => {
    const result = await extractProgram(tsconfig, { ...options, repoRoot, onLoaded: ({ program }) => assertHeld(program, files) })
    // The project is opened after this call returned: what was changed in between is in the result and not in the key.
    if (files.length > 0 && JSON.stringify(writtenFiles(tsconfig, repoRoot)) !== JSON.stringify(files))
      throw new Error("extractCached: a file of the project was changed while it was extracted; wait for the extraction first")
    return frozen(result)
  }
  if (!reuse()) return compute()
  let memo = cache.get(key)
  if (memo === undefined) {
    memo = memoInTests(compute)
    cache.set(key, memo)
  }
  return memo()
}

/** `value`, which nobody can change any more. It must be plain data: an object with a state of its own (a `Map`, a class, a getter)
 * can be changed while it is frozen, so it is refused instead of shared. */
export function frozen<A>(value: A): A {
  const seen = new Set<object>()
  const work: unknown[] = [value]
  while (work.length > 0) {
    const at = work.pop()
    if (typeof at === "function") throw new Error("frozen: a function is not plain data")
    if (typeof at !== "object" || at === null || seen.has(at)) continue
    const prototype: unknown = Object.getPrototypeOf(at)
    if (!Array.isArray(at) && prototype !== Object.prototype && prototype !== null)
      throw new Error(`frozen: ${Object.prototype.toString.call(at)} is not plain data`)
    seen.add(Object.freeze(at))
    for (const key of Reflect.ownKeys(at)) {
      if (Object.getOwnPropertyDescriptor(at, key)!.get !== undefined) throw new Error(`frozen: the getter \`${String(key)}\` is not plain data`)
      work.push((at as Record<PropertyKey, unknown>)[key])
    }
  }
  return value
}
