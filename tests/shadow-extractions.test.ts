import { existsSync, rmSync } from "node:fs"
import path from "node:path"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"
import { besidesFront, FRONT, LISTED } from "../scripts/lib/front-doors.mjs"
import { beginning, countedSince, DECISION, decide, judgeShadow, keepDecision, readChecks, readDecision, readShadow, savingOf, shadowOf } from "../scripts/lib/shadow-extractions.mjs"
import { git, readRecord, writeRecord } from "../scripts/lib/test-record.mjs"
import { commit, LEAF, linux, names, out, put, root, start, store, test, useRepository } from "./support/reuse-repository.ts"

/** T-P6-520, the shadow mode: a file that ran after a change of the front end alone is compared with its record; nothing is skipped by it. */
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })
useRepository()

/** A test cannot be red by its number without an input that says so, and that would be a change too. So the answer of the run is made red here. */
const made = vi.hoisted(() => {
  // Another file of this worker (`isolate: false`) may have loaded the module already, and then the one below would take no part.
  vi.resetModules()
  return { reds: [] as readonly number[], runs: 0, limitMs: undefined as number | undefined }
})
vi.mock("../scripts/lib/declared-inputs.mjs", async (original) => {
  const real = await original<typeof import("../scripts/lib/declared-inputs.mjs")>()
  const measureFile: typeof real.measureFile = async (options) => {
    made.limitMs = options.limitMs
    const record = await real.measureFile(options)
    if (options.file !== "packages/t/test/a.test.ts") return record
    made.runs += 1
    return made.reds.includes(made.runs) ? { ...record, red: "AssertionError: made red", counts: { passed: 0, failed: 1, skipped: 0 } } : record
  }
  return { ...real, measureFile }
})
beforeEach(() => {
  made.reds = []
})
// Nor does the next file of this worker get this one.
afterAll(() => {
  vi.doUnmock("../scripts/lib/declared-inputs.mjs")
  vi.resetModules()
})

const FILE = "packages/t/test/a.test.ts"
const [DOOR, INNER, WRITE] = [`${FRONT}extract.ts`, `${FRONT}inner.ts`, `${FRONT}write.ts`]
const TEXTS: Record<string, string> = {
  "packages/front/package.json": "{}",
  [DOOR]: 'import { inner } from "./inner.ts"\n',
  [INNER]: "1",
  [WRITE]: "1",
  "packages/t/src/x.ts": "1",
  [FILE]: 'import { extractTypeValid } from "../../front/src/extract.ts"\n',
}
const keyOf = (tree: { state(file: string): string; names(dir: string): string }) => ({ looks, lists }: { looks: string[]; lists: string[] }) => JSON.stringify([looks.map(tree.state), lists.map(tree.names)])
/** A tree with these texts; the state of a file is made from its text. */
const treeOf = (over: Record<string, string> = {}) => {
  const texts = { ...TEXTS, ...over }
  const state = (file: string) => (file in texts ? Buffer.from(texts[file]!).toString("hex").padEnd(40, "0").slice(-40) : "-")
  return { text: (file: string) => texts[file] ?? null, state, names: (dir: string) => JSON.stringify(Object.keys(texts).filter((file) => file.startsWith(dir)).sort()), folder: () => null } as never
}
const ask = (hash: string, name = "p") => ({ ms: 5, requests: [{ name, hash, ms: 5, request: {} }] })
const REST = (tree: never, lists: string[] = []) => keyOf(tree)(besidesFront({ file: FILE, looks: Object.keys(TEXTS), lists }))
const COUNTS = { passed: 2, failed: 0, skipped: 0 }
const record = (over: object = {}) => ({ file: FILE, commit: "a", none: null, counts: COUNTS, ms: 100, looks: Object.keys(TEXTS), lists: [] as string[], asked: ask("h"), rest: REST(treeOf()), ...over })
const CHANGED = { [INNER]: "2" }
const row = ({ over = CHANGED, before = record(), run = {} }: { over?: Record<string, string>; before?: object; run?: object } = {}) =>
  shadowOf({ file: FILE, records: [before] as never, run: { red: false, counts: COUNTS, asked: ask("h"), ...run } as never, tree: treeOf({ ...over }), keyOf: keyOf(treeOf({ ...over })) as never, treeOf: (name: string) => (name === "a" ? treeOf() : null) })

describe("the shadow of the extractions", () => {
  it("stands for a file whose extractions are the same after a change of the front end", () => {
    expect(row()).toMatchObject({ file: FILE, from: "a", changed: [INNER], loose: null, strict: null, same: true, red: false, counts: true, ms: 100, extractions: 5, programs: [["p", 5]] })
  })

  it("says nothing when something else changed too, when nothing changed, and when there is no record to compare with", () => {
    expect(row({ over: { ...CHANGED, "packages/t/src/x.ts": "2" } })).toBeNull()
    expect(row({ over: {} })).toBeNull()
    for (const without of [{ asked: undefined }, { rest: undefined }, { none: "why" }, { commit: null }, { commit: "a with changes" }, { commit: "gone" }]) expect(row({ before: record(without) }), JSON.stringify(without)).toBeNull()
  })

  it("does not stand for a file with another answer, or whose run does not say", () => {
    expect(row({ run: { asked: ask("other") } })).toMatchObject({ loose: null, other: "p" })
    expect(row({ run: { asked: ask("h", "q") } })).toMatchObject({ unknown: "this run asked for other programs" })
    expect(row({ run: { asked: { none: "an extraction was interrupted" } } })).toMatchObject({ unknown: "an extraction was interrupted" })
    expect(row({ run: { asked: undefined } })).toMatchObject({ unknown: "this run did not load the front end" })
  })

  it("names what stands against it: the notes, a module beside the doors by each rule", () => {
    expect(row({ before: record({ asked: { none: "the extractions are most of the run" } }) })).toMatchObject({ loose: "the extractions are most of the run", strict: "the extractions are most of the run" })
// A new file in a folder that the test lists is an input like another one.
    const listing = (folder: string) => record({ lists: [folder], rest: REST(treeOf(), [folder]) })
    expect(row({ before: listing(LISTED) })).toMatchObject({ loose: null })
    expect(row({ over: { ...CHANGED, [`${LISTED}/new.ts`]: "1" }, before: listing(LISTED) })).toBeNull()
    expect(row({ before: listing("packages") })).toMatchObject({ loose: "it lists the folder packages, and may read the front end there" })
    const writes = { [FILE]: 'import { writeProgram } from "../../front/src/write.ts"\n' }
    const before = { ...TEXTS, ...writes }
    const by = (over: Record<string, string>) => shadowOf({ file: FILE, records: [record({ rest: REST(treeOf(before)) })] as never, run: { red: false, counts: COUNTS, asked: ask("h") } as never, tree: treeOf({ ...before, ...over }), keyOf: keyOf(treeOf({ ...before, ...over })) as never, treeOf: () => treeOf(before) })
    expect(by(CHANGED)).toMatchObject({ loose: null, strict: `${FILE} takes ${WRITE}` })
    expect(by({ [WRITE]: "2" })).toMatchObject({ loose: expect.stringContaining("which holds or reaches"), strict: `${FILE} takes ${WRITE}` })
  })

  it("the report counts changes and not runs, and a red file or one with other counts is a miss", () => {
    const rows = [
      { ...row(), front: "1" },
      { ...row(), front: "1" },
      { ...row(), front: "2" },
      { ...row({ run: { red: true } }), front: "3" },
      { ...row({ run: { counts: { ...COUNTS, passed: 1 } } }), front: "3" },
      { ...row({ run: { asked: ask("other"), red: true } }), front: "4" },
      { ...row({ run: { asked: undefined, red: true } }), front: "5" },
      { ...row({ run: { asked: undefined } }), front: "6" },
    ]
    const report = judgeShadow(rows as never, "loose")
    // Red, and the run does not say what the programs give now: a miss too.
    expect(report).toEqual({ changes: 3, asked: 8, counts: 5, misses: [rows[3], rows[4], rows[6]], underLoad: [] })
  })

  it("a red file that was twice as its record says, alone, is no miss and is counted; anything less leaves the miss", () => {
    const [fine, red, other] = [{ red: false, counts: true }, { red: true, counts: false }, { red: false, counts: false }]
    const judged = (again: object[] | undefined, over: object = { red: true }) => {
      const { misses, underLoad } = judgeShadow([{ ...row({ run: over }), front: "1", again }] as never, "loose")
      return [misses.length, underLoad.length]
    }
    expect(judged([fine, fine])).toEqual([0, 1])
    expect(judged([fine, fine], { red: true, asked: undefined }), "its run did not say").toEqual([0, 1])
    for (const again of [undefined, [], [fine], [fine, red], [red, fine], [fine, other], [other, fine]]) expect(judged(again), JSON.stringify(again)).toEqual([1, 0])
  })
})

describe("what decides whether a file is ever skipped (T-P6-580)", () => {
  const time = (hour: number) => new Date(hour * 3_600_000).toISOString()
  const check = (front: string, files: Record<string, number | null>, hour = 0, began = hour) => ({ front, files, began: time(began), at: time(hour) })
  const stood = (front: string, file = "a", over: object = {}) => ({ front, file, loose: null, same: true, red: false, counts: true, ms: 100, extractions: 5, programs: [["p", 5]], at: time(0), ...over })

  it("a file counts once for a change, a program is extracted once, and the first state is no change", () => {
    const checks = [check("0", { a: 1000, b: 1000 }), check("1", { a: 100, b: 0, c: 300 }, 1), check("1", { a: 900, b: 700, d: null }, 2)]
    const saving = savingOf([stood("0"), stood("1"), stood("1"), stood("1", "c", { programs: [["p", 7], ["q", 1]] })], checks)
    // d went to vitest: the mean of a and c. b was reused, so its later run has another reason.
    expect(saving).toMatchObject({ changes: 1, test: 100 + 300 + 200, saved: 400, lookUp: 8, all: 4000 })
    expect(saving.net).toBeCloseTo(400 - 2 * 8 - 0.007 * 4000)
    expect(saving.share).toBeCloseTo(saving.net / 600)
  })

  it("of two checks side by side the one that began first says what a file took, also when it ended last", () => {
    expect(savingOf([stood("1")], [check("0", {}), check("1", { a: 0, b: 10 }, 3, 2), check("1", { a: 90 }, 4, 1)])).toMatchObject({ test: 100, saved: 90 })
  })

  it("a change after which no file could be skipped lowers the share, and a file with another answer or a reason against it saves nothing", () => {
    const checks = [check("0", {}), check("1", { a: 100 }), check("2", { a: 100 }), check("3", { a: 100 })]
    expect(savingOf([stood("1"), stood("2", "a", { same: undefined, other: "p" }), stood("3", "a", { loose: "why" })], checks)).toMatchObject({ changes: 3, test: 300, saved: 100, lookUp: 5 })
  })

  /** `changes` changes, one each hour from `hour` on, of which each would save `saved` of 1000. */
  const lines = (changes: number, hour: number, saved: number, name = "") => {
    const fronts = Array.from({ length: changes }, (_, at) => [`${name}${at + 1}`, hour + at / 100] as const)
    return { rows: fronts.map(([front, at]) => stood(front, "a", { programs: [], at: time(at) })), checks: fronts.map(([front, at]) => check(front, { a: saved, b: 1000 - saved }, at)) }
  }
  const run = (...parts: ReturnType<typeof lines>[]) => decide(parts.flatMap(({ rows }) => rows), [check("0", {}), ...parts.flatMap(({ checks }) => checks)])

  it("says nothing of a saving before there is enough, and then by the numbers written down before", () => {
    expect(DECISION).toEqual({ changes: 50, hours: 24, share: 0.05, lookUp: 2, notes: 0.007 })
    expect(decide([], [])).toEqual({ state: "collecting", why: "0 of 50 changes, 0 of 24 hours, no miss; 0 red under load" })
    for (const early of [run(lines(49, 24, 500)), run(lines(50, 23, 500))]) expect(Object.keys(early)).toEqual(["state", "why"])
    expect(run(lines(49, 24, 500)).why).toContain("49 of 50 changes")
    // A change without its check, and one that saves nothing.
    expect(decide([...lines(60, 24, 500).rows], [check("0", {}), check("1", { a: 1 }, 30)]).why).toContain("1 of 50 changes")
    // 0.7 % of all the time go to the notes.
    expect(run(lines(50, 24, 58))).toMatchObject({ state: "decided", enough: true })
    expect(run(lines(50, 24, 56))).toMatchObject({ state: "decided", enough: false })
  })

  it("the share is taken over the lines until there was enough, whatever comes later and in whatever order, and a kept decision stays", () => {
    const [poor, good] = [lines(50, 24, 54), lines(10, 48, 900, "later")]
    const once = run(poor)
    expect(once).toMatchObject({ enough: false, saving: { changes: 50 } })
    expect(run(poor, good)).toEqual(once)
    expect(run(good, poor)).toEqual(once)
    // Before 24 hours are over, more changes than 50 are taken.
    expect(run(lines(55, 1, 54), lines(1, 24, 54, "later"))).toMatchObject({ saving: { changes: 56 } })
    const kept = { ...once, at: "then" }
    expect(decide(good.rows, [check("0", {}), ...good.checks], kept as never)).toMatchObject({ enough: false, saving: once.saving, why: expect.stringContaining("decided then") })
    // A miss ends it also after that.
    expect(decide([stood("1", "a", { red: true })], [], kept as never).state).toBe("ended")
  })

  it("lines count from the moment on at which the rule was on main, and none without it", () => {
    const lines = [{ began: time(1) }, { began: time(2) }, { began: time(3) }, {}]
    expect(countedSince(time(2), lines)).toEqual([lines[1], lines[2]])
    expect(countedSince("1970-01-01T03:00:00+01:00", lines), "a date with a zone, as git writes it").toEqual([lines[1], lines[2]])
    expect(countedSince(null, lines)).toEqual([])
  })

  it("one miss ends it, however much is saved", () => {
    for (const over of [{ red: true }, { counts: false }, { red: true, same: undefined, unknown: "why" }]) expect(decide([stood("1", "a", over)], []).state, JSON.stringify(over)).toBe("ended")
    const cleared = [{ red: false, counts: true }, { red: false, counts: true }]
    expect(decide([stood("1", "a", { red: true, again: cleared })], [])).toMatchObject({ state: "collecting", why: expect.stringContaining("1 red under load") })
  })
})

describe.runIf(linux)("a check with the shadow", () => {
  const head = () => git(root, ["rev-parse", "HEAD"]).trim()
  const dateOf = (name: string) => git(root, ["show", "-s", "--format=%cI", name]).trim()
  const select = (file: string) => file === FILE
  const front = (value: string) => put(INNER, `export const inner = ${value}\n`)
  const setUp = () => {
    put("packages/front/package.json", '{ "type": "module" }')
    put(WRITE, "export const written = 1\n")
    front("7")
    // As the real one: it hands each request to the notes, and gives its result.
    put(DOOR, `import { inner } from "./inner.ts"
const note = (globalThis as any)[Symbol.for("ts-lean.noted-extractions")]?.()
export const extractTypeValid = (tsconfig: string, options: object) => {
  const run = async (observe: (project: object) => void) => {
    observe({ program: { getSourceFileNames: () => [], getSourceFileMetadata: () => undefined } })
    return { value: inner % 10 }
  }
  return note === undefined ? run(() => {}) : note("extractTypeValid", tsconfig, options, run)
}
`)
    put("packages/t/program/tsconfig.json", '{ "compilerOptions": { "types": [] }, "files": ["a.ts"] }')
    put("packages/t/program/a.ts", "export const a = 1\n")
    put(FILE, `import path from "node:path"
import { expect, it } from "vitest"
import { extractTypeValid } from "../../front/src/extract.ts"
it("t", async () => {
  expect(await extractTypeValid("tsconfig.json", { repoRoot: path.resolve("packages/t/program") })).toEqual({ value: 7 })
  await new Promise((done) => setTimeout(done, 2000))
})
`)
    commit("front")
  }
  const said = () => out.filter((line) => line.includes("SHADOW"))

  it("runs the file and writes down that its extractions would have stood for it, or that they gave something else", async () => {
    setUp()
    expect((await start({ select })).alone.size).toBe(1)
    expect(said(), "the first run has nothing to compare with").toEqual([])

    front("17")
    commit("the same answer")
    const second = await start({ select })
    expect([...second.alone.keys()], "nothing is skipped").toEqual([FILE])
    expect(said()).toEqual([expect.stringContaining("the extractions would have stood for 1, by the strict rule for 1; 0 misses, 0 red under load")])

    front("8")
    commit("another answer")
    expect((await start({ select })).vitest).toEqual([FILE])
    expect(said()).toEqual([expect.stringContaining("would have stood for 0")])

    const rows = readShadow(store)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ file: FILE, changed: [INNER], same: true, red: false })
    expect(rows[1]).toMatchObject({ file: FILE, red: true, other: expect.any(String) })
    expect(rows[0].front).not.toBe(rows[1].front)
    // Each check, also the first, which had nothing to compare with; a red file has its time too.
    const checks = readChecks(store)
    expect(checks.map(({ files }) => Object.keys(files))).toEqual([[FILE], [FILE], [FILE]])
    // The green runs wait two seconds; the red one fails before that.
    for (const { files } of checks.slice(0, 2)) expect(files[FILE]).toBeGreaterThan(2000)
    expect(checks[2]!.files[FILE]).toBeGreaterThan(0)
    expect(checks.slice(1).map(({ front }) => front)).toEqual(rows.map(({ front }) => front))

    front("17")
    commit("back to a green state")
    expect((await start({ select })).reused.size).toBe(1)
    expect(readChecks(store).at(-1)).toMatchObject({ front: rows[0].front, files: { [FILE]: 0 } })
  })

  /** The front end gives the same, and the runs with these numbers are red, counted from the first one after its change. */
  const flaky = async (reds: readonly number[]) => {
    setUp()
    expect((await start({ select })).alone.size).toBe(1)
    front("17")
    commit("the same answer")
    made.reds = reds
    made.runs = 0
  }

  it.each([["red once", [1], 0, 1], ["red, and red in the first run of two", [1, 2], 1, 0], ["red, and red in the second", [1, 3], 1, 0]] as const)("a file that is %s: the check itself runs it twice again, and nothing else changes", async (_, reds, misses, underLoad) => {
    await flaky(reds)
    const ended = await start({ select })
    expect([names(ended.vitest), ended.alone.size]).toEqual([[FILE], 0])
    const rows = readShadow(store)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ red: true, output: expect.stringContaining("AssertionError"), again: [expect.any(Object), expect.any(Object)] })
    const report = judgeShadow(rows, "loose")
    expect([report.misses.length, report.underLoad.length]).toEqual([misses, underLoad])
    expect(said()).toContainEqual(expect.stringContaining(`${misses} misses, ${underLoad} red under load`))
  })

  it("the two runs do not change what the check does with a red file: the load counts that there was while it was red", async () => {
    await flaky([1])
    const ended = await start({ select, loadNow: () => (made.runs === 0 ? 0 : 1000) })
    expect(readShadow(store)[0].again).toHaveLength(2)
    // Red on a quiet machine: it is red, and vitest is not asked.
    expect(ended.vitest).toEqual([])
    expect(await ended.settle(new Map())).toEqual([expect.stringContaining(`${FILE} is red`)])
  })

  it("a check that is broken off writes down the time of what ran, and a miss that it has seen, and not a file that did not run", async () => {
    setUp()
    const both = (file: string) => file === FILE || file === LEAF
    expect((await start({ select: both })).alone.size).toBe(2)
    front("17")
    put("packages/p/src/deep.ts", "export const deep = 6 + 1\n")
    commit("the same answer")
    made.reds = [1]
    made.runs = 0
    const interrupt = new AbortController()
    const log = (line: string) => {
      if (line.includes("runs twice again")) interrupt.abort()
    }
    // One at a time, the longest first: the other one has not begun.
    await expect(start({ signal: interrupt.signal, log, jobs: 1, select: both })).rejects.toThrow("aborted")
    const rows = readShadow(store)
    expect(judgeShadow(rows, "loose").misses).toHaveLength(1)
    expect(rows[0].again, "an interrupted run is no red one").toEqual([])
    const { files, front: state } = readChecks(store).at(-1)
    expect(state).toBe(rows[0].front)
    expect(files).toEqual({ [FILE]: expect.any(Number) })
    expect(files[FILE]).toBeGreaterThan(2000)
  })

  it("a file that was interrupted itself has no time", async () => {
    setUp()
    const interrupt = new AbortController()
    const log = (line: string) => {
      if (line.includes("running alone: ")) interrupt.abort()
    }
    await expect(start({ signal: interrupt.signal, log, sayMs: 300, select })).rejects.toThrow("aborted")
    expect(readChecks(store)).toEqual([expect.objectContaining({ files: {} })])
  })

  it("the collection begins with the first commit that brings the rule", async () => {
    const branch = head()
    expect(beginning(root, branch)).toBeNull()
    put("scripts/lib/shadow-extractions.mjs", "export const DECISION = {}\n")
    commit("the rule")
    const brought = head()
    put("scripts/lib/shadow-extractions.mjs", "// more\nexport const DECISION = {}\n")
    commit("later")
    // Taken back and brought again, a second later at least: git counts seconds.
    rmSync(path.join(root, "scripts/lib/shadow-extractions.mjs"))
    commit("taken back")
    await new Promise((done) => setTimeout(done, 1100))
    put("scripts/lib/shadow-extractions.mjs", "export const DECISION = {}\n")
    commit("again")
    expect(dateOf(head())).not.toBe(dateOf(brought))
    expect(beginning(root, head())).toBe(dateOf(brought))
    expect(beginning(root, branch), "a branch without it").toBeNull()
  })

  it("the decision is kept once", () => {
    expect(readDecision(store)).toBeNull()
    keepDecision(store, { state: "decided" })
    expect(() => keepDecision(store, { state: "other" })).toThrow("EEXIST")
    expect(readDecision(store)).toEqual({ state: "decided" })
    expect(existsSync(path.join(store, "extraction-decision.json"))).toBe(true)
  })

  it("a fault of the shadow ends no check", async () => {
    setUp()
    await start({ select })
    front("17")
    commit("the same answer")
    rmSync(path.join(store, "extractions.jsonl"), { force: true })
    put("../cache/tslean/test-record/extractions.jsonl/x", "")
    expect((await start({ select })).alone.size).toBe(1)
    expect(out).toContainEqual(expect.stringContaining("the shadow of the extractions is not kept"))
    expect(root).toBeTruthy()
  })
})

/** Here, because this file stands between the reuse and its runs already. */
describe.runIf(linux)("the time limit of a run alone (T-P6-452)", () => {
  it("is ten times the longest run on record that was not red", async () => {
    const only = { select: (file: string) => file === LEAF }
    await start(only)
    const before = readRecord(store, LEAF)!
    const add = (list: string, over: object) => writeRecord(store, { ...before, looks: [...before.looks, list], ...over })
    add("a", { ms: 411_000 })
    add("b", { ms: 300_000 })
    add("c", { ms: 900_000, none: "red alone", key: null })
    put("packages/p/src/deep.ts", "export const deep = 7 // seven\n")
    await start(only)
    expect(made.limitMs).toBe(4_110_000)
  })
})
