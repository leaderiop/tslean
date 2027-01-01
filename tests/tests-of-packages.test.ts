import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { DECLARED } from "../scripts/lib/declared-inputs.mjs"
import { git, staticImports, worktree } from "../scripts/lib/test-record.mjs"
import { BROKEN_LOG, changedFolders, foldersOf, parted, readersOf, sayLeft } from "../scripts/tests-of-packages.mjs"

/** T-P6-668: which test files of tests/ a change under packages/ asks for. */

const ROOT = path.resolve(import.meta.dirname, "..")
const SOURCE = "packages/p/src/a.ts"
const SET_UP = "packages/translate/test/support/no-defects.ts"
type Record_ = { none: string | null; looks: string[]; lists: string[] }
const record = (looks: string[], more: Partial<Record_> = {}): Record_ => ({ none: null, looks, lists: [], ...more })
/** `readersOf` for the test files of `records`, with these imports. */
const asked = (paths: string[], records: Record<string, Record_[]>, imports: Record<string, string[]> = {}, declared = {}, folders: string[] = []) =>
  readersOf(paths, { folders: new Set(folders), tests: Object.keys(records), recordsOf: (file) => records[file]!, importsOf: (file) => new Set(imports[file] ?? []), declared })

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

  it("of a new, a deleted or a renamed file hold those that listed the folder, also when a run has seen the change by now", () => {
    const records = { lists: [record(["lists", "x"], { lists: ["packages/p/src"] })], opened: [record(["opened", "packages/p/src/new.ts"])], other: [record(["other", "x"], { lists: ["packages/p"] })] }
    expect(asked(["packages/p/src/new.ts"], records, {}, {}, ["packages/p/src"]).files).toEqual(["lists", "opened"])
    // An edit changes no list.
    expect(asked(["packages/p/src/new.ts"], records).files).toEqual(["opened"])
  })

  it("the folder whose names changed is the nearest that is there before and after", () => {
    const stays = (folder: string) => ["packages", "packages/p", "packages/p/src"].includes(folder)
    const of = (...moved: string[]) => [...foldersOf(moved, stays)]
    expect(of("packages/p/src/a.ts", "packages/p/src/b.ts")).toEqual(["packages/p/src"])
    expect(of("packages/p/src/new/deep/a.ts", "packages/p/gone/a.ts", "new/a.ts")).toEqual(["packages/p/src", "packages/p", "."])
    expect(of()).toEqual([])
  })

  it("git says which files were added or deleted since main, not the records: a new folder, a rename, a folder that is gone, and no edit", () => {
    const root = realpathSync(mkdtempSync(path.join(tmpdir(), "tsl-moved-")))
    try {
      const run = (...args: string[]) => git(root, ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args])
      const put = (...files: string[]) => {
        for (const file of files) {
          mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
          writeFileSync(path.join(root, file), `${file}\n`)
        }
      }
      run("init", "-q", "-b", "main")
      put("p/src/a.ts", "p/src/b.ts", "p/old/deep/c.ts", "q/src/d.ts", "r/e.ts")
      run("add", "-A")
      run("commit", "-qm", "1")
      run("checkout", "-qb", "branch")
      put("p/test/new/f.ts")
      run("mv", "p/src/a.ts", "q/src/a.ts")
      run("rm", "-q", "p/old/deep/c.ts")
      writeFileSync(path.join(root, "r/e.ts"), "edited\n")
      run("add", "-A")
      run("commit", "-qm", "2")
      const folders = (...paths: string[]) => [...changedFolders(root, paths)].sort()
      expect(folders("p/test/new/f.ts")).toEqual(["p"])
      expect(folders("p/src/a.ts", "q/src/a.ts")).toEqual(["p/src", "q/src"])
      expect(folders("p/old/deep/c.ts")).toEqual(["p"])
      expect(folders("r/e.ts")).toEqual([])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it("with a declared list of what they read are left to the check of main, and named; one with only waived reasons is not", () => {
    const records = { reuse: [record(["reuse", SOURCE])], gate: [record(["gate", SOURCE])], idle: [record(["idle", "x"])] }
    const { files, left } = asked([SOURCE], records, {}, { reuse: { reads: [] }, idle: { reads: [] }, gate: { waives: [] } })
    expect({ files, left }).toEqual({ files: ["gate"], left: ["reuse"] })
    expect(sayLeft(left, [])).toEqual([expect.stringMatching(/^LEFT TO THE CHECK OF MAIN, which runs them before every other test: reuse\. They test the reuse/)])
    expect(sayLeft(left, ["reuse"])).toEqual([])
  })

  it("of a change like the one that turned main red (T-P6-643) hold tests/recorded-tsir-faults.test.ts, by its imports alone", () => {
    const tree = worktree(ROOT)
    const known = new Map()
    const [faults, reuse] = ["tests/recorded-tsir-faults.test.ts", "tests/test-reuse.test.ts"]
    const from = { folders: new Set<string>(), tests: [faults, reuse], recordsOf: (file: string) => [record([file, "x"])], importsOf: (file: string) => new Set<string>(staticImports(tree, file, known)) }
    expect(readersOf(["packages/front/src/extract.ts"], from)).toEqual({ files: [faults], left: [] })
    // Until T-P6-720 it read them too, by an import that nothing in it used.
    expect(DECLARED).toHaveProperty([reuse, "reads"])
  })
})

describe("what vitest loads before every test file", () => {
  it.each([[SET_UP, ["packages/translate/src/defect-log.ts"]], ["scripts/lib/leftovers-setup.mjs", []]])("%s takes nothing of a package but %j: it is on the list of every test file (T-P6-781)", (file, taken) => {
    expect(readFileSync(path.join(ROOT, "vitest.config.ts"), "utf8")).toContain(`"${file}"`)
    expect([...staticImports(worktree(ROOT), file)].filter((each) => each.startsWith("packages/") && each !== file)).toEqual(taken)
  })
})

describe("what the tests of `ts-lean verify` share", () => {
  it("loads the command only in a test file that calls it: else each of them ran again after every change of the tool (T-P6-781)", () => {
    const shared = "packages/cli/test/support/verify-run.ts"
    // The script has no types: TypeScript takes the default `null` of the parameter for its type.
    const sources = (opened: Set<string> | null) => [...staticImports(worktree(ROOT), shared, new Map(), opened as null)].filter((each) => /^packages\/[^/]+\/src\//.test(each))
    expect(sources(new Set())).toEqual([])
    expect(sources(null)).toContain("packages/cli/src/commands/verify.ts")
  })
})

describe("the command", () => {
  it("takes the changed paths before `--tests-only`, and the test files after it", () => {
    expect(parted([SOURCE, "--tests-only", "tests/a.test.ts"])).toEqual({ paths: [SOURCE], named: ["tests/a.test.ts"] })
    for (const words of [[], [SOURCE], ["--tests-only", "tests/a.test.ts"]]) expect(parted(words)).toBeNull()
    expect(spawnSync(process.execPath, ["scripts/tests-of-packages.mjs"], { cwd: ROOT, encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" })).toMatchObject({ status: 2, stderr: expect.stringContaining("usage") })
  })
})
