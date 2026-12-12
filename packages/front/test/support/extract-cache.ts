import type { extractProgram } from "../../src/extract.ts"
import { extractProgram as extract } from "../../src/extract.ts"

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

/** T-M0-21: one `extractProgram` per (tsconfig, repoRoot) per test worker.
 *
 * A full-corpus extraction is CPU-bound (measured 2.6 s wall alone at load
 * ~95; it is why the suite sat near the 5 s limit under load), and several tests only READ its
 * result. The promise is memoized so the cost is paid once; callers must
 * treat the result as immutable (no test here mutates it). The cache is
 * keyed on the full argument pair, so distinct projects never alias.
 * A rejected extraction is evicted so a retry is not poisoned.
 *
 * T-P2-121: the memo is `memoInTests`, so call it from a test or a `beforeEach`, never at collection. */
const cache = new Map<string, () => Promise<Extraction>>()

export function extractCached(tsconfig: string, repoRoot: string): Promise<Extraction> {
  const key = `${repoRoot}\u0000${tsconfig}`
  let memo = cache.get(key)
  if (memo === undefined) {
    memo = memoInTests(() => extract(tsconfig, { repoRoot }))
    cache.set(key, memo)
  }
  return memo()
}
