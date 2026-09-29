import type { extractProgram } from "../../src/extract.ts"
import { extractProgram as extract } from "../../src/extract.ts"

/** T-M0-21: one `extractProgram` per (tsconfig, repoRoot) per test worker.
 *
 * A full-corpus extraction is CPU-bound (measured 2.6 s wall alone at load
 * ~95; it is why the suite sat near the 5 s limit under load), and several tests only READ its
 * result. The promise is memoized so the cost is paid once; callers must
 * treat the result as immutable (no test here mutates it). The cache is
 * keyed on the full argument pair, so distinct projects never alias.
 * A rejected extraction is evicted so a retry is not poisoned. */
type Extraction = Awaited<ReturnType<typeof extractProgram>>

const cache = new Map<string, Promise<Extraction>>()

export function extractCached(tsconfig: string, repoRoot: string): Promise<Extraction> {
  const key = `${repoRoot}\u0000${tsconfig}`
  let hit = cache.get(key)
  if (hit === undefined) {
    hit = extract(tsconfig, { repoRoot })
    cache.set(key, hit)
    hit.catch(() => cache.delete(key))
  }
  return hit
}
