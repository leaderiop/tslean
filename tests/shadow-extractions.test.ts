import { rmSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { besidesFront, FRONT, LISTED } from "../scripts/lib/front-doors.mjs"
import { judgeShadow, readShadow, shadowOf } from "../scripts/lib/shadow-extractions.mjs"
import { commit, linux, out, put, root, start, store, test, useRepository } from "./support/reuse-repository.ts"

/** T-P6-520, the shadow mode: a file that ran after a change of the front end alone is compared with its record; nothing is skipped by it. */
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })
useRepository()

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
    expect(row()).toMatchObject({ file: FILE, from: "a", changed: [INNER], loose: null, strict: null, same: true, red: false, counts: true, ms: 100, extractions: 5 })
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
    expect(report).toMatchObject({ changes: 3, asked: 8, counts: 5, ms: 5 * 95 })
    expect(report.misses).toEqual([rows[3], rows[4]])
    // Red, and the run does not say what the programs give now: somebody has to look.
    expect(report.open).toEqual([rows[6]])
  })
})

describe.runIf(linux)("a check with the shadow", () => {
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
    expect(said()).toEqual([expect.stringContaining("the extractions would have stood for 1, by the strict rule for 1; 0 of them wrongly, 0 open")])

    front("8")
    commit("another answer")
    expect((await start({ select })).vitest).toEqual([FILE])
    expect(said()).toEqual([expect.stringContaining("would have stood for 0")])

    const rows = readShadow(store)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ file: FILE, changed: [INNER], same: true, red: false })
    expect(rows[1]).toMatchObject({ file: FILE, red: true, other: expect.any(String) })
    expect(rows[0].front).not.toBe(rows[1].front)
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
