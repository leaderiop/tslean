import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { closeKeptChecker, counts } from "./support/kept-checker.ts"
import { FIXTURES, differences, nameOf, removeMaterializedProjects, run } from "./support/lower-panic-sweep.ts"

/** T-P6-383: the panic sweeps open one project once per injected panic, in one checker process. What a run gives is what it gives in a
 * process of its own. These tests compare some runs; `PANIC_COMPARE=<file>` on the `lower-panic` files compares every pick of the sweep. */
removeMaterializedProjects()
// These tests are about the reuse, so they have it in a run without reuse (`TSL_TEST_FRESH=1`, T-P6-393) too.
beforeEach(() => vi.stubEnv("TSL_TEST_FRESH", ""))
afterEach(() => vi.unstubAllEnvs())
afterAll(closeKeptChecker)

describe("a run in the kept checker process gives what it gives in a process of its own", () => {
  it.each(["panic-collect", "panic-packages/rest"])("%s, for panics spread over its reads, once and recurring", async (name) => {
    const target = FIXTURES.find((candidate) => nameOf(candidate) === name)!
    closeKeptChecker()
    const { started } = counts
    const { calls } = await run(target, undefined, true)
    expect(calls).toBeGreaterThan(100)
    let changed = 0
    const plain = await run(target, undefined)
    for (const [k, sticky] of [[0, true], [1, false], [2, true], [3, false]] as const) {
      const at = Math.floor(((k + 0.5) * calls) / 4)
      const { opened } = counts
      const own = await run(target, at, false, sticky, "own")
      expect(counts.opened).toBe(opened)
      expect(differences(await run(target, at, false, sticky), own), `read ${at}`).toEqual([])
      if (own.program !== plain.program) changed++
    }
    // A panic that refuses something leaves nothing for the next run.
    expect(changed).toBeGreaterThan(0)
    expect(differences(await run(target, undefined), plain)).toEqual([])
    expect(differences(await run(target, undefined, false, false, "own"), plain)).toEqual([])
    expect(counts.started - started).toBe(1)
  }, 120_000)

  it("`differences` names each part in which two runs differ", async () => {
    const plain = await run({ fixture: "panic-collect" }, undefined)
    expect(differences(plain, plain)).toEqual([])
    expect(differences(plain, { ...plain, items: new Map([...plain.items].slice(1)), program: "", calls: 1 })).toEqual(["calls", "items", "program"])
    expect(differences(plain, { ...plain, threw: true, error: "x", outcomes: {}, externals: new Map([["a", "b"]]), keys: ["k"] })).toEqual(["threw", "error", "outcomes", "externals", "keys"])
  })
})
