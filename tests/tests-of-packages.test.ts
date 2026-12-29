import { spawnSync } from "node:child_process"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { BROKEN_LOG } from "../scripts/check-gate-readers.mjs"
import { DECLARED } from "../scripts/lib/declared-inputs.mjs"
import { staticImports, worktree } from "../scripts/lib/test-record.mjs"
import { parted, readersOf, sayLeft } from "../scripts/tests-of-packages.mjs"

/** T-P6-668: which test files of tests/ a change under packages/ asks for. */

const ROOT = path.resolve(import.meta.dirname, "..")
const SOURCE = "packages/p/src/a.ts"
const SET_UP = "packages/translate/test/support/no-defects.ts"
type Record_ = { none: string | null; looks: string[]; lists: string[] }
const record = (looks: string[], more: Partial<Record_> = {}): Record_ => ({ none: null, looks, lists: [], ...more })
/** `readersOf` for the test files of `records`, with these imports. */
const asked = (paths: string[], records: Record<string, Record_[]>, imports: Record<string, string[]> = {}, declared = {}) =>
  readersOf(paths, { tests: Object.keys(records), recordsOf: (file) => records[file]!, importsOf: (file) => new Set(imports[file] ?? []), declared })

describe("the readers of a change under packages/", () => {
  it("are those whose record names the file, or that import it, and no other", () => {
    const records = { reads: [record(["reads", SOURCE])], imports: [record(["imports", "x"])], other: [record(["other", "packages/p/src"])] }
    expect(asked([SOURCE], records, { imports: [SOURCE] })).toEqual({ files: ["reads", "imports"], left: [] })
    expect(asked(["packages/p/src/b.ts"], records)).toEqual({ files: [], left: [] })
  })

  it("hold every test file whose reads nobody can say, and an older record counts before that", () => {
    const [redAlone, broken] = [record(["t"], { none: "red alone, green in vitest" }), record(["t", "x"], { none: BROKEN_LOG })]
    for (const [records, files] of [[[], ["t"]], [[redAlone], ["t"]], [[broken], ["t"]], [[redAlone, broken, record(["t", "x"])], []], [[redAlone, record(["t", SOURCE])], ["t"]]] as const) expect(asked([SOURCE], { t: [...records] }).files).toEqual(files)
    // Without a key it still says what it read; the newest one counts.
    expect(asked([SOURCE], { t: [record(["t", "x"], { none: "asks git about this repository" }), record(["t", SOURCE])] }).files).toEqual([])
  })

  it("do not hold a test file only because vitest loads its set-up file; one that imports the same file itself is asked for", () => {
    const records = { a: [record(["a", SOURCE])], b: [record(["b", SOURCE])] }
    expect(asked([SOURCE], records, { [SET_UP]: [SOURCE], b: [SOURCE] }).files).toEqual(["b"])
  })

  it("of a new file are those that list its folder", () => {
    const records = { lists: [record(["lists", SOURCE], { lists: ["packages/p/src"] })], reads: [record(["reads", SOURCE])] }
    expect(asked(["packages/p/src/new.ts"], records).files).toEqual(["lists"])
    expect(asked(["packages/p/src/deep/new.ts"], records).files).toEqual([])
    // No new one: only whoever opened it.
    expect(asked([SOURCE], { ...records, lists: [record(["lists", "x"], { lists: ["packages/p/src"] })] }).files).toEqual(["reads"])
  })

  it("with a declared list of what they read are left to the check of main, and named; one with only waived reasons is not", () => {
    const records = { reuse: [record(["reuse", SOURCE])], gate: [record(["gate", SOURCE])], idle: [record(["idle", "x"])] }
    const { files, left } = asked([SOURCE], records, {}, { reuse: { reads: [] }, idle: { reads: [] }, gate: { waives: [] } })
    expect({ files, left }).toEqual({ files: ["gate"], left: ["reuse"] })
    expect(sayLeft(left, [])).toEqual([expect.stringMatching(/^LEFT TO THE CHECK OF MAIN, which runs them before every other test: reuse\. They test the reuse/)])
    expect(sayLeft(left, ["reuse"])).toEqual([])
  })

  it("of the change that turned main red (T-P6-643) hold tests/noted-extractions.test.ts, by its imports alone", () => {
    const tree = worktree(ROOT)
    const known = new Map()
    const [noted, reuse] = ["tests/noted-extractions.test.ts", "tests/test-reuse.test.ts"]
    const from = { tests: [noted, reuse], recordsOf: (file: string) => [record([file, "x"])], importsOf: (file: string) => new Set<string>(staticImports(tree, file, known)) }
    expect(readersOf(["packages/front/src/extract.ts"], from)).toEqual({ files: [noted], left: [reuse] })
    expect(DECLARED).toHaveProperty([reuse, "reads"])
  })
})

describe("the command", () => {
  it("takes the changed paths before `--tests-only`, and the test files after it", () => {
    expect(parted([SOURCE, "--tests-only", "tests/a.test.ts"])).toEqual({ paths: [SOURCE], named: ["tests/a.test.ts"] })
    for (const words of [[], [SOURCE], ["--tests-only", "tests/a.test.ts"]]) expect(parted(words)).toBeNull()
    expect(spawnSync(process.execPath, ["scripts/tests-of-packages.mjs"], { cwd: ROOT, encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" })).toMatchObject({ status: 2, stderr: expect.stringContaining("usage") })
  })
})
