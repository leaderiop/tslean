import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { DAYS, EXTRA_MS, fitting, noteReds, realReds, redBefore } from "../scripts/lib/red-before.mjs"
import { outputOf } from "./support/run-command.mjs"

const A = "packages/p/test/a.test.ts"
const B = "packages/p/test/b.test.ts"
const C = "packages/p/test/c.test.ts"
const DAY = 24 * 3_600_000
const row = (mark: string, file: string, more = "(3 tests) 12ms") => ` ${mark} |unit| ${file} ${more}`
const failure = (file: string, ...causes: string[]) => causes.map((cause, at) => ` FAIL  |unit| ${file} > test ${at}\n${cause}\n ❯ ${file}:3:5`)

/** T-P6-885: a file that was red for a real cause in a long check goes into the first stage while its days last. */
describe("the red files of a log", () => {
  it("red in vitest with an error that is no time limit is real; green in the repeat, or only out of time, is not", () => {
    const log = [
      ` > |unit| ${A} runs in vitest: it was red alone after 12ms`, row("❯", A, "(3 tests | 1 failed) 12ms"),
      ` > |unit| ${B} runs in vitest: it was red alone after 12ms`, row("✓", B),
      row("❯", C, "(3 tests | 1 failed) 120012ms"),
      ...failure(A, "AssertionError: expected 1 to be 2"), ...failure(C, "Error: Test timed out in 120000ms."),
    ].join("\n")
    expect(realReds(log)).toEqual([A])
    // One test out of time beside one that is wrong.
    expect(realReds([row("❯", C), ...failure(C, "Error: Test timed out in 120000ms.", "AssertionError: wrong")].join("\n"))).toEqual([C])
    // The colours, and two tests of one cause: vitest writes the cause below the last of them.
    expect(realReds([`\u001b[31m${row("❯", A)}\u001b[39m`, ` FAIL  |unit| ${A} > one`, ` FAIL  |unit| ${A} > two`, "Error: Hook timed out in 5000ms."].join("\n"))).toEqual([])
  })

  it("a file that was red alone on a quiet machine has one line; one without a cause in the log counts as real", () => {
    expect(realReds(` × |unit| ${A} RED after 12ms alone, its output is kept: AssertionError: wrong`)).toEqual([A])
    expect(realReds(` × |unit| ${A} RED after 12ms alone, its output is kept: Error: Test timed out in 120000ms.`)).toEqual([])
    expect(realReds(row("❯", A))).toEqual([A])
    expect(realReds("nothing of a test file")).toEqual([])
  })
})

describe("the history of the gates", () => {
  let root: string
  const history = () => path.join(root, ".git/tsl-red-before.jsonl")
  const red = (file: string, commit: string, now: number) => noteReds(root, { check: "cli-suite", commit, log: row("❯", file), now }, (line: string) => said.push(line))
  const said: string[] = []
  beforeEach(() => {
    said.length = 0
    root = mkdtempSync(path.join(os.tmpdir(), "tsl-red-before-"))
    outputOf("git", ["init", "-q"], { cwd: root })
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  it("a file comes in with its first red, counts once for each head, and leaves by itself after its days", () => {
    const now = 1_800_000_000_000
    red(A, "one", now)
    red(A, "one", now + 1)
    red(A, "two", now + DAY)
    red(B, "two", now + DAY)
    expect(redBefore(root, now + DAY)).toEqual({ files: new Map([[A, { times: 2, last: now + DAY }], [B, { times: 1, last: now + DAY }]]), problem: null })
    expect([...redBefore(root, now + DAYS * DAY + 2).files]).toEqual([[A, { times: 1, last: now + DAY }], [B, { times: 1, last: now + DAY }]])
    expect(redBefore(root, now + (DAYS + 1) * DAY).files.size).toBe(2)
    expect(redBefore(root, now + (DAYS + 1) * DAY + 1)).toEqual({ files: new Map(), problem: null })
  })

  it("all worktrees of the repository have one history", () => {
    outputOf("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "--allow-empty", "-m", "1"], { cwd: root })
    outputOf("git", ["worktree", "add", "-q", path.join(root, "other")], { cwd: root })
    red(A, "one", 5)
    expect([...redBefore(path.join(root, "other"), 5).files.keys()]).toEqual([A])
  })

  it("without a history, or with one that cannot be read, no file is in it and the reason is said; a broken line costs that line alone", () => {
    expect(redBefore(root)).toEqual({ files: new Map(), problem: "no gate has noted a red file yet" })
    red(A, "one", 5)
    appendFileSync(history(), `{"file": "pack\n{"file":"${B}"}\n`)
    expect(redBefore(root, 5)).toEqual({ files: new Map([[A, { times: 1, last: 5 }]]), problem: "2 line(s) of it cannot be read" })
    rmSync(history())
    mkdirSync(history())
    expect(redBefore(root)).toMatchObject({ files: new Map(), problem: expect.stringContaining("EISDIR") })
    red(A, "one", 5)
    expect(said).toEqual([expect.stringMatching(/^the red files of cli-suite are not noted for the first stage of later rounds: EISDIR/)])
  })

  it("a check without a real red writes nothing", () => {
    writeFileSync(history(), "")
    noteReds(root, { check: "cli-suite", commit: "one", log: row("✓", A) }, () => {})
    expect(readFileSync(history(), "utf8")).toBe("")
  })
})

describe("what the first stage takes", () => {
  const file = (name: string, ms: number, times = 1, last = 0) => ({ file: name, ms, times, last })
  it("the likeliest first, as long as the stage gets no more than 3 minutes longer", () => {
    expect(EXTRA_MS).toBe(180_000)
    expect([...fitting([file(A, 180_000)], 8)]).toEqual([A])
    expect([...fitting([file(A, 180_001)], 8)]).toEqual([])
    expect([...fitting([file(A, Infinity)], 8)]).toEqual([])
    // On one place they run one after the other.
    expect([...fitting([file(A, 100_000, 1, 9), file(B, 100_000, 2), file(C, 80_000)], 1)]).toEqual([B, C])
    // On four: 400 s / 4 + 3/4 × 100 s is 175 s, and one more is 200 s.
    const five = [1, 2, 3, 4, 5].map((n) => file(`${n}.test.ts`, 100_000, 1, n))
    expect([...fitting(five, 4)]).toEqual(["5.test.ts", "4.test.ts", "3.test.ts", "2.test.ts"])
  })
})
