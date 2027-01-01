import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, expect, it } from "vitest"
import { AGAIN_MS, DUE_MS, FULL_MS, isOverdue, keepMix, LATE_MS, listOf, MAX_WITHOUT_RECORD, mayBeListed, mustRun, neighbours, nextPart, noteCompared, noteFull, noteWrong, readNet, stateOf, writeNet } from "../scripts/lib/net.mjs"
import { fractions } from "./support/random.ts"

/** T-P6-749: what the net under the records has compared, and what its next part is. The commands: tests/test-reuse-commands.test.ts. */

const NOW = 1_800_000_000_000
const ago = (ms: number) => ({ at: NOW - ms })
let dir: string
beforeEach(() => void (dir = mkdtempSync(path.join(os.tmpdir(), "tsl-net-"))))
afterEach(() => rmSync(dir, { recursive: true, force: true }))

it("the net is full when every file in use and the check-steps were compared within 30 hours", () => {
  const net = { files: { a: ago(FULL_MS), b: ago(1) }, steps: NOW - FULL_MS }
  const inUse = ["a", "b"]
  expect(stateOf(net, { inUse }, NOW)).toEqual({ compared: 2, open: [], without: [], listed: 0, steps: FULL_MS, oldest: FULL_MS, isFull: true, isLate: false })
  expect(stateOf(net, { inUse }, NOW + 1)).toMatchObject({ compared: 1, open: ["a"], isFull: false })
  expect(stateOf({ ...net, steps: NOW - FULL_MS - 1 }, { inUse }, NOW).isFull, "the check-steps").toBe(false)
  expect(stateOf({ files: net.files }, { inUse }, NOW).isFull, "no check-steps").toBe(false)
  expect(stateOf(net, { inUse: [] }, NOW).isFull, "nothing to compare").toBe(false)
})

it("a file without a usable record holds nothing open, for it runs in every check; one whose record is too old or was wrong does, and so do too many (T-P6-791)", () => {
  const net = { files: { a: ago(1) }, steps: NOW }
  const without = (file: string, holds = false) => ({ file, why: "an input changed", holds })
  const state = (...unknown: ReturnType<typeof without>[]) => stateOf(readNet(dir).files.a === undefined ? net : readNet(dir), { inUse: ["a"], unknown }, NOW)
  expect(state(without("c"))).toMatchObject({ open: [], without: [without("c")], isFull: true })
  expect(state(without("c"), without("d", true))).toMatchObject({ open: ["d"], without: [without("c")], isFull: false })
  // The most that the net counted on the day of this rule. Not to be raised without the reason of each file.
  expect(MAX_WITHOUT_RECORD).toBe(46)
  const many = Array.from({ length: 47 }, (_, at) => without(`f${at}`))
  expect([state(...many.slice(1)).isFull, state(...many).isFull]).toEqual([true, false])
  // Wrong stays wrong until a record of the file held, also when it was compared a moment before.
  writeNet(dir, (next: object) => Object.assign(next, net))
  noteCompared(dir, ["c"], NOW)
  noteWrong(dir, "c", NOW)
  expect(state(without("c"))).toMatchObject({ open: ["c"], isFull: false })
  expect(stateOf(readNet(dir), { inUse: ["a", "c"] }, NOW), "with a new record").toMatchObject({ open: ["c"], isFull: false })
  noteCompared(dir, ["c"], NOW)
  expect(state(without("c")).isFull).toBe(true)
})

it("a file is late 36 hours after its last comparison, or after it was first missed; a new one is only open", () => {
  const late = (file: object) => stateOf({ files: { a: file }, full: NOW }, { inUse: ["a"] }, NOW)
  expect(late(ago(LATE_MS))).toMatchObject({ isLate: true, oldest: LATE_MS })
  expect(late(ago(LATE_MS - 1)).isLate).toBe(false)
  expect(late({ since: NOW - LATE_MS }).isLate).toBe(true)
  expect(late({ since: NOW })).toMatchObject({ isLate: false, open: ["a"] })
  expect(stateOf({ files: {}, steps: NOW - LATE_MS }, { inUse: [] }, NOW).isLate, "the check-steps").toBe(true)
})

it("30 hours after the net was full a part is late for what is open, for at 36 the complete check is due; while nothing is open it is not (T-P6-817)", () => {
  const late = (full: number | undefined, file: object, steps = NOW) => stateOf({ files: { a: file }, steps, ...(full === undefined ? {} : { full }) }, { inUse: ["a"] }, NOW).isLate
  const missed = { since: NOW }
  expect([late(NOW - FULL_MS, missed), late(NOW - FULL_MS + 1, missed)]).toEqual([true, false])
  expect(late(undefined, missed), "never full").toBe(true)
  expect(late(NOW - FULL_MS, ago(1)), "nothing is open").toBe(false)
  expect(late(NOW - FULL_MS, ago(1), NOW - FULL_MS - 1), "the check-steps").toBe(true)
  // And it has something to take.
  expect(nextPart({ files: { a: missed } }, ["a"], { now: NOW, draw: fractions(1), budgetMs: 1, msOf: () => 1, atOnce: 4 })).toEqual(["a"])
})

it("at the end of a complete check any number of files may be without a record, up to a tenth of all with those that are on the list; for a part it is 46 (T-P6-817)", () => {
  const many = (count: number) => Array.from({ length: count }, (_, at) => ({ file: `f${at}`, why: "an input changed", holds: false }))
  const net = { files: { a: ago(1) }, steps: NOW }
  const full = (count: number, more: object = {}, state: object = net) => stateOf(state, { inUse: ["a"], unknown: many(count), all: 1290, ...more }, NOW).isFull
  expect([mayBeListed(1290), mayBeListed(100)]).toEqual([129, MAX_WITHOUT_RECORD])
  expect([full(47), full(47, { complete: true }), full(129, { complete: true }), full(130, { complete: true })]).toEqual([false, true, true, false])
  const listed = { files: { a: { ...ago(1), runs: NOW } }, steps: NOW }
  expect([full(128, { complete: true }, listed), full(129, { complete: true }, listed)], "a file with a record that is on the list counts too").toEqual([true, false])
  const unknown = [{ file: "b", why: "its record is too old", holds: true }]
  expect(full(0, { complete: true, unknown }), "an old record that did not hold").toBe(false)
  expect(full(0, { complete: true }, { ...net, files: { ...net.files, f0: { since: NOW, wrong: NOW } } }), "gone from the tree").toBe(true)
  expect(full(1, { complete: true }, { ...net, files: { ...net.files, f0: { since: NOW, wrong: NOW } } }), "a wrong record").toBe(false)
})

it("a time that lies ahead is no comparison: the clock was put back", () => {
  expect(stateOf({ files: { a: { at: NOW + 1 } }, steps: NOW }, { inUse: ["a"] }, NOW)).toMatchObject({ compared: 0, open: ["a"] })
})

it("the check of main is the complete one 36 hours after the net was full, and not again soon after one that found nothing to compare", () => {
  expect(isOverdue(dir, NOW), "never full").toBe(true)
  writeNet(dir, (net: object) => Object.assign(net, { full: NOW }))
  expect([isOverdue(dir, NOW + LATE_MS - 1), isOverdue(dir, NOW + LATE_MS)]).toEqual([false, true])
  writeNet(dir, (net: object) => Object.assign(net, { tried: NOW + LATE_MS }))
  expect([isOverdue(dir, NOW + LATE_MS + AGAIN_MS - 1), isOverdue(dir, NOW + LATE_MS + AGAIN_MS)]).toEqual([false, true])
})

it("notes keep what others noted; those that cannot be read are empty, so all is compared again", () => {
  noteCompared(dir, ["a", "b"], NOW)
  noteCompared(dir, ["b"], NOW + 1)
  expect(readNet(dir)).toEqual({ files: { a: { at: NOW }, b: { at: NOW + 1 } } })
  for (const text of ["{", "null", '{"files":{"a":{"at":"soon"}}}']) {
    writeFileSync(path.join(dir, "net.json"), text)
    expect(readNet(dir), text).toEqual({ files: {} })
  }
})

it("a file that the net had no record of has to run until a comparison held, and is due at once; a note that cannot be read opens the net (T-P6-791)", () => {
  writeNet(dir, (net: { files: object }) => {
    net.files = { a: ago(1), b: ago(1) }
    noteFull(net, ["b", "c"], NOW)
  })
  expect(mustRun(dir)).toEqual(new Set(["b", "c"]))
  expect(listOf(dir)).toEqual(new Map([["b", NOW], ["c", NOW]]))
  expect(readNet(dir).files, "when it was compared stays").toEqual({ a: ago(1), b: { ...ago(1), runs: NOW }, c: { runs: NOW } })
  expect(nextPart(readNet(dir), ["a", "b"], { now: NOW, draw: fractions(1), budgetMs: 1000, msOf: () => 1 })).toEqual(["b"])
  const again = readNet(dir)
  noteFull(again, ["c"], NOW + 5)
  expect(again.files.c, "since when it is on the list stays").toEqual({ runs: NOW })
  noteWrong(dir, "c", NOW)
  noteCompared(dir, ["b"], NOW)
  expect([...mustRun(dir)], "wrong is no comparison that held").toEqual(["c"])
  noteCompared(dir, ["c"], NOW)
  expect(mustRun(dir).size).toBe(0)
  expect(isOverdue(dir, NOW)).toBe(false)
  writeFileSync(path.join(dir, "net.json"), '{"files":{"c":{"runs":"soon"}}}')
  expect([mustRun(dir).size, isOverdue(dir, NOW)]).toEqual([0, true])
})

it("a part takes the files that hold the net open first, the longest wait first, then a draw among those that are due, and no other", () => {
  const net = { files: { fresh: ago(DUE_MS - 1), due1: ago(DUE_MS), due2: ago(FULL_MS), old: ago(FULL_MS + 1), older: ago(FULL_MS + 2), missed: { since: NOW - FULL_MS - 3 } } }
  const inUse = ["fresh", "due1", "due2", "old", "older", "missed"]
  const part = (seed: number, budgetMs = 1000) => nextPart(net, inUse, { now: NOW, draw: fractions(seed), budgetMs, msOf: () => 1 })
  expect(part(1).slice(0, 3)).toEqual(["missed", "older", "old"])
  expect([...part(1)].sort()).toEqual(["due1", "due2", "missed", "old", "older"])
  expect(part(1), "the seed says the draw").toEqual(part(1))
  expect(new Set(Array.from({ length: 20 }, (_, seed) => part(seed).at(-1))), "another seed, another draw").toEqual(new Set(["due1", "due2"]))
  expect(part(1, 2)).toEqual(["missed", "older"])
  expect(part(1, 0), "one that is longer than a part goes alone").toEqual(["missed"])
})

it("beside a landing a part is what is late and begins at once: a file of features/ alone, for vitest runs it after all others (T-P6-749)", () => {
  const late = (hours: number) => ago(LATE_MS + hours * 3_600_000)
  const inUse = ["open", "due", "a", "b", "c", "d", "e", "features/x.steps.test.ts"]
  const part = (scenario: number, atOnce = 4) =>
    nextPart({ files: { open: ago(FULL_MS + 1), due: ago(DUE_MS), a: late(1), b: late(2), c: late(3), d: late(4), e: late(5), "features/x.steps.test.ts": late(scenario) } }, inUse, { now: NOW, draw: fractions(1), budgetMs: 1000, msOf: () => 1, atOnce })
  expect(part(6)).toEqual(["features/x.steps.test.ts"])
  expect(part(4.5), "its turn comes when it has waited longest").toEqual(["e", "d", "c", "b"])
  expect(part(6, 0), "beside no landing").toHaveLength(8)
  expect(nextPart({ files: { a: ago(FULL_MS + 1) } }, ["a"], { now: NOW, draw: fractions(1), budgetMs: 1, msOf: () => 1, atOnce: 4 }), "the check-steps are late, no file is").toEqual(["a"])
})

it("of a file that shared a process, those that ran there before it, in their order; the oldest notes go", () => {
  const text = "7 a\n8 b\n7 c d\n8 e\n7 f\n"
  expect(neighbours(text, "c d")).toEqual(["a", "c d"])
  expect(neighbours(text, "nobody")).toEqual([])
  expect(keepMix(dir, "", NOW)).toBeNull()
  const kept = Array.from({ length: 102 }, (_, at) => keepMix(dir, text, NOW + at)!)
  expect(readFileSync(kept.at(-1)!, "utf8")).toBe(text)
  expect(readdirSync(path.join(dir, "mixes")).map((name) => path.join(dir, "mixes", name)).sort()).toEqual(kept.slice(2))
})
