import { describe, expect, it } from "vitest"
import { checkJobs, runPool } from "../scripts/lib/check-pool.mjs"

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe("runPool (bounded concurrency, fail-fast)", () => {
  it("never runs more than `width` workers at once and runs every item when all succeed", async () => {
    let running = 0
    let peak = 0
    const done: number[] = []
    const result = await runPool([1, 2, 3, 4, 5, 6, 7, 8], 3, async (item: number) => {
      running += 1
      peak = Math.max(peak, running)
      await sleep(15)
      running -= 1
      done.push(item)
      return 0
    })
    expect(result.failed).toEqual([])
    expect(peak).toBe(3)
    expect(done.sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })

  it("width 1 is the serial loop: items start in input order, one at a time", async () => {
    const trace: string[] = []
    await runPool(["a", "b", "c"], 1, async (item: string) => {
      trace.push(`start ${item}`)
      await sleep(5)
      trace.push(`end ${item}`)
      return 0
    })
    expect(trace).toEqual(["start a", "end a", "start b", "end b", "start c", "end c"])
  })

  it("stops launching after the first failure, lets running workers finish, and reports failures in input order", async () => {
    const started: number[] = []
    const finished: number[] = []
    const result = await runPool([0, 1, 2, 3, 4, 5, 6, 7], 2, async (item: number) => {
      started.push(item)
      await sleep(item === 1 ? 5 : 40)
      finished.push(item)
      return item === 1 ? 7 : 0
    })
    expect(result.failed).toEqual([1])
    expect(result.statuses).toEqual([7])
    expect(started.length).toBeLessThan(8) // no new work after the failure
    expect(finished).toContain(0) // the sibling that was already running completed
  })

  it("a rejected worker counts as a failure and keeps its error", async () => {
    const boom = new Error("boom")
    const result = await runPool(["x"], 4, async () => {
      throw boom
    })
    expect(result.failed).toEqual(["x"])
    expect(result.errors).toEqual([boom])
  })

  it("clamps a nonsensical width to 1", async () => {
    let peak = 0
    let running = 0
    await runPool([1, 2, 3], 0, async () => {
      running += 1
      peak = Math.max(peak, running)
      await sleep(5)
      running -= 1
      return 0
    })
    expect(peak).toBe(1)
  })
})

describe("checkJobs (TSL_CHECK_JOBS)", () => {
  it("defaults to min(4, cores/3), at least 1", () => {
    expect(checkJobs({}, 12)).toBe(4)
    expect(checkJobs({}, 6)).toBe(2)
    expect(checkJobs({}, 2)).toBe(1)
  })
  it("honours the variable and rejects a value below 1", () => {
    expect(checkJobs({ TSL_CHECK_JOBS: "1" }, 12)).toBe(1)
    expect(checkJobs({ TSL_CHECK_JOBS: "7" }, 12)).toBe(7)
    expect(() => checkJobs({ TSL_CHECK_JOBS: "0" }, 12)).toThrow(RangeError)
    expect(() => checkJobs({ TSL_CHECK_JOBS: "x" }, 12)).toThrow(RangeError)
  })
})
