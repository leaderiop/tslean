import { afterAll, describe, expect, it } from "vitest"
import { memoInTests } from "./support/extract-cache.ts"
import { closeKeptChecker } from "./support/kept-checker.ts"
import { differences, run } from "./support/lower-panic-sweep.ts"

/** T-P6-383: a recurring panic of the panic sweeps faults every later read of its line. Which reads those are is asked with a short stack,
 * and with the answers for the stacks seen before (`ofStack`); here a run that maps the whole stack of every read says the same. That run
 * is slow, so each line has a test of its own. */
const TARGET = { fixture: "panic-collect" }
afterAll(closeKeptChecker)

/** The first read of each line, those with the most reads first. The runs below are not shared: they are what is compared. */
const firstReads = memoInTests(async () => {
  const { keys } = await run(TARGET, undefined, true)
  const lines = keys.map((key) => key.split(" < ")[0]!)
  const reads = new Map<string, number>()
  for (const line of lines) reads.set(line, (reads.get(line) ?? 0) + 1)
  return [...reads].sort(([, a], [, b]) => b - a).map(([line]) => ({ line, at: lines.indexOf(line) }))
})
const RANKS = Array.from({ length: 12 }, (_, rank) => rank)

describe("a recurring panic recurs at every read of its line, which a short stack finds as the whole one does", () => {
  it.each(RANKS)("the line with the most reads but %i", async (rank) => {
    const { line, at } = (await firstReads())[rank]!
    expect(differences(await run(TARGET, at, false, true), await run(TARGET, at, "uncached", true)), line).toEqual(["keys"])
  }, 60_000)

  it("a recurring panic that never recurred would give what a single one gives: at one of the lines it gives another program", async () => {
    let recurs = false
    for (const { at } of (await firstReads()).slice(0, RANKS.length)) if (!recurs) recurs = differences(await run(TARGET, at, false, true), await run(TARGET, at)).includes("program")
    expect(recurs, "a line where the panic recurs").toBe(true)
  }, 60_000)
})
