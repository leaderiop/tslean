import { describe, expect, it } from "vitest"
import { memoInTests, type StrykerNamespace } from "./support/extract-cache.ts"

/** T-P2-121: `memoInTests`, the memo the front tests read their extractions through once those moved from collection into the
 * tests. Stryker's namespace is a fake here (`globalThis.__stryker__` is never touched, so a mutation run of this file is
 * unaffected): `hit` stands for the instrumented code, which adds to the current test's hit counts, or to the static ones. */
interface Fake {
  activeMutant?: string | undefined
  currentTestId?: string | undefined
  mutantCoverage: { static: Record<string, number>; perTest: Record<string, Record<string, number> | undefined> }
}

const fake = (): Fake => ({ mutantCoverage: { static: {}, perTest: {} } })

/** What the instrumented code does when it reaches mutants `ids` (Stryker's `stryCov_9fa48`). */
function hit(ns: Fake, ...ids: string[]): void {
  const counts = ns.currentTestId === undefined ? ns.mutantCoverage.static : (ns.mutantCoverage.perTest[ns.currentTestId] ??= {})
  for (const id of ids) counts[id] = (counts[id] ?? 0) + 1
}

/** A computation that counts its runs and reaches mutants `ids` of `ns`. */
function counted(ns: Fake | undefined, ids: readonly string[], value = "v") {
  const runs = { n: 0 }
  const compute = async (): Promise<string> => {
    runs.n++
    await Promise.resolve()
    if (ns !== undefined) hit(ns, ...ids)
    return `${value}${runs.n}`
  }
  return { runs, compute }
}

describe("memoInTests outside a mutation run", () => {
  it("computes once and hands every later reader the same value", async () => {
    const { runs, compute } = counted(undefined, [])
    const read = memoInTests(compute, () => undefined)
    expect(await read()).toBe("v1")
    expect(await read()).toBe("v1")
    expect(runs.n).toBe(1)
  })

  it("does not keep a rejected computation: the next reader computes again", async () => {
    let n = 0
    const read = memoInTests(async () => {
      if (++n === 1) throw new Error("first fails")
      return n
    }, () => undefined)
    await expect(read()).rejects.toThrow("first fails")
    expect(await read()).toBe(2)
    expect(await read()).toBe(2)
  })

  it("defaults to Stryker's global namespace, which a plain test run does not have", async () => {
    const { runs, compute } = counted(undefined, [])
    const read = memoInTests(compute)
    await read()
    await read()
    expect(runs.n).toBe(1)
  })
})

describe("memoInTests in a mutant run: a value is reused only under the mutant it was computed under", () => {
  it("recomputes when the active mutant changes, and reuses it while it stays", async () => {
    const ns = fake()
    const { runs, compute } = counted(ns, [])
    const read = memoInTests(compute, () => ns)
    // The dry run (no mutant), then mutant 1 twice, then mutant 2, then no mutant again.
    expect(await read()).toBe("v1")
    ns.activeMutant = "1"
    expect(await read()).toBe("v2")
    expect(await read()).toBe("v2")
    ns.activeMutant = "2"
    expect(await read()).toBe("v3")
    ns.activeMutant = undefined
    expect(await read()).toBe("v4")
    expect(runs.n).toBe(4)
  })

  it("an older computation that fails after a newer one replaced it does not evict the newer one", async () => {
    const ns = fake()
    let fail!: (error: Error) => void
    let n = 0
    const read = memoInTests(() => {
      n++
      return n === 1 ? new Promise<string>((_, reject) => (fail = reject)) : Promise.resolve(`v${n}`)
    }, () => ns)
    ns.activeMutant = "1"
    const older = read()
    ns.activeMutant = "2"
    expect(await read()).toBe("v2")
    fail(new Error("mutant 1's computation failed"))
    await expect(older).rejects.toThrow("mutant 1's computation failed")
    expect(await read()).toBe("v2")
    expect(n).toBe(2)
  })
})

describe("memoInTests in the dry run: every reader covers what the computation reached", () => {
  it("records the mutants the computation reached against each later test that reads the value, and nothing else", async () => {
    const ns = fake()
    const { compute } = counted(ns, ["5", "6"])
    const read = memoInTests(compute, () => ns)
    ns.currentTestId = "t1"
    // t1 reached mutant 7 itself before it read the value: 7 is t1's own coverage, not the computation's.
    hit(ns, "7")
    await read()
    expect(ns.mutantCoverage.perTest["t1"]).toEqual({ "5": 1, "6": 1, "7": 1 })
    ns.currentTestId = "t2"
    await read()
    expect(ns.mutantCoverage.perTest["t2"]).toEqual({ "5": 1, "6": 1 })
    ns.currentTestId = "t3"
    await read()
    await read()
    expect(ns.mutantCoverage.perTest["t3"]).toEqual({ "5": 2, "6": 2 })
    // Nothing is static.
    expect(ns.mutantCoverage.static).toEqual({})
  })

  it("counts a mutant the computation reaches again, though the filling test had already reached it", async () => {
    const ns = fake()
    const { compute } = counted(ns, ["5"])
    const read = memoInTests(compute, () => ns)
    ns.currentTestId = "t1"
    hit(ns, "5")
    await read()
    ns.currentTestId = "t2"
    await read()
    expect(ns.mutantCoverage.perTest["t2"]).toEqual({ "5": 1 })
  })

  it("a computation run outside a test is static, and a reader in a test covers it too", async () => {
    const ns = fake()
    const { compute } = counted(ns, ["9"])
    const read = memoInTests(compute, () => ns)
    await read()
    expect(ns.mutantCoverage.static).toEqual({ "9": 1 })
    ns.currentTestId = "t1"
    await read()
    expect(ns.mutantCoverage.perTest["t1"]).toEqual({ "9": 1 })
  })

  it("a reader that asks while the computation is still running covers it once it settles", async () => {
    const ns = fake()
    const { runs, compute } = counted(ns, ["5"])
    const read = memoInTests(compute, () => ns)
    ns.currentTestId = "t1"
    const first = read()
    ns.currentTestId = "t2"
    const second = read()
    ns.currentTestId = "t1"
    expect(await first).toBe("v1")
    expect(await second).toBe("v1")
    expect(runs.n).toBe(1)
    expect(ns.mutantCoverage.perTest["t2"]).toEqual({ "5": 1 })
  })

  it("a reader outside a test adds nothing (a mutant run sets no current test; the static counts already hold the computation)", async () => {
    const ns = fake()
    ns.activeMutant = "3"
    const { compute } = counted(ns, ["5"])
    const read = memoInTests(compute, () => ns)
    await read()
    await read()
    expect(ns.mutantCoverage.static).toEqual({ "5": 1 })
    expect(ns.mutantCoverage.perTest).toEqual({})
  })
})
