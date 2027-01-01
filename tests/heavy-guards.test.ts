import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { acquireSlot, arrange, defaultSlotDir, ANSWER_MAX_MS, describeQueue, FULL_BOUND_MS, idleMeter, idleShare, keepReading, keptReadings, lastAnswer, LOW_YIELD_MS, lowerUntil, mayStart, MAX_START_PRESSURE, MIN_START_IDLE, readLowWeight, yieldedShare, memoryMeter, nextInQueue, noteBeside, QUICK_MEMORY, readAvailableMemory, readCpuTimes, readMemoryPressure, RUN_LIMITS, SlotTimeoutError, STRESS_YIELD_MS } from "../scripts/lib/check-slots.mjs"
import { requireOwnQueue } from "./support/own-queue.ts"
import { pathWithFixedStartTimes } from "./support/start-times.ts"

/** Which waiting run of the heavy-run queue is next and when it may start (scripts/lib/check-slots.mjs). Every reading of the processor, the
 * load and the memory comes from the test, never from the machine, so a green result holds until the code changes (T-P6-404). What reads the
 * machine, scripts/heavy.mjs above all: tests/heavy-queue.test.ts. */

let dir: string
let slots: string

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "tsl-heavy-guards-"))
  slots = path.join(dir, "slots")
  requireOwnQueue(slots, dir)
  vi.stubEnv("PATH", pathWithFixedStartTimes(dir))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})

const names = (prefix: string) => (existsSync(slots) ? readdirSync(slots).filter((name) => name.startsWith(prefix)).sort() : [])
const until = (check: () => void) => vi.waitFor(check, { timeout: 20_000, interval: 20 })

/** Why the one waiting run of a test waits, from its ticket; "started" when no ticket is left. */
const reason = () => {
  const ticket = [...names("own-"), ...names("wait-")].find((name) => name !== "wait-train")
  return ticket === undefined ? "started" : String(JSON.parse(readFileSync(path.join(slots, ticket, "owner.json"), "utf8")).waitsFor)
}
/**
 * Asserts that a run does not start, and that `expected` is why (T-P6-193). The guard can name a reason only once its window is full, and how long
 * that takes depends on the machine: a run with a time limit of 500 ms ended, on a busy one, while it was still measuring. So the run gets no
 * limit. This waits until its ticket holds the reason, and fails at once if the run starts. `begin` passes one of the run's readers through
 * `stoppable`, which then ends the run.
 */
const heldBackBy = async (expected: RegExp, begin: (stoppable: <A>(read: () => A) => () => A) => Promise<{ readonly name: string; release(): void }>) => {
  const end = "the test has seen the reason"
  let seen = false
  const run = begin((read) => () => {
    if (seen) throw new Error(end)
    return read()
  })
  const started = run.then((slot) => {
    slot.release()
    throw new Error(`the run started in ${slot.name}; it had to wait: ${expected}`)
  })
  await Promise.race([until(() => expect(reason()).toMatch(expected)), started])
  seen = true
  await expect(started).rejects.toThrow(end)
}

describe("the tests of the queue", () => {
  it("run only in a queue of their own, never in that of the real runs (T-P6-799)", () => {
    const home = path.join(os.userInfo().homedir, ".local/state/tsl-check-slots")
    const shared = (slotsOf: string, dirOf = dir) => () => requireOwnQueue(slotsOf, dirOf)
    expect(shared(home, path.dirname(home))).toThrow("is the queue of the real runs")
    expect(shared(path.join(home, "gate"), home)).toThrow("is the queue of the real runs")
    symlinkSync(path.dirname(home), path.join(dir, "state"))
    expect(shared(path.join(dir, "state", "tsl-check-slots"))).toThrow("is the queue of the real runs")
    vi.stubEnv("XDG_STATE_HOME", dir)
    expect(shared(path.join(dir, "tsl-check-slots"))).toThrow("is the queue of the real runs")
    mkdirSync(path.join(dir, "used"))
    expect(shared(path.join(dir, "used"))).toThrow("is there already")
    expect(shared(path.join(os.tmpdir(), "slots"), os.tmpdir())).toThrow("is not in a temporary folder of this test")
    expect(shared(slots)).not.toThrow()
  })
})

describe("which run is next", () => {
  type Run = { kind: string; train?: boolean; token: string }
  const suite: Run = { kind: "suite", token: "suite" }
  const next = (live: string[], waiting: Run[]) => nextInQueue(live, waiting)?.token ?? null

  it("four suites run, whatever full check is live or waits (T-P6-433, T-P6-799)", () => {
    const full: Run = { kind: "full", token: "full" }
    expect(next([], [])).toBe(null)
    expect(next(["suite", "suite", "suite"], [suite])).toBe("suite")
    expect(next(["suite", "suite", "suite", "suite"], [suite])).toBe(null)
    expect(next(["full", "suite", "suite", "suite"], [suite])).toBe("suite")
    expect(next(["suite", "suite"], [full, suite])).toBe("suite")
    expect(next([], [full]), "a full check is no suite").toBe(null)
  })
  it("no more than the guard can let start on a machine that does nothing else", () => {
    expect(RUN_LIMITS.suite * MIN_START_IDLE).toBe(1)
  })
  it("a suite of a gate goes before the runs that came first", () => {
    const gate: Run = { kind: "suite", train: true, token: "gate" }
    const arrived = [suite, gate].map((run, index) => ({ stress: false, startedAt: index, ...run }))
    expect(next(["suite", "suite"], arrange(arrived, 10))).toBe("gate")
  })
})

describe("a run that stands back holds no place that another run waits for (T-P6-447)", () => {
  const NOW = 10_000_000_000
  type Ticket = { token: string; kind: string; low: boolean; startedAt: number; train?: boolean; stress?: boolean; generator?: boolean; prepares?: boolean }
  const ticket = (token: string, minutesAgo: number, extra: object = {}): Ticket => ({ token, kind: "suite", low: false, train: false, stress: false, startedAt: NOW - minutesAgo * 60_000, ...extra })
  const low = (token: string, minutesAgo: number, extra: object = {}) => ticket(token, minutesAgo, { low: true, ...extra })
  const lows = (count: number) => Array.from({ length: count }, () => ({ kind: "suite", low: true }))
  const others = (count: number, kind = "suite") => Array.from({ length: count }, () => ({ kind, low: false }))
  /** The tokens of all waiting runs that may start now. */
  const next = (live: { kind: string; low: boolean; train?: boolean; generator?: boolean }[], ...waiting: Ticket[]) => arrange(waiting, NOW).filter((run: Ticket) => mayStart(run, live, arrange(waiting, NOW), NOW)).map((run: Ticket) => run.token)

  it("a landing starts beside four live runs that stand back, and so does a full check", () => {
    expect(next(lows(4), ticket("landing", 0, { train: true }))).toEqual(["landing"])
    expect(next(lows(4), ticket("full", 0, { kind: "full" }))).toEqual(["full"])
    expect(next([...lows(4), ...others(3)], ticket("landing", 0, { train: true }))).toEqual(["landing"])
    expect(next(others(4), ticket("landing", 0, { train: true })), "its own sort does hold places").toEqual([])
  })
  it("a full check has a place of its own: no landing waits for it, and it waits for no suite (T-P6-799)", () => {
    const full = (token: string, minutesAgo: number, extra: object = {}) => ticket(token, minutesAgo, { kind: "full", ...extra })
    const landing = ticket("landing", 0, { train: true })
    expect(next([...others(1, "full"), ...others(3)], landing), "a live one").toEqual(["landing"])
    expect(next(others(3), full("full", 200), landing), "one that waits, however long").toEqual(["landing", "full"])
    expect(next(others(4), full("full", 0), landing)).toEqual(["full"])
    expect(next(others(1, "full"), full("full", 200), landing), "one full check at a time").toEqual(["landing"])
    expect(next([], full("second", 1), full("first", 2), full("old", 3, { old: true })), "the first of them, but for one of an older copy, which may wait for suites").toEqual(["first"])
    expect(next([], full("first", 2), full("of a landing", 0, { train: true }))).toEqual(["of a landing"])
    expect(next(others(1), full("full", 1), low("low", 0)), "what stands back lets it take its memory first").toEqual(["full"])
  })
  it("a landing does not wait for one that stands back and is before it in the queue", () => {
    const waited = LOW_YIELD_MS / 60_000
    expect(next(lows(4), low("low", waited + 5), ticket("landing", 0, { train: true }))).toEqual(["landing"])
    expect(next(lows(4), low("low", 9), ticket("full", 0, { kind: "full" }))).toEqual(["full"])
  })
  it("one that stands back takes a place that is free, after all that are before it", () => {
    expect(next([...others(1), ...lows(2)], low("low", 1), low("later", 0))).toEqual(["low"])
    expect(next([...others(1), ...lows(3)], low("low", 1))).toEqual([])
    expect(next(others(4), low("low", 1)), "the first of them needs no place").toEqual(["low"])
    expect(next(others(4), low("low", 1), ticket("landing", 0, { train: true }))).toEqual([])
    expect(next(others(1), low("low", 1), ticket("landing", 0, { train: true }))).toEqual(["landing"])
    expect(next(others(1, "full"), low("low", 1), ticket("full", 2, { kind: "full" })), "a second full check waits for the first, not for this").toEqual(["low"])
  })
  it("beside a landing, live or waiting, one of them is enough; without one there may be more (T-P6-662)", () => {
    const landing = { kind: "suite", low: false, train: true }
    expect(next([landing], low("low", 1))).toEqual(["low"])
    expect(next([landing, ...lows(1)], low("low", 1))).toEqual([])
    expect(next([landing, ...lows(1)], low("low", LOW_YIELD_MS / 60_000)), "also when it has waited long").toEqual([])
    expect(next([...others(1), ...lows(1)], low("low", 1)), "a run of nobody's landing").toEqual(["low"])
    // It has waited so long that it need not look at the landing before it.
    expect(next(lows(1), low("low", LOW_YIELD_MS / 60_000), ticket("landing", 0, { train: true }))).toEqual(["landing"])
  })
  it("a generator of a landing waits for no suite of a task and no landing, only for another generator (T-P6-662)", () => {
    const maker = (token: string) => low(token, 0, { generator: true })
    const live = { kind: "suite", low: true, generator: true }
    const landing = ticket("landing", 5, { train: true })
    expect(next(lows(4), maker("maker"))).toEqual(["maker"])
    expect(next(others(4), low("task", 9), landing, maker("maker"))).toEqual(["maker"])
    expect(next([live], maker("maker"))).toEqual([])
    expect(next([], maker("maker"), maker("other"))).toEqual(["maker"])
    expect(next([live, ...others(3)], landing), "it holds no place of the landing").toEqual(["landing"])
    expect(next([live], low("task", 1)), "beside it no suite of a task starts").toEqual([])
    const waiting = low("maker", 2, { generator: true })
    expect(next([], low("task", 10), waiting), "nor does one that came first, while it waits").toEqual(["maker"])
    expect(next([], low("task", LOW_YIELD_MS / 60_000), waiting), "one that has waited long does").toEqual(["task", "maker"])
  })
  it("the preparation of a round goes before the runs of authors, after what a landing could start now, and ends none that is live (T-P6-794)", () => {
    const long = low("long", 0, { generator: true, prepares: true })
    const throwFree = low("throw-free", 0, { prepares: true })
    const ofAuthor = low("author", LOW_YIELD_MS / 60_000 + 5, { generator: true })
    const landing = ticket("landing", 0, { train: true })
    expect(next([], ofAuthor, low("task", 60), long)).toEqual(["long"])
    expect(next([], ofAuthor, low("task", 60), throwFree)).toEqual(["throw-free"])
    expect(next([], long, low("other", 1, { prepares: true })), "of two preparations the first").toEqual(["other"])
    expect(next([], long, landing), "the landing first").toEqual(["landing"])
    expect(next(others(4), long, landing), "one that has no place is not held up").toEqual(["long"])
    expect(next([{ kind: "suite", low: true, generator: true }], long, ofAuthor), "the generator of an author is live").toEqual([])
    expect(next([...lows(1), { kind: "suite", low: false, train: true }], throwFree), "beside a landing one is enough").toEqual([])
    expect(next(others(1), throwFree)).toEqual(["throw-free"])
  })
  it("after a time it starts beside landings that follow one another for hours", () => {
    const waited = LOW_YIELD_MS / 60_000
    const landing = ticket("landing", 0, { train: true })
    expect(next(others(4), low("low", waited), landing)).toEqual(["low"])
    expect(next(others(4), low("low", waited - 0.01), landing)).toEqual([])
    expect(next(others(4), low("stress", waited, { stress: true }), landing), "a stress part too").toEqual(["stress"])
    expect(next([...others(4), ...lows(1)], low("low", waited), landing), "one at a time").toEqual([])
    expect(next(others(4), low("low", waited + 1), low("later", waited), landing), "of two that have waited so long, the first").toEqual(["low"])
  })
  it("the slots say it: four live suites that stand back, then a landing at once, with or without a kind", async () => {
    const live = []
    for (let index = 0; index < 4; index++) live.push(await acquireSlot({ dir: slots, kind: "suite", low: true, settleMs: 0, pollMs: 20 }))
    expect(names("slot-")).toEqual(["slot-low-suite-0", "slot-low-suite-1", "slot-low-suite-2", "slot-low-suite-3"])
    await expect(acquireSlot({ dir: slots, kind: "suite", low: true, timeoutMs: 0 })).rejects.toThrow(/place 1 of 1 in the queue/)
    live.push(await acquireSlot({ dir: slots, kind: "suite", train: true, low: false, timeoutMs: 0 }))
    expect(live.at(-1)!.name).toBe("slot-suite-0")
    // The steps have places of their own.
    live.push(await acquireSlot({ dir: slots, slots: 1, low: true, timeoutMs: 0 }))
    await expect(acquireSlot({ dir: slots, slots: 1, low: true, timeoutMs: 0 })).rejects.toThrow(SlotTimeoutError)
    live.push(await acquireSlot({ dir: slots, slots: 1, low: false, timeoutMs: 0 }))
    expect(live.slice(-2).map(({ name }) => name)).toEqual(["slot-low-0", "slot-0"])
    for (const slot of live) slot.release()
    expect(names("slot-")).toEqual([])
  })
  it("a step that stands back counts the steps of the others, and they do not count it", async () => {
    const step = (low: boolean) => acquireSlot({ dir: slots, slots: 2, low, timeoutMs: 0 })
    const live = [await step(false), await step(true)]
    await expect(step(true), "one of the others and one of its own are two").rejects.toThrow(SlotTimeoutError)
    live.push(await step(false))
    expect(live.map(({ name }) => name)).toEqual(["slot-0", "slot-low-0", "slot-1"])
    for (const slot of live.splice(0)) slot.release()
    live.push(await step(false), await step(false))
    live.push(await step(true)) // the first of them needs no place
    expect(live.at(-1)!.name).toBe("slot-low-0")
    for (const slot of live) slot.release()
  })
  it("the start of one that stands back gives a landing no pause", async () => {
    const room = { dir: slots, kind: "suite", minIdle: 0.25, idleWindowMs: 50, pollMs: 20, settleMs: 60_000 }
    const first = await acquireSlot({ ...room, low: true, readCpu: processor(1).read })
    const landing = await acquireSlot({ ...room, low: false, train: true, readCpu: processor(1).read, timeoutMs: 10_000 })
    await heldBackBy(/started less than 60 s ago/, (stoppable) => acquireSlot({ ...room, low: false, readCpu: stoppable(processor(1).read) }))
    landing.release()
    first.release()
  })
})

describe("the order of the queue (T-P6-376)", () => {
  const NOW = 10_000_000_000
  const ticket = (token: string, minutesAgo: number, extra: object = {}) => ({ token, kind: "suite", train: false, stress: false, startedAt: NOW - minutesAgo * 60_000, ...extra })
  const order = (...tickets: { token: string }[]) => arrange(tickets, NOW).map((run: { token: string }) => run.token)

  it("trains, then arrival, then the stress parts by arrival", () => {
    expect(order(ticket("late", 1), ticket("stress2", 8, { stress: true }), ticket("stress1", 9, { stress: true }), ticket("full", 2, { kind: "full" }), ticket("train", 0, { kind: "full", train: true }))).toEqual(["train", "full", "late", "stress1", "stress2"])
  })
  it("a stress part that has waited long enough has its place by arrival, so nothing starves it", () => {
    const minutes = STRESS_YIELD_MS / 60_000
    expect(order(ticket("early", minutes + 1), ticket("stress", minutes, { stress: true }), ticket("late", minutes - 1))).toEqual(["early", "stress", "late"])
    expect(order(ticket("stress", minutes - 1, { stress: true }), ticket("late", 1))).toEqual(["late", "stress"])
  })
  it("copies from before T-P6-799 and the new ones agree on the one place, and neither waits for the other's ticket", async () => {
    // What an older copy writes: its slot, then a ticket of its own. It reads the tickets `wait-*` alone.
    const old = (name: string, token: string) => {
      mkdirSync(path.join(slots, name), { recursive: true })
      writeFileSync(path.join(slots, name, "owner.json"), JSON.stringify({ kind: "full", train: false, stress: false, ages: true, token, pid: process.pid, host: os.hostname(), startedAt: 1 }))
    }
    old("slot-full-0", "holder")
    old("wait-old", "waiter")
    let isIn = false
    const waiting = acquireSlot({ dir: slots, kind: "full", pollMs: 20 }).then((slot) => ((isIn = true), slot))
    await until(() => expect(names("own-")).toHaveLength(1))
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect([isIn, names("wait-")]).toEqual([false, ["wait-old"]])
    rmSync(path.join(slots, "slot-full-0"), { recursive: true })
    const slot = await waiting
    expect([slot.name, names("own-"), names("slot-")]).toEqual(["slot-full-0", [], ["slot-full-0"]])
    slot.release()
  })
  it("goes by arrival while a waiter does not know the rule: two orders at one time would let two runs wait for each other", () => {
    expect(order(ticket("stress", 9, { stress: true }), ticket("old", 5, { stress: undefined }), ticket("late", 1))).toEqual(["stress", "old", "late"])
  })
})

describe("the load guard", () => {
  const guarded = (load: () => number, extra = {}) => acquireSlot({ dir: slots, kind: "suite", maxLoad: 24, pollMs: 20, readLoad: load, ...extra })

  it("nothing starts above the limit; a run starts at the limit", async () => {
    await expect(guarded(() => 24.01, { timeoutMs: 200 })).rejects.toThrow(/the 1-minute load is 24\.0, above 24/)
    await expect(guarded(() => Number.NaN, { timeoutMs: 200 })).rejects.toThrow(SlotTimeoutError)
    expect(readdirSync(slots)).toEqual([])
    let load = 60
    const queued = Date.now()
    setTimeout(() => (load = 24), 300)
    const slot = await guarded(() => load)
    expect(Date.now() - queued).toBeGreaterThanOrEqual(290)
    slot.release()
  })
  it("the next run waits until the previous start shows in the load", async () => {
    // From the slot records: this process may be held up between a start and its own look at the clock.
    const admittedAt = (slot: { name: string }) => JSON.parse(readFileSync(path.join(slots, slot.name, "owner.json"), "utf8")).admittedAt
    const first = await guarded(() => 0, { settleMs: 1000 })
    await expect(guarded(() => 0, { settleMs: 60_000, timeoutMs: 100 })).rejects.toThrow(/started less than 60 s ago/)
    const second = await guarded(() => 0, { settleMs: 1000 })
    expect(admittedAt(second) - admittedAt(first)).toBeGreaterThanOrEqual(1000)
    first.release()
    second.release()
  })
  it("with several live runs, the latest start counts", async () => {
    const live = (name: string, ageMs: number) => {
      mkdirSync(path.join(slots, name), { recursive: true })
      writeFileSync(path.join(slots, name, "owner.json"), JSON.stringify({ token: name, pid: process.pid, host: os.hostname(), admittedAt: Date.now() - ageMs }))
    }
    const next = () => guarded(() => 0, { settleMs: 60_000, timeoutMs: 200 })
    for (const [first, second] of [[600_000, 0], [0, 600_000]] as const) {
      live("slot-suite-0", first)
      live("slot-suite-1", second)
      await expect(next(), `ages ${first} and ${second}`).rejects.toThrow(/started less than 60 s ago/)
    }
    live("slot-suite-0", 600_000)
    const slot = await next()
    expect(slot.name).toBe("slot-suite-2")
    slot.release()
  })
})

/** A processor of 32 cores at 100 ticks per second and core, whose idle share can change while a run waits. */
const processor = (share: number) => {
  const state = { share, idle: 0, total: 0, at: performance.now() }
  const read = () => {
    const now = performance.now()
    state.total += (now - state.at) * 3.2
    state.idle += (now - state.at) * 3.2 * state.share
    state.at = now
    return { idle: state.idle, total: state.total }
  }
  return { state, read }
}

describe("the idle guard (T-P6-136)", () => {
  const guarded = (readCpu: () => { idle: number; total: number } | null, load: number, extra = {}) =>
    acquireSlot({ dir: slots, kind: "suite", minIdle: 0.25, idleWindowMs: 200, pollMs: 20, readCpu, readLoad: () => load, ...extra })

  it("a high load average with an idle processor: the run starts, after one window", async () => {
    const queued = Date.now()
    const slot = await guarded(processor(0.4).read, 60, { maxLoad: 24 })
    expect(Date.now() - queued).toBeGreaterThanOrEqual(190)
    expect(slot.measure).toMatch(/^40\.0 % of the processor was idle over the last \d+ s$/)
    slot.release()
  })
  it("a busy processor with a low load average: the run waits, and starts when the window has room", async () => {
    const cpu = processor(0.2)
    await expect(guarded(cpu.read, 1, { timeoutMs: 0 })).rejects.toThrow(/next in the queue; measuring how much of the processor is idle/)
    await heldBackBy(/^20\.0 % of the processor was idle over the last \d+ s, below 25\.0 %$/, (stoppable) => guarded(stoppable(cpu.read), 1, { maxLoad: 24 }))
    const waiting = guarded(cpu.read, 1, { maxLoad: 24 })
    setTimeout(() => (cpu.state.share = 0.5), 300)
    const slot = await waiting
    expect(Number.parseFloat(slot.measure!)).toBeGreaterThanOrEqual(25)
    slot.release()
  })
  it("one suite that stands back starts on a busy processor, a second one waits until the first has ended (T-P6-447)", async () => {
    const busy = (stoppable = (read: () => { idle: number; total: number } | null) => read) => guarded(stoppable(processor(0).read), 60, { low: true, settleMs: 0, timeoutMs: 8000 })
    const first = await busy()
    await heldBackBy(/^0\.0 % of the processor was idle over the last \d+ s, below 25\.0 %$/, busy)
    first.release()
    ;(await busy()).release()
    const landing = await guarded(processor(1).read, 1)
    ;(await busy()).release() // beside a landing it starts
    landing.release()
  })
  it("a generator starts beside a live suite of a task on a busy processor; a second generator waits for it", async () => {
    const busy = (stoppable = (read: () => { idle: number; total: number } | null) => read, extra = {}) => guarded(stoppable(processor(0).read), 60, { low: true, settleMs: 0, ...extra })
    const suite = await busy()
    await heldBackBy(/^0\.0 % of the processor was idle over the last \d+ s, below 25\.0 %$/, busy)
    const generator = await busy(undefined, { generator: true })
    // Its place is the reason, not what the guard reads: the first attempt tells that.
    await expect(busy(undefined, { generator: true, timeoutMs: 0 })).rejects.toThrow("(suite: place 1 of 1 in the queue;")
    for (const slot of [suite, generator]) slot.release()
  })
  it("the first landing starts on a processor that others fill, the next one waits for room", async () => {
    const landing = (stoppable = (read: () => { idle: number; total: number } | null) => read) => guarded(stoppable(processor(0).read), 60, { low: false, settleMs: 0, timeoutMs: 8000 })
    const low = await guarded(processor(1).read, 1, { low: true })
    const first = await landing()
    await heldBackBy(/^0\.0 % of the processor was idle/, landing)
    low.release()
    first.release()
  })
  it("a run starts at the bound", async () => {
    let ticks = 0
    const slot = await guarded(() => ({ idle: ++ticks, total: ticks * 4 }), 60)
    expect(slot.measure).toMatch(/^25\.0 % of the processor was idle over the last \d+ s$/)
    slot.release()
  })
  it("processor times that cannot be read: the load average decides, with its own pause", async () => {
    // The load average has no window: the first look names the reason, so a limit of 0 is enough on any machine.
    const unreadable = () => readCpuTimes(path.join(dir, "no-such-file"))
    await expect(guarded(unreadable, 24.1, { timeoutMs: 0 })).rejects.toThrow(/the 1-minute load is 24\.1, above 24/)
    await expect(guarded(unreadable, 10.1, { maxLoad: 10, timeoutMs: 0 })).rejects.toThrow(/above 10/)
    const slot = await guarded(unreadable, 24)
    expect(slot.measure).toBe("the 1-minute load is 24.0")
    await expect(guarded(unreadable, 1, { timeoutMs: 0 })).rejects.toThrow(/started less than 60 s ago/)
    await heldBackBy(/started less than 40 s ago/, (stoppable) => guarded(stoppable(processor(1).read), 1))
    slot.release()
  }, 60_000)
  it("a run measures while others are ahead of it", async () => {
    const first = await acquireSlot({ dir: slots, kind: "full" })
    let readings = 0
    const cpu = processor(1)
    const waiting = acquireSlot({ dir: slots, kind: "full", minIdle: 0.25, idleWindowMs: 200, settleMs: 0, pollMs: 20, readCpu: () => (readings++, cpu.read()) })
    await until(() => expect(readings).toBeGreaterThan(20))
    first.release()
    const released = readings
    const second = await waiting
    expect(readings - released, "the window was full when the turn came").toBeLessThanOrEqual(3)
    second.release()
  })
  it("reads the first line of /proc/stat; anything else is unreadable", () => {
    const file = path.join(dir, "stat")
    const read = (text: string) => {
      writeFileSync(file, text)
      return readCpuTimes(file)
    }
    expect(read("cpu  1 2 4 8 16 32 64 128 256 512\ncpu0 9 9 9 9 9 9 9 9 9 9\n"), "iowait is free for a run, niced time is not (T-P6-447), guest time is not counted twice").toEqual({ idle: 24, total: 255 })
    for (const text of ["", "intr 1 2 3 4 5 6 7 8\n", "cpu  1 2 3 4\n", "cpu  1 2 3 x 5 6 7 8\n"]) expect(read(text), text).toBe(null)
    expect(idleShare({ idle: 1, total: 4 }, { idle: 2, total: 8 })).toBe(0.25)
    expect(idleShare({ idle: 1, total: 4 }, { idle: 1, total: 4 })).toBe(null)
  })
  describe("runs of low weight", () => {
    const group = (name: string, weight: string, usage: number) => {
      mkdirSync(path.join(dir, "slice", name), { recursive: true })
      writeFileSync(path.join(dir, "slice", name, "cpu.weight"), `${weight}\n`)
      writeFileSync(path.join(dir, "slice", name, "cpu.stat"), `usage_usec ${usage}\nuser_usec 1\nsystem_usec 2\nnice_usec 400000\n`)
    }
    const low = (groups: Record<string, [weight: number, ticks: number]>) => new Map(Object.entries(groups).map(([name, [weight, ticks]]) => [name, { weight, ticks }]))
    const start = { idle: 0, total: 0 }

    it("reads the groups beside the run whose weight is at most a fifth of its own", () => {
      group("five.scope", "5", 1_000_000)
      group("twenty.scope", "20", 600_000)
      group("above.scope", "21", 1_000_000)
      group("normal.scope", "100", 1_000_000)
      group("idle-class.scope", "0", 1_000_000)
      group("empty.scope", "", 1_000_000)
      group("normal.scope/below.scope", "5", 1_000_000)
      mkdirSync(path.join(dir, "slice", "no-controller.scope"))
      writeFileSync(path.join(dir, "slice", "cpu.weight"), "5\n")
      expect(readLowWeight(path.join(dir, "slice")), "niced or not: its weight is what counts").toEqual(low({ "five.scope": [5, 100], "twenty.scope": [20, 60] }))
      expect(readLowWeight(path.join(dir, "no-such-slice"))).toEqual(new Map())
    })
    it("counts what the weights take from them, not all they use", () => {
      const yielded = (idle: number, before: ReturnType<typeof low>, after: ReturnType<typeof low>) => yieldedShare({ ...start, low: before }, { idle, total: 1000, low: after })
      expect(yielded(0, low({ a: [20, 0] }), low({ a: [20, 600] })), "a sixth of the 60 % stays with it").toBeCloseTo(0.5)
      expect(yielded(0, low({ a: [20, 0], b: [20, 0], c: [20, 0], d: [20, 0], e: [20, 0] }), low({ a: [20, 100], b: [20, 100], c: [20, 100], d: [20, 100], e: [20, 100] })), "five of them weigh as much as the run").toBeCloseTo(0.25)
      const ten = (busy: number, quiet: number) => low(Object.fromEntries([..."abcdefghij"].map((name, index) => [name, [20, index % 2 === 0 ? quiet : busy]])))
      expect(yielded(0, ten(0, 0), ten(80, 0.001)), "what quiet groups leave over goes to the busy ones too").toBeCloseTo(0.2)
      expect(yielded(500, low({ a: [20, 0] }), low({ a: [20, 50] })), "it needs less than its part: nothing to give").toBeCloseTo(0)
      expect(yielded(0, low({ a: [5, 10] }), low({ b: [5, 500] })), "a group that is in one reading only").toBe(0)
      expect(yielded(0, low({ a: [5, 500] }), low({ a: [5, 10] })), "another group of the same name").toBe(0)
      expect(yieldedShare(start, { idle: 0, total: 1000 }), "no groups were read").toBe(0)
      expect(yieldedShare({ ...start, low: low({ a: [5, 0] }) }, { ...start, low: low({ a: [5, 9] }) }), "no time passed").toBe(0)
    })
    it("a run starts on what they give, and waits when the same work has a normal weight", async () => {
      const cpu = processor(0.05)
      const reader = (share: number) => () => {
        const { idle, total } = cpu.read()
        return { idle, total, low: low({ a: [5, total * share] }) }
      }
      const slot = await guarded(reader(0.5), 60)
      expect(slot.measure).toMatch(/^5\.0 % of the processor was idle and 47\.4 % was used by runs of low weight that give way, over the last \d+ s$/)
      slot.release()
      await heldBackBy(/^5\.0 % of the processor was idle and 9\.3 % was used by runs of low weight that give way, over the last \d+ s, below 25\.0 %$/, (stoppable) => guarded(stoppable(reader(0.1)), 1, { settleMs: 0 }))
      await heldBackBy(/^5\.0 % of the processor was idle over the last \d+ s, below 25\.0 %$/, (stoppable) => guarded(stoppable(() => ({ ...cpu.read(), low: new Map() })), 1, { settleMs: 0 }))
    })
    it("memory that they hold is not free", async () => {
      const cpu = processor(0.05)
      const readCpu = () => {
        const { idle, total } = cpu.read()
        return { idle, total, low: low({ a: [5, total * 0.9] }) }
      }
      await heldBackBy(/^9\.0 GiB of memory available, below 10\.0 GiB/, (stoppable) => guarded(stoppable(readCpu), 1, { settleMs: 0, minMemory: 10, readMemory: () => 9 }))
    })
  })
  it("the meter forgets what is older than the window, and starts again after a failed reading", () => {
    let at = 0
    let cpu: { idle: number; total: number } | null = { idle: 0, total: 0 }
    const meter = idleMeter(20, () => cpu, () => at)
    const after = (ms: number, idle: number, busy: number) => {
      at += ms
      cpu = { idle: (cpu?.idle ?? 0) + idle, total: (cpu?.total ?? 0) + idle + busy }
      return meter()
    }
    expect(meter()).toEqual({ share: null, yielded: 0, ms: 0 })
    expect(after(19, 100, 0)).toEqual({ share: null, yielded: 0, ms: 19 })
    expect(after(1, 0, 100)).toEqual({ share: 0.5, yielded: 0, ms: 20 })
    expect(after(19, 0, 100)).toEqual({ share: 0, yielded: 0, ms: 20 })
    expect(after(20, 30, 10)).toEqual({ share: 0.75, yielded: 0, ms: 20 })
    cpu = null
    expect(meter()).toBe(null)
    expect(after(5, 1, 0)).toEqual({ share: null, yielded: 0, ms: 0 })
  })
})

describe("the kept readings of the processor and the memory (T-P6-656)", () => {
  const WINDOW = 20_000
  const file = () => path.join(slots, "cpu-readings.json")
  /** Readings of a machine with this idle share, taken so many seconds ago. */
  const kept = (share: number, ...ages: number[]) => keptWith(share, ages.map((age) => ({ age })))
  const keptWith = (share: number, readings: { age: number; free?: number; pressure?: number }[]) => {
    mkdirSync(slots, { recursive: true })
    writeFileSync(file(), JSON.stringify(readings.map(({ age, ...memory }) => ({ ...memory, at: Date.now() - age * 1000, cpu: { idle: (1000 - age) * 3200 * share, total: (1000 - age) * 3200, low: [] } }))))
  }
  /** One look of a run, never a second one: what it says when it may not start. */
  const look = (idleNow: number, extra: object = {}) =>
    acquireSlot({ dir: slots, kind: "suite", train: true, low: false, minIdle: 0.25, idleWindowMs: WINDOW, settleMs: 0, timeoutMs: 0, readCpu: () => ({ idle: idleNow * 3_200_000, total: 3_200_000 }), ...extra })
  /** Another run of a landing is live, and started so many seconds ago: without one, the first starts on a busy processor too. */
  const live = (seconds: number, extra: object = {}, name = "slot-suite-0") => {
    mkdirSync(path.join(slots, name), { recursive: true })
    writeFileSync(path.join(slots, name, "owner.json"), JSON.stringify({ token: name, pid: process.pid, host: os.hostname(), train: true, admittedAt: Date.now() - seconds * 1000, ...extra }))
  }
  const MEASURES = /next in the queue; measuring how much of the processor is idle/
  // The clock stands still: on a busy machine a reading of 24 s ago is one of 25 s ago when a run looks at it.
  beforeEach(() => void vi.useFakeTimers({ toFake: ["Date", "performance"] }))
  afterEach(() => void vi.useRealTimers())

  it("a recent good measurement: a landing starts at its first look", async () => {
    live(600)
    kept(0.4, 24, 12, 4)
    const slot = await look(0.4)
    expect(slot.measure).toBe("40.0 % of the processor was idle over the last 24 s")
    slot.release()
  })
  it("a recent bad one: it waits, and says so without a measurement of its own", async () => {
    live(600)
    kept(0.1, 24, 12, 4)
    await expect(look(0.1)).rejects.toThrow(/10\.0 % of the processor was idle over the last 24 s, below 25\.0 %/)
  })
  it.each([
    ["none", () => {}],
    ["an old one", () => kept(0.4, 50, 31)],
    ["one that covers no whole window", () => kept(0.4, 15, 4)],
    ["one from the future", () => kept(0.4, -30, -60)],
    ["one that cannot be read", () => (mkdirSync(slots, { recursive: true }), writeFileSync(file(), '[{"at": 1'))],
    ["one that is something else", () => (mkdirSync(slots, { recursive: true }), writeFileSync(file(), '{"at": 1}'))],
    ["one without numbers", () => (mkdirSync(slots, { recursive: true }), writeFileSync(file(), JSON.stringify([{ at: Date.now() - 24_000, cpu: { idle: "1", total: null } }])))],
  ])("%s: it measures", async (_, before) => {
    live(600)
    before()
    await expect(look(0.4)).rejects.toThrow(MEASURES)
  })
  it("one from before the last start does not count, but the start of a suite that stands back changes nothing", async () => {
    live(600)
    kept(0.4, 24, 12, 4)
    live(10, { train: false }, "slot-low-suite-0")
    ;(await look(0.4)).release()
    live(10)
    await expect(look(0.4)).rejects.toThrow(MEASURES)
  })
  it.each([
    ["free memory", { minMemory: 16, readMemory: () => 40 }, (free: number) => ({ free }), 40, 15.9, 16, /15\.9 GiB of memory available, below 16\.0 GiB/, "16.0 GiB of memory available"],
    ["memory pressure", { maxPressure: 0.1, readPressure: () => 0 }, (pressure: number) => ({ pressure }), 0, 0.101, 0.1, /10\.1 % of the last minute lost to waits for memory, above 10\.0 %/, "10.0 % of the last minute lost to waits for memory"],
  ] as const)("%s: the worst that was kept of the last 20 s counts, though it is good now", async (_, memory, of, good, bad, bound, refused, measure) => {
    live(600)
    keptWith(0.4, [{ age: 24, ...of(good) }, { age: 12, ...of(bad) }, { age: 4, ...of(good) }])
    await expect(look(0.4, memory)).rejects.toThrow(refused)
    await expect(look(0.4, { ...memory, train: false, low: true }), "a run that stands back").rejects.toThrow(refused)
    live(10) // a start makes nothing better: the memory of before it counts, and the processor is measured again
    await expect(look(0.4, { ...memory, minIdle: undefined }), "a landing looks at the memory alone").rejects.toThrow(refused)
    live(600)
    keptWith(0.4, [{ age: 24, ...of(bad) }, { age: 12, ...of(bound) }, { age: 4, ...of(good) }])
    const slot = await look(0.4, memory)
    expect(slot.measure).toBe(`40.0 % of the processor was idle over the last 24 s, ${measure}`)
    slot.release()
  })
  it("a full check and a run that stands back take them too, and for the second one only idle time counts (T-P6-703)", async () => {
    live(600, { train: false })
    live(600, { train: false }, "slot-low-suite-0")
    kept(0.4, 24, 12, 4)
    for (const low of [false, true]) (await look(0.4, { train: false, low })).release()
    // Now the machine is busy, and most of it with a group of a low weight.
    kept(0.1, 24, 12, 4)
    const group = (ticks: number) => [["low.scope", { weight: 5, ticks }]] as const
    const readings = JSON.parse(readFileSync(file(), "utf8"))
    writeFileSync(file(), JSON.stringify(readings.map((reading: { cpu: object }) => ({ ...reading, cpu: { ...reading.cpu, low: group(1000) } }))))
    const busy = { idle: 320_000, total: 3_200_000 }
    ;(await look(0.1, { train: false, readCpu: () => ({ ...busy, low: new Map(group(61_000)) }) })).release()
    await expect(look(0.1, { train: false, low: true, readCpu: () => busy })).rejects.toThrow(/10\.0 % of the processor was idle over the last 24 s, below 25\.0 %/)
  })
  it("a run adds its reading, with the groups of low weight, and drops the old ones; one of just now is enough", () => {
    const cpu = (idle: number) => ({ idle, total: 100, low: new Map([["low.scope", { weight: 5, ticks: idle }]]) })
    const read = (idle: number) => ({ readCpu: () => cpu(idle), readMemory: () => 40, readPressure: () => 0.01 })
    const ages = (now: number) => keptReadings(slots, WINDOW, now).map(({ age }) => age)
    keepReading(slots, WINDOW, read(1), 1_000_000)
    keepReading(slots, WINDOW, read(2), 1_001_000)
    expect(ages(1_001_000), "the second came too soon").toEqual([1000])
    keepReading(slots, WINDOW, read(3), 1_020_000)
    expect(keptReadings(slots, WINDOW, 1_020_000)).toEqual([{ age: 20_000, cpu: cpu(1), free: 40, pressure: 0.01 }, { age: 0, cpu: cpu(3), free: 40, pressure: 0.01 }])
    keepReading(slots, WINDOW, { ...read(3), readCpu: () => null }, 1_030_000)
    expect(ages(1_030_000), "nothing could be read").toEqual([30_000, 10_000])
    keepReading(slots, WINDOW, read(4), 1_041_000)
    expect(JSON.parse(readFileSync(file(), "utf8")).map(({ at }: { at: number }) => at)).toEqual([1_020_000, 1_041_000])
    expect(readdirSync(slots), "nothing else is left").toEqual(["cpu-readings.json"])
  })
  const unread = { readCpu: () => ({ idle: 1, total: 2 }), readMemory: () => null, readPressure: () => null }
  it("a kept reading from the future, of a clock that was set back, does not stop the others", () => {
    kept(0.4, -600)
    const now = Date.now()
    keepReading(slots, WINDOW, unread, now)
    expect(keptReadings(slots, WINDOW, now)).toEqual([{ age: 0, cpu: { idle: 1, total: 2, low: new Map() }, free: null, pressure: null }])
  })
  it("a reading that cannot be kept leaves no file", () => {
    mkdirSync(file(), { recursive: true }) // nothing can take this name
    expect(() => keepReading(slots, WINDOW, unread)).toThrow(/EISDIR|ENOTDIR|EEXIST/)
    expect(readdirSync(slots)).toEqual(["cpu-readings.json"])
  })
})

describe("the memory guard (T-P6-157)", () => {
  /** A suite that needs 10 GiB. `share` is the idle share of the processor, `memory.free` what is available. */
  const guarded = (share: number, memory: { free: number | null }, extra = {}) =>
    acquireSlot({ dir: slots, kind: "suite", minIdle: 0.25, idleWindowMs: 200, settleMs: 0, pollMs: 20, readCpu: processor(share).read, minMemory: 10, readMemory: () => memory.free, ...extra })
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

  it("an idle processor and little memory: the run waits, and starts when the memory is there", async () => {
    await heldBackBy(/^9\.9 GiB of memory available, below 10\.0 GiB \(it waits 15 min for that at most\)$/, (stoppable) => guarded(0.9, { free: 9.9 }, { readCpu: stoppable(processor(0.9).read) }))
    const memory = { free: 2 }
    const waiting = guarded(0.9, memory)
    await until(() => expect(reason()).toMatch(/^2\.0 GiB of memory available, below/))
    expect(names("slot-")).toEqual([])
    memory.free = 12
    const slot = await waiting
    expect(slot.measure).toMatch(/^90\.0 % of the processor was idle over the last \d+ s, 12\.0 GiB of memory available$/)
    slot.release()
  })
  it("enough of both: the run starts, also at the bound, and its slot record keeps both readings", async () => {
    const slot = await guarded(0.9, { free: 10 })
    const owner = JSON.parse(readFileSync(path.join(slots, slot.name, "owner.json"), "utf8"))
    expect(owner.measure).toMatch(/^90\.0 % of the processor was idle over the last \d+ s, 10\.0 GiB of memory available$/)
    expect(owner.waitsFor, "the reason of the wait is gone").toBe(null)
    slot.release()
  })
  it("enough of both does not end the pause after the previous start", async () => {
    const live = await guarded(0.9, { free: 30 })
    await heldBackBy(/started less than 40 s ago/, (stoppable) => guarded(0.9, { free: 30 }, { settleMs: undefined, readCpu: stoppable(processor(0.9).read) }))
    live.release()
  })
  it("memory does not replace the processor: a busy one holds the run back", async () => {
    await heldBackBy(/^10\.0 % of the processor was idle over the last \d+ s, below 25\.0 %$/, (stoppable) => guarded(0.1, { free: 60 }, { readCpu: stoppable(processor(0.1).read) }))
  })
  it("memory that cannot be read: the processor alone decides", async () => {
    const readMemory = () => readAvailableMemory(path.join(dir, "no-such-file"))
    const slot = await guarded(0.9, { free: null }, { readMemory })
    expect(slot.measure).toMatch(/^90\.0 % of the processor was idle over the last \d+ s$/)
    slot.release()
    await heldBackBy(/below 25\.0 %/, (stoppable) => guarded(0.1, { free: null }, { readMemory, readCpu: stoppable(processor(0.1).read) }))
  })
  it("where the load average replaces the processor times, memory still counts", async () => {
    const unreadable = { readCpu: () => null, readLoad: () => 1 }
    await expect(guarded(0, { free: 3 }, { ...unreadable, timeoutMs: 100 })).rejects.toThrow(/3\.0 GiB of memory available, below/)
    const slot = await guarded(0, { free: 30 }, unreadable)
    expect(slot.measure).toBe("the 1-minute load is 1.0, 30.0 GiB of memory available")
    slot.release()
  })
  it("a run reads the memory while others are ahead of it: a low reading counts for a whole window", async () => {
    const first = await acquireSlot({ dir: slots, kind: "full" })
    const began = performance.now()
    let lastLow: number | null = null
    // The way is free at the moment of a low reading, and every later one is high. The window counts from that reading, on the clock of the queue: a busy machine makes the wait longer, never shorter (T-P6-747).
    const readMemory = () => {
      if (lastLow !== null) return 50
      if (performance.now() - began >= 800) {
        lastLow = performance.now()
        first.release()
      }
      return 1
    }
    const second = await guarded(0.9, { free: null }, { kind: "full", idleWindowMs: 600, readMemory })
    expect(performance.now() - lastLow!).toBeGreaterThan(600)
    second.release()
  })
  it("memory that never comes back: the run starts after the longest wait, and its readings say so", async () => {
    const queued = Date.now()
    const slot = await guarded(0.9, { free: 2 }, { memoryWaitMs: 600 })
    expect(Date.now() - queued).toBeGreaterThanOrEqual(790) // one window, then the wait
    expect(slot.measure).toMatch(/, 2\.0 GiB of memory available, below 10\.0 GiB after a wait of 0\.01 min$/)
    slot.release()
  })
  it("only the time in which memory alone holds the run back counts for the longest wait", async () => {
    const cpu = processor(0)
    const waiting = guarded(0, { free: 2 }, { readCpu: cpu.read, memoryWaitMs: 600 })
    await pause(1000)
    cpu.state.share = 1
    const idle = Date.now()
    const slot = await waiting
    expect(Date.now() - idle).toBeGreaterThanOrEqual(590)
    slot.release()
  })
  const train = () => path.join(slots, "wait-train")
  /** A live suite whose start was a moment ago. */
  const justStarted = () => {
    mkdirSync(path.join(slots, ".started"), { recursive: true })
    writeFileSync(path.join(slots, ".started", "owner.json"), JSON.stringify({ token: "live", pid: process.pid, host: os.hostname(), admittedAt: Date.now() }))
    renameSync(path.join(slots, ".started"), path.join(slots, "slot-suite-0"))
  }
  it.each([
    ["the processor is busy", /below 25\.0 %/, (cpu: { share: number }) => (cpu.share = 0), (cpu: { share: number }) => (cpu.share = 1)],
    ["the processor is busy and the memory is there", /below 25\.0 %/, (cpu: { share: number }, memory: { free: number }) => ([cpu.share, memory.free] = [0, 50]), (cpu: { share: number }, memory: { free: number }) => ([cpu.share, memory.free] = [1, 2])],
    [
      "a train is ahead",
      /^null$/,
      () => {
        mkdirSync(path.join(slots, ".train"))
        writeFileSync(path.join(slots, ".train", "owner.json"), JSON.stringify({ token: "train", kind: "suite", train: true, pid: process.pid, host: os.hostname(), startedAt: Date.now() }))
        renameSync(path.join(slots, ".train"), train())
      },
      () => rmSync(train(), { recursive: true }),
    ],
    ["the previous run has just started", /started less than 40 s ago/, () => justStarted(), () => rmSync(path.join(slots, "slot-suite-0"), { recursive: true })],
    ["the load average is above its limit", /above 24/, (cpu: { load: number }) => (cpu.load = 100), (cpu: { load: number }) => (cpu.load = 1)],
  ])("the longest wait stands still while %s", async (name, other, begin, end) => {
    const cpu = processor(1)
    const state = Object.assign(cpu.state, { load: 1 })
    const readCpu = name.startsWith("the load average") ? () => null : cpu.read
    const memory = { free: 2 }
    const queued = Date.now()
    const waiting = guarded(1, memory, { readCpu, readLoad: () => state.load, settleMs: undefined, memoryWaitMs: 1500 })
    await until(() => expect(reason()).toMatch(/of memory available/))
    begin(state, memory)
    await until(() => expect(reason()).toMatch(other))
    const before = Date.now() - queued // memory alone held the run back for less than this
    await pause(2000)
    end(state, memory)
    const again = Date.now()
    const slot = await waiting
    expect(before + Date.now() - again).toBeGreaterThanOrEqual(1490)
    slot.release()
  }, 30_000)
  it("the longest wait adds up over interruptions, so a processor that is busy now and then cannot make it endless", async () => {
    let load = 1
    const waiting = guarded(0, { free: 2 }, { readCpu: () => null, readLoad: () => load, memoryWaitMs: 600, timeoutMs: 15_000 })
    for (let round = 0; round < 20 && reason() !== "started"; round++) {
      load = 1
      await until(() => expect(reason()).toMatch(/of memory available|started/))
      await pause(150)
      load = 100
      await until(() => expect(reason()).toMatch(/above 24|started/))
    }
    expect(reason()).toBe("started")
    const slot = await waiting
    expect(slot.measure).toMatch(/after a wait of 0\.01 min$/)
    slot.release()
  }, 30_000)
  it("a wait for memory that is used up does not lift the other conditions", async () => {
    await heldBackBy(/below 25\.0 %/, (stoppable) => guarded(0.1, { free: 2 }, { memoryWaitMs: 0, readCpu: stoppable(processor(0.1).read) }))
    justStarted()
    await heldBackBy(/started less than 40 s ago/, (stoppable) => guarded(0.9, { free: 2 }, { memoryWaitMs: 0, settleMs: undefined, readCpu: stoppable(processor(0.9).read) }))
  })
  it("reads MemAvailable in GiB; anything else is unreadable", () => {
    const file = path.join(dir, "meminfo")
    const read = (text: string) => {
      writeFileSync(file, text)
      return readAvailableMemory(file)
    }
    expect(read("MemTotal:       65455672 kB\nMemFree:         1048576 kB\nMemAvailable:   25690112 kB\n")).toBe(24.5)
    for (const text of ["", "MemFree: 1048576 kB\n", "MemAvailable: x kB\n"]) expect(read(text), text).toBe(null)
  })
  it("the meter gives the lowest reading of the window, and starts again after a failed reading", () => {
    let at = 0
    let free: number | null = 5
    const meter = memoryMeter(20, () => free, () => at)
    const after = (ms: number, next: number | null) => {
      at += ms
      free = next
      return meter()
    }
    expect([meter(), after(10, 30), after(10, 20), after(1, 25), after(19, 25), after(1, 40)]).toEqual([5, 5, 5, 20, 20, 25])
    expect([after(1, null), after(1, 60)]).toEqual([null, 60])
  })
})

describe("the memory beside live suites (T-P6-433)", () => {
  /** Live runs whose owner cannot be read: they count. */
  const live = (...names: string[]) => {
    for (const name of names) {
      mkdirSync(path.join(slots, name), { recursive: true })
      writeFileSync(path.join(slots, name, "owner.json"), "")
    }
  }
  const guarded = (kind: string, free: () => number) =>
    acquireSlot({ dir: slots, kind, maxLoad: 24, readLoad: () => 0, settleMs: 0, pollMs: 20, idleWindowMs: 100, minMemory: 10, memoryPerLiveSuite: 4, readMemory: free, timeoutMs: 15_000 })

  it("a suite needs more for each suite that is live, whose peak may still come", async () => {
    live("slot-full-0", "slot-suite-0", "slot-suite-1")
    await heldBackBy(/^17\.9 GiB of memory available, below 18\.0 GiB/, (stoppable) => guarded("suite", stoppable(() => 17.9)))
    const slot = await guarded("suite", () => 18)
    expect(slot.name).toBe("slot-suite-2")
    slot.release()
  })
  it("a live suite that says what it may take counts with that, less what it holds by now (T-P6-703)", async () => {
    live("slot-suite-0", "slot-suite-1", "slot-suite-2")
    writeFileSync(path.join(slots, "slot-suite-0/owner.json"), JSON.stringify({ mayTake: 12, group: 77 }))
    writeFileSync(path.join(slots, "slot-suite-1/owner.json"), JSON.stringify({ mayTake: 12 })) // it has not begun
    const memoryOf = (group: number) => (group === 77 ? 9 : Number.NaN)
    const start = (free: () => number, held = memoryOf) => acquireSlot({ dir: slots, kind: "suite", settleMs: 0, pollMs: 20, idleWindowMs: 100, minMemory: 10, memoryPerLiveSuite: 4, readMemory: free, memoryOf: held, timeoutMs: 15_000 })
    await heldBackBy(/^28\.9 GiB of memory available, below 29\.0 GiB/, (stoppable) => start(stoppable(() => 28.9)))
    ;(await start(() => 29)).release()
    // It holds more than it said: the others do not get that as room.
    ;(await start(() => 26, () => 20)).release()
    await heldBackBy(/^25\.9 GiB of memory available, below 26\.0 GiB/, (stoppable) => start(stoppable(() => 25.9), () => 20))
  })
  it("the quick checks of a gate, which stand in no slot, count with what they may still take, until they or their gate are gone (T-P6-733)", async () => {
    const start = (kind: string, free: () => number) => acquireSlot({ dir: slots, kind, settleMs: 0, pollMs: 20, idleWindowMs: 60, minMemory: 16, memoryPerLiveSuite: 4, readMemory: free, memoryOf: (group: number) => (group === 77 ? 1.5 : 0.5), timeoutMs: 15_000 })
    const note = noteBeside(QUICK_MEMORY, "the quick checks of a gate", slots)
    await heldBackBy(/^20\.4 GiB of memory available, below 20\.5 GiB/, (stoppable) => start("suite", stoppable(() => 20.4)))
    ;(await start("suite", () => 20.5)).release()
    expect(describeQueue(slots)).toEqual([`beside: pid ${process.pid} the quick checks of a gate`])
    // What runs by now is in what is available already.
    note.holds([77, 78])
    await heldBackBy(/^18\.4 GiB of memory available, below 18\.5 GiB/, (stoppable) => start("full", stoppable(() => 18.4)))
    ;(await start("suite", () => 18.5)).release()
    note.holds([77, 77, 77, 77])
    ;(await start("suite", () => 16)).release() // they hold more than was said: nobody gets that as room
    note.holds([])
    const waiting = start("suite", () => 16)
    await until(() => expect(reason()).toMatch(/^16\.0 GiB of memory available, below 20\.5 GiB/))
    note.end()
    ;(await waiting).release()
    // A killed gate leaves its note, which the next run in the queue removes.
    mkdirSync(path.join(slots, "beside-1-ab"))
    writeFileSync(path.join(slots, "beside-1-ab/owner.json"), JSON.stringify({ mayTake: QUICK_MEMORY, groups: [], token: "t", host: os.hostname(), pid: 2 ** 22 + 1 })) // no process has that number
    const left = () => readdirSync(slots).filter((name) => name.startsWith("beside-"))
    expect(left()).toHaveLength(1)
    ;(await start("suite", () => 16)).release()
    expect(left()).toEqual([])
  })
  it("the note of the quick checks goes away in one step: a gate that is killed at that moment leaves none that nobody clears (T-P6-747)", async () => {
    // The removal is killed after the owner is gone and before the folder is.
    const killed = `
      import fs from "node:fs"
      import { syncBuiltinESMExports } from "node:module"
      import { noteBeside } from ${JSON.stringify(path.resolve("scripts/lib/check-slots.mjs"))}
      const note = noteBeside(1, "the quick checks of a gate", process.env.DIR)
      fs.rmSync = (folder) => {
        fs.unlinkSync(folder + "/owner.json")
        process.kill(process.pid, "SIGKILL")
      }
      syncBuiltinESMExports()
      note.end()
    `
    const gate = spawnSync(process.execPath, ["--input-type=module", "-e", killed], { env: { ...process.env, DIR: slots }, encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" })
    expect(gate.error, "past the limit").toBeUndefined()
    expect(gate.signal, gate.stderr).toBe("SIGKILL")
    expect(readdirSync(slots)).toEqual([expect.stringMatching(new RegExp(`^\\.tmp-${gate.pid}-`))])
    ;(await acquireSlot({ dir: slots, kind: "suite", train: true, timeoutMs: 0 })).release()
    expect(readdirSync(slots).filter((name) => name !== "gate")).toEqual([])
  })
  it("a run that looks at the memory alone waits neither for an idle processor nor for the start before it, and waits for the memory (T-P6-703)", async () => {
    const memory = { free: 30 }
    const start = () => acquireSlot({ dir: slots, kind: "suite", train: true, low: false, pollMs: 20, idleWindowMs: 100, minMemory: 10, memoryPerLiveSuite: 4, readMemory: () => memory.free, readLoad: () => 1000, timeoutMs: 15_000 })
    const first = await start()
    const second = await start()
    expect([first.name, second.name, second.measure]).toEqual(["slot-suite-0", "slot-suite-1", "30.0 GiB of memory available"])
    memory.free = 17
    const third = start()
    await until(() => expect(reason()).toMatch(/^17\.0 GiB of memory available, below 18\.0 GiB/))
    memory.free = 18
    for (const slot of [first, second, await third]) slot.release()
  })
  it("a full check counts them in the same way (T-P6-799)", async () => {
    live("slot-suite-0")
    await heldBackBy(/^13\.9 GiB of memory available, below 14\.0 GiB/, (stoppable) => guarded("full", stoppable(() => 13.9)))
    ;(await guarded("full", () => 14)).release()
    writeFileSync(path.join(slots, "slot-suite-0/owner.json"), JSON.stringify({ mayTake: 12 }))
    await heldBackBy(/^21\.9 GiB of memory available, below 22\.0 GiB/, (stoppable) => guarded("full", stoppable(() => 21.9)))
  })
})

describe("the memory pressure (T-P6-282)", () => {
  /** A suite on an idle processor that may start while at most a tenth of the last minute was lost; it needs 10 GiB where a row gives the memory. */
  const guarded = (state: { pressure: number | null }, extra = {}) =>
    acquireSlot({ dir: slots, kind: "suite", minIdle: 0.25, idleWindowMs: 200, settleMs: 0, pollMs: 20, readCpu: processor(0.9).read, maxPressure: 0.1, readPressure: () => state.pressure, ...extra })
  const idle = "90\\.0 % of the processor was idle over the last \\d+ s"

  it("an idle processor, enough memory and a machine that waits for its swap: the run waits, and starts when the pressure is gone", async () => {
    const enough = { minMemory: 10, readMemory: () => 30 }
    await heldBackBy(/^20\.5 % of the last minute lost to waits for memory, above 10\.0 % \(it waits 15 min for that at most\)$/, (stoppable) => guarded({ pressure: 0.2052 }, { ...enough, readCpu: stoppable(processor(0.9).read) }))
    const state = { pressure: 0.11 }
    const waiting = guarded(state, enough)
    await until(() => expect(reason()).toMatch(/^11\.0 % of the last minute lost/))
    expect(names("slot-")).toEqual([])
    state.pressure = 0.02
    const slot = await waiting
    expect(slot.measure).toMatch(new RegExp(`^${idle}, 30\\.0 GiB of memory available, 2\\.0 % of the last minute lost to waits for memory$`))
    slot.release()
  })
  it("a run starts at the bound, which is a tenth of the minute", async () => {
    expect(MAX_START_PRESSURE).toBe(0.1)
    const slot = await guarded({ pressure: 0.1 })
    expect(slot.measure).toMatch(new RegExp(`^${idle}, 10\\.0 % of the last minute lost to waits for memory$`))
    slot.release()
  })
  it("a pressure that cannot be read changes nothing: the processor and the memory decide", async () => {
    const readPressure = () => readMemoryPressure(path.join(dir, "no-such-file"))
    const slot = await guarded({ pressure: null }, { readPressure, minMemory: 10, readMemory: () => 10 })
    expect(slot.measure).toMatch(new RegExp(`^${idle}, 10\\.0 GiB of memory available$`))
    slot.release()
    await heldBackBy(/^9\.0 GiB of memory available, below 10\.0 GiB \(it waits/, (stoppable) => guarded({ pressure: null }, { readPressure, minMemory: 10, readMemory: stoppable(() => 9) }))
  })
  it("memory that cannot be read does not lift the pressure", async () => {
    await heldBackBy(/^30\.0 % of the last minute lost to waits for memory, above/, (stoppable) => guarded({ pressure: 0.3 }, { minMemory: 10, readMemory: () => null, readCpu: stoppable(processor(0.9).read) }))
  })
  it("where the load average replaces the processor times, the pressure still counts", async () => {
    const unreadable = { readCpu: () => null, readLoad: () => 1 }
    await expect(guarded({ pressure: 0.3 }, { ...unreadable, timeoutMs: 100 })).rejects.toThrow(/30\.0 % of the last minute lost/)
    const slot = await guarded({ pressure: 0 }, unreadable)
    expect(slot.measure).toBe("the 1-minute load is 1.0, 0.0 % of the last minute lost to waits for memory")
    slot.release()
  })
  it("a pressure that does not end: the run starts after the longest wait, and its readings say so", async () => {
    const queued = Date.now()
    const slot = await guarded({ pressure: 0.4 }, { memoryWaitMs: 600 })
    expect(Date.now() - queued).toBeGreaterThanOrEqual(790) // one window, then the wait
    expect(slot.measure).toMatch(/, 40\.0 % of the last minute lost to waits for memory, above 10\.0 % after a wait of 0\.01 min$/)
    slot.release()
  })
  it("little memory and pressure share one longest wait, and the reason names what is lacking now", async () => {
    // The clock on which the queue adds up the wait goes on by nine minutes at once. Two such jumps end one wait of ten minutes, and no wait of a reason by itself (T-P6-747).
    const clock = performance.now.bind(performance)
    let ahead = 0
    vi.spyOn(performance, "now").mockImplementation(() => clock() + ahead)
    const state = { pressure: 0.4, free: 2 }
    const waiting = guarded(state, { minMemory: 10, readMemory: () => state.free, memoryWaitMs: 600_000, timeoutMs: 20_000 })
    await until(() => expect(reason()).toMatch(/^2\.0 GiB of memory available, below 10\.0 GiB and 40\.0 % of the last minute lost to waits for memory, above 10\.0 % \(it waits/))
    state.pressure = 0
    await until(() => expect(reason()).toMatch(/^2\.0 GiB of memory available, below 10\.0 GiB \(it waits/))
    ahead += 540_000
    state.pressure = 0.4
    await until(() => expect(reason()).toMatch(/ and 40\.0 % of the last minute lost/))
    state.free = 30
    await until(() => expect(reason(), "nine minutes are no ten").toMatch(/^40\.0 % of the last minute lost to waits for memory, above 10\.0 % \(it waits/))
    ahead += 540_000
    const slot = await waiting
    expect(slot.measure).toMatch(/, 40\.0 % of the last minute lost to waits for memory, above 10\.0 % after a wait of/)
    slot.release()
  }, 30_000)
  it("little memory and pressure that both do not end: the run starts after the longest wait, and its readings name both", async () => {
    const slot = await guarded({ pressure: 0.4 }, { minMemory: 10, readMemory: () => 2, memoryWaitMs: 600, timeoutMs: 15_000 })
    expect(slot.measure).toMatch(/, 2\.0 GiB of memory available, below 10\.0 GiB, 40\.0 % of the last minute lost to waits for memory, above 10\.0 % after a wait of 0\.01 min$/)
    slot.release()
  }, 30_000)
  it("a wait for the pressure that is used up does not lift the other conditions", async () => {
    await heldBackBy(/^10\.0 % of the processor was idle .*, below 25\.0 %$/, (stoppable) => guarded({ pressure: 0.4 }, { memoryWaitMs: 0, readCpu: stoppable(processor(0.1).read) }))
    const live = await acquireSlot({ dir: slots, kind: "suite" })
    live.update({ admittedAt: Date.now() })
    await heldBackBy(/started less than 40 s ago/, (stoppable) => guarded({ pressure: 0.4 }, { memoryWaitMs: 0, settleMs: undefined, readCpu: stoppable(processor(0.9).read) }))
    live.release()
  })
  it("a suite does not start beside a live full check while the pressure is high", async () => {
    const full = await acquireSlot({ dir: slots, kind: "full" })
    await heldBackBy(/^20\.0 % of the last minute lost/, (stoppable) => guarded({ pressure: 0.2 }, { readCpu: stoppable(processor(0.9).read) }))
    const suite = await guarded({ pressure: 0.05 })
    for (const slot of [suite, full]) slot.release()
  })
  it("reads the share of the last minute in which nothing went on; anything else is unreadable", () => {
    const file = path.join(dir, "pressure")
    const read = (text: string) => {
      writeFileSync(file, text)
      return readMemoryPressure(file)
    }
    const some = "some avg10=41.00 avg60=42.00 avg300=43.00 total=4\n"
    expect(read(`${some}full avg10=11.00 avg60=12.50 avg300=13.00 total=1\n`)).toBe(0.125)
    expect(read(`${some}full avg10=11.00 avg60=0.00 avg300=13.00 total=1\n`)).toBe(0)
    for (const text of ["", some, "full avg10=1.00 avg300=1.00 total=1\n", "full avg10=1.00 avg60=x avg300=1.00 total=1\n"]) expect(read(text), text).toBe(null)
  })
})

describe("one queue for the machine", () => {
  it("the default directory does not follow TMPDIR, which differs per worktree", () => {
    expect(defaultSlotDir({ TMPDIR: "/a" })).toBe(path.join(os.homedir(), ".local/state/tsl-check-slots"))
    expect(defaultSlotDir({ XDG_STATE_HOME: "/state" })).toBe("/state/tsl-check-slots")
    expect(defaultSlotDir({ XDG_STATE_HOME: "relative" })).toBe(path.join(os.homedir(), ".local/state/tsl-check-slots"))
    expect(defaultSlotDir({ TSL_SLOT_DIR: "/own", XDG_STATE_HOME: "/state" })).toBe("/own")
  })
  it("an unknown kind is refused", async () => {
    await expect(acquireSlot({ dir: slots, kind: "huge" })).rejects.toThrow(/run kind must be one of full, suite, got "huge"/)
  })
})

describe("the weight of a full check (T-P6-799)", () => {
  it("is lower for a stated time, and not once the last answer about main is an hour old, or when there is none", () => {
    const now = 10_000_000_000
    const minutes = (count: number) => count * 60_000
    expect(lowerUntil(now, null)).toBeLessThan(now)
    expect(lowerUntil(now, now)).toBe(now + FULL_BOUND_MS)
    expect(lowerUntil(now, now - ANSWER_MAX_MS + minutes(10)), "the answer gets old while it runs").toBe(now + minutes(10))
    expect(lowerUntil(now, now - ANSWER_MAX_MS)).toBe(now)
    expect([FULL_BOUND_MS, ANSWER_MAX_MS]).toEqual([minutes(30), minutes(60)])
  })
  it("a note that cannot be read, or one from the future, is no answer", () => {
    mkdirSync(slots, { recursive: true })
    expect(lastAnswer(slots)).toBe(null)
    for (const [text, now, answer] of [["{", 5, null], ["null", 5, null], ['{"at":"x"}', 5, null], ['{"at":7}', 5, null], ['{"at":3}', 5, 3]] as const) {
      writeFileSync(path.join(slots, "main-answer.json"), text)
      expect(lastAnswer(slots, now), text).toBe(answer)
    }
  })
})
