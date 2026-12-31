import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, expect, it } from "vitest"
import { AGAIN_MS, DUE_MS, FULL_MS, isOverdue, keepMix, LATE_MS, neighbours, nextPart, noteCompared, readNet, stateOf, writeNet } from "../scripts/lib/net.mjs"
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
  expect(stateOf(net, { inUse }, NOW)).toEqual({ compared: 2, open: [], steps: FULL_MS, oldest: FULL_MS, isFull: true, isLate: false })
  expect(stateOf(net, { inUse }, NOW + 1)).toMatchObject({ compared: 1, open: ["a"], isFull: false })
  expect(stateOf({ ...net, steps: NOW - FULL_MS - 1 }, { inUse }, NOW).isFull, "the check-steps").toBe(false)
  expect(stateOf({ files: net.files }, { inUse }, NOW).isFull, "no check-steps").toBe(false)
  expect(stateOf(net, { inUse, unknown: ["c"] }, NOW), "a file without a record of this tree").toMatchObject({ open: ["c"], isFull: false })
  expect(stateOf(net, { inUse: [] }, NOW).isFull, "nothing to compare").toBe(false)
})

it("a file is late 36 hours after its last comparison, or after it was first missed; a new one is only open", () => {
  const late = (file: object) => stateOf({ files: { a: file } }, { inUse: ["a"] }, NOW)
  expect(late(ago(LATE_MS))).toMatchObject({ isLate: true, oldest: LATE_MS })
  expect(late(ago(LATE_MS - 1)).isLate).toBe(false)
  expect(late({ since: NOW - LATE_MS }).isLate).toBe(true)
  expect(late({ since: NOW })).toMatchObject({ isLate: false, open: ["a"] })
  expect(stateOf({ files: {}, steps: NOW - LATE_MS }, { inUse: [] }, NOW).isLate, "the check-steps").toBe(true)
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

it("of a file that shared a process, those that ran there before it, in their order; the oldest notes go", () => {
  const text = "7 a\n8 b\n7 c d\n8 e\n7 f\n"
  expect(neighbours(text, "c d")).toEqual(["a", "c d"])
  expect(neighbours(text, "nobody")).toEqual([])
  expect(keepMix(dir, "", NOW)).toBeNull()
  const kept = Array.from({ length: 102 }, (_, at) => keepMix(dir, text, NOW + at)!)
  expect(readFileSync(kept.at(-1)!, "utf8")).toBe(text)
  expect(readdirSync(path.join(dir, "mixes")).map((name) => path.join(dir, "mixes", name)).sort()).toEqual(kept.slice(2))
})
