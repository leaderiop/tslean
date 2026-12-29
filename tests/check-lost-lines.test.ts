import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { firstBases, hashOf, hunksOf, isJudged, judgeFile, lostIn, main, namedIn, rowsOf, tasksOf } from "../scripts/check-lost-lines.mjs"
import { outputOf } from "./support/run-command.mjs"

// T-P6-599: what a rebase or a join lost of main. The two losses of 2026-12-29 stand here with their shape: one line of T-P6-455 in `module-init.ts`,
// lost in the rebase of T-P6-461 and T-P6-497, and three test files cut to a few lines in the stack of a gate.

let root: string
const git = (...args: string[]): string =>
  outputOf("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "-c", "merge.conflictstyle=merge", ...args], { cwd: root }).trim()
const put = (file: string, text: string) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  writeFileSync(path.join(root, file), text)
}
const read = (file: string) => readFileSync(path.join(root, file), "utf8")
const commit = (message: string): string => {
  git("add", "-A")
  git("commit", "-q", "--allow-empty", "-m", message)
  return git("rev-parse", "HEAD")
}
const change = (file: string, from: string, to: string) => {
  expect(read(file)).toContain(from)
  put(file, read(file).replace(from, () => to))
}

const INIT = "packages/front/src/lower/module-init.ts"
const CODE = `export function readsAny(access: Node): void {
  const member = nameOf(access)
  const every = member === "get"
  if (!every && !readsByName(member)) return
  out.writes.add("any")
}
`
/** What T-P6-455 landed: a second reader, in the line below it too. */
const REFLECT = '  const reflect = member === "get" && textOf(base.name) === "Reflect"\n'
const ROWS = Array.from({ length: 6 }, (_, i) => `  it("row ${i} of the list", () => {\n    expect(sorted(${i})).toEqual(js.sorted(${i}))\n  })\n`).join("")
const TEST = "packages/translate/test/array-sort.test.ts"
const TESTS = `import { expect, it } from "vitest"\nimport { numberTerm } from "./support/value-printer.ts"\n\ndescribe("sort", () => {\n${ROWS}})\n`

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "tsl-lost-"))
  git("init", "-q", "-b", "main")
  put(INIT, CODE)
  put(TEST, TESTS)
  put("notes.md", "one\ntwo\n")
  commit("first")
})
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true })
})

/** main gets the line of T-P6-455. */
const landReflect = () => {
  git("switch", "-q", "main")
  change(INIT, '  if (!every && !readsByName(member)) return\n', `${REFLECT}  if (!every && !reflect && !readsByName(member)) return\n`)
  return commit("T-P6-455: a key is known by its value")
}
/** The branch of T-P6-461 changes the line beside it, from the first commit of main on. */
const branch = (title = "T-P6-461: what a key reads out") => {
  git("switch", "-q", "-c", "work")
  change(INIT, "  if (!every && !readsByName(member)) return\n", "  if (!every && !readsByName(member) && !calls(access)) return\n")
  return commit(title)
}
/** The conflict of the two, resolved with the side of the branch: so the line of main is gone. */
const rebaseWrongly = () => {
  expect(() => git("rebase", "main")).toThrow()
  const both = read(INIT)
  expect(both).toContain("<<<<<<<")
  put(INIT, both.replace(/<<<<<<<[^]*?=======\n([^]*?)>>>>>>> [^\n]*\n/, "$1"))
  git("add", "-A")
  git("-c", "core.editor=true", "rebase", "--continue")
}
const SAID = "  if (!every && !reflect && !readsByName(member)) return"

describe("a line of main that a rebase lost", () => {
  it("is found, with the lines beside it, also when the title of the commit changed and after another rebase", () => {
    branch()
    landReflect()
    git("switch", "-q", "work")
    rebaseWrongly()
    const rows = () => lostIn(root, ["T-P6-461"]).lines.map(({ file, tasks, lost, back }) => ({ file, tasks, lost, back }))
    const found = [{ file: INIT, tasks: ["T-P6-461"], lost: [REFLECT.trim(), SAID.trim()], back: [] }]
    expect(rows()).toEqual(found)
    // From here on the base of the branch holds the line, and its commit looks as if its author had deleted it.
    git("commit", "-q", "--amend", "-m", "T-P6-461, T-P6-497: another title")
    git("switch", "-q", "main")
    put("other.md", "x\n")
    commit("T-P6-1: other")
    git("switch", "-q", "work")
    git("rebase", "-q", "main")
    expect(rows()).toEqual([{ ...found[0], tasks: ["T-P6-461"] }])
    expect(lostIn(root, ["T-P6-497"]).lines, "this task knows no older base than one with the line").toEqual([])
  })

  it("is not named when the rebase was right", () => {
    branch()
    landReflect()
    git("switch", "-q", "work")
    expect(() => git("rebase", "main")).toThrow()
    put(INIT, CODE.replace("  if (!every && !readsByName(member)) return\n", `${REFLECT}  if (!every && !reflect && !readsByName(member) && !calls(access)) return\n`))
    git("add", "-A")
    git("-c", "core.editor=true", "rebase", "--continue")
    expect(lostIn(root, ["T-P6-461"])).toMatchObject({ lines: [], tests: [], named: 0 })
  })

  it("is red with what to write, and green once a commit says so; a line that is lost later is red again", () => {
    const [log, error] = [vi.spyOn(console, "log").mockReturnValue(), vi.spyOn(console, "error").mockReturnValue()]
    branch()
    landReflect()
    git("switch", "-q", "work")
    rebaseWrongly()
    expect(main(["T-P6-461"], root)).toBe(1)
    const said = log.mock.calls.flat().join("\n")
    expect(said).toContain(`  LOST  ${REFLECT.trim()}`)
    expect(error.mock.calls.flat().join("\n")).toContain("2 line(s) in 1 file(s), 0 test file(s) (T-P6-461 since ")
    const names = /Removes-lines: .*/.exec(said)![0]
    expect(names).toBe(`Removes-lines: ${INIT} ${hashOf(REFLECT.trim())} ${hashOf(SAID.trim())}`)
    commit(`T-P6-461: the reader is another one\n\n${names}`)
    log.mockClear()
    expect(main(["T-P6-461"], root)).toBe(0)
    expect(log.mock.calls.flat().join("\n")).toMatch(/nothing of main is lost \(T-P6-461 since \w{9}; 2 named by a commit\)/)
    git("switch", "-q", "main")
    put("notes.md", "one\nthe third thing to remember\ntwo\n")
    commit("T-P6-2: a note")
    git("switch", "-q", "work")
    git("rebase", "-q", "main")
    put("notes.md", "one\ntwo\n")
    commit("T-P6-461: resolved")
    expect(lostIn(root, ["T-P6-461"]).lines.map(({ lost }) => lost)).toEqual([["the third thing to remember"]])
    // The word for two lines of a file is none for a third one of it.
    git("switch", "-q", "main")
    change(INIT, "export function", "/** Who reads it under any name. */\nexport function")
    commit("T-P6-4: a word")
    git("switch", "-q", "work")
    git("rebase", "-q", "main")
    change(INIT, "/** Who reads it under any name. */\n", "")
    commit("T-P6-461: resolved")
    expect(lostIn(root, ["T-P6-461"]).lines.map(({ lost }) => lost)).toContainEqual(["/** Who reads it under any name. */"])
  })

  it("a line that main deleted, and that comes back, is named", () => {
    git("switch", "-q", "-c", "work")
    change("notes.md", "two\n", "two\nthree\n")
    commit("T-P6-461: a note")
    git("switch", "-q", "main")
    change(INIT, '  const every = member === "get"\n', "")
    commit("T-P6-3: nobody asks for it")
    git("switch", "-q", "work")
    git("rebase", "-q", "main")
    put(INIT, CODE)
    commit("T-P6-461: resolved")
    expect(lostIn(root, ["T-P6-461"]).lines).toMatchObject([{ file: INIT, lost: [], back: ['const every = member === "get"'] }])
  })

  it("the joined tree of two branches is judged like one, and needs no word that the branches do not have", () => {
    branch()
    landReflect()
    git("switch", "-q", "work")
    rebaseWrongly()
    commit(`T-P6-461: said\n\nRemoves-lines: ${INIT} ${hashOf(REFLECT.trim())}`)
    commit(`T-P6-500: said too\n\nRemoves-lines: ${INIT} ${hashOf(SAID.trim())}`)
    expect(lostIn(root, ["T-P6-461", "T-P6-500"])).toMatchObject({ lines: [], named: 2 })
  })
})

it("a file that two tasks changed is judged from the older of their two bases", () => {
  git("switch", "-q", "-c", "work")
  put("a.md", "a\n")
  const old = commit("T-P6-8: begun early")
  git("switch", "-q", "main")
  change("notes.md", "two\n", "the second thing\ntwo\n")
  commit("T-P6-2: a note")
  git("switch", "-q", "work")
  git("rebase", "-q", "main")
  for (const task of ["T-P6-7", "T-P6-8"]) {
    change("notes.md", task === "T-P6-7" ? "the second thing\n" : "one\n", "")
    commit(`${task}: a note less`)
  }
  expect(git("rev-parse", "HEAD~2")).not.toBe(old)
  for (const tasks of [["T-P6-7", "T-P6-8"], ["T-P6-8", "T-P6-7"]]) expect(lostIn(root, tasks).lines).toMatchObject([{ tasks: ["T-P6-7", "T-P6-8"], lost: ["the second thing"] }])
})

describe("a test that a join lost", () => {
  /** As the helper cut it: everything behind the closing mark of the conflict was gone. */
  const cut = () => put(TEST, 'import { expect, it } from "vitest"\nimport { numberTerm } from "./support/value-printer.ts"\nimport { below } from "../../../tests/support/random.ts"\n')

  it("is found in the joined tree, and when the branch came with it", () => {
    git("switch", "-q", "-c", "work")
    cut()
    commit("T-P6-555: random numbers from one place")
    const lost = [{ file: TEST, was: 6, left: 0, there: true }]
    expect(lostIn(root, ["T-P6-555"]).tests).toEqual(lost)
    git("switch", "-q", "main")
    put("other.md", "x\n")
    commit("T-P6-1: other")
    git("switch", "-q", "-c", "joined")
    git("cherry-pick", "work")
    commit("T-P6-600: a branch above it")
    expect(lostIn(root, ["T-P6-555", "T-P6-600"]).tests).toEqual(lost)
    // It had these lines at the first base, so only the rows show it.
    expect(lostIn(root, ["T-P6-555"]).lines).toEqual([])
  })

  it("a file that is gone, one with fewer rows and a renamed one; a commit names how many rows go, and no more may go", () => {
    git("switch", "-q", "-c", "work")
    change(TEST, '  it("row 5 of the list"', '  void ("row 5 of the list"')
    commit("T-P6-555: one row less")
    const tests = () => lostIn(root, ["T-P6-555"]).tests
    expect(tests()).toEqual([{ file: TEST, was: 6, left: 5, there: true }])
    commit(`T-P6-555: said\n\nRemoves-tests: ${TEST} 1`)
    expect(tests()).toEqual([])
    const renamed = "packages/translate/test/sort-of-an-array.test.ts"
    renameSync(path.join(root, TEST), path.join(root, renamed))
    commit("T-P6-555: renamed")
    expect(tests(), "the name says nothing of the rows").toEqual([{ file: renamed, was: 6, left: 5, there: true }])
    commit(`T-P6-555: said\n\nRemoves-tests: ${renamed} 1`)
    expect(tests()).toEqual([])
    rmSync(path.join(root, renamed))
    commit("T-P6-555: gone")
    expect(tests()).toEqual([{ file: TEST, was: 6, left: 0, there: false }])
    commit(`T-P6-555: said\n\nRemoves-tests: ${TEST} 5`)
    expect(tests(), "one and five").toEqual([])
  })
})

describe("the parts", () => {
  it.each<[string, readonly string[], readonly string[], readonly string[]]>([
    ["was extended", ["import { a, b } from './x.ts'"], ["import { a, aa, b } from './x.ts'"], []],
    ["was extended over two lines", ["call(first, second)"], ["call(first,", "more, second)"], []],
    ["lost a sign", ["if (!known(a)) return"], ["if (known(a)) return"], ["if (!known(a)) return"]],
    ["lost a word", ["return seen || asked || open"], ["return seen || open"], ["return seen || asked || open"]],
    ["has its words in another order", ["a(b)"], ["b(a)"], ["a(b)"]],
    ["has its words far from each other", ["return at"], ["return", "x", "y", "z", "at"], ["return at"]],
    ["is only a bracket", ["})"], [], []],
    ["is gone", ["return false"], [], ["return false"]],
  ])("a line that %s", (_what, minus, plus, lost) => {
    const main = `${minus.join("\n")}\n`
    expect(judgeFile({ hunks: [{ minus, plus }], base: "", main, tree: plus.join("\n"), added: new Map() }).lost).toEqual(lost)
  })

  it("a line that was there at the base is the branch's to delete; a second one of the same text is not", () => {
    const of = (base: string, main: string, tree: string) => judgeFile({ hunks: [{ minus: ["return false"], plus: [] }], base, main, tree, added: new Map() }).lost
    expect(of("return false", "return false", "")).toEqual([])
    expect(of("return false", "return false\nreturn false", "return false")).toEqual(["return false"])
  })

  it("a long line that stands elsewhere now has moved; a short one is in many places", () => {
    const of = (line: string) => judgeFile({ hunks: [{ minus: [line], plus: [] }], base: null, main: line, tree: "", added: new Map([[line, 1]]) }).lost
    expect(of("const quoted = (name) => name")).toEqual([])
    expect(of("return false")).toEqual(["return false"])
  })

  it("reads the hunks of a diff: a renamed file, one that is gone, and a line that looks like a header", () => {
    const diff = ["diff --git a/x.ts b/y.ts", "similarity index 90%", "--- a/x.ts", "+++ b/y.ts", "@@ -1 +1 @@", "--- a", "+++ b", "diff --git a/z.ts b/z.ts", "--- a/z.ts", "+++ /dev/null", "@@ -1,2 +0,0 @@", "-  one", "-two"]
    expect(hunksOf(diff.join("\n"))).toEqual([
      { file: "y.ts", was: "x.ts", minus: ["-- a"], plus: ["++ b"] },
      { file: "z.ts", was: "z.ts", minus: ["one", "two"], plus: [] },
    ])
  })

  it("the name of a lost line is not that of the same line when it is back", () => {
    expect(hashOf("return false")).toMatch(/^[\da-f]{8}$/)
    expect(hashOf("return false", "back")).not.toBe(hashOf("return false"))
  })

  it("counts rows, reads titles and messages, and leaves out what is made again", () => {
    expect(rowsOf('it("a", f)\n  it.each([1])("b", f)\ntest.skipIf(x)("c", f)\nit.each`x`("d", f)\nwait("no")\nsplit(it)\nx.test("no")')).toBe(4)
    expect([tasksOf("T-P6-565, T-P6-529: both"), tasksOf("plan(file): T-P6-599"), tasksOf("T-P6-1 without")]).toEqual([["T-P6-565", "T-P6-529"], [], []])
    expect(namedIn("title\n\nRemoves-lines: a.ts 0011aabb 22334455\nRemoves-tests: a.test.ts 2\nRemoves-lines: a.ts 66778899 \nRemoves-tests: a.test.ts 1\n Removes-lines: b.ts 00112233\nRemoves-tests: b.test.ts ab")).toEqual({
      lines: new Map([["a.ts", new Set(["0011aabb", "22334455", "66778899"])]]),
      tests: new Map([["a.test.ts", 3]]),
    })
    expect(["a.ts", "a.test.ts", "scripts/a.mjs", "spec/a.md", "lean/TsLean/Num.lean"].filter((file) => !isJudged(file))).toEqual([])
    expect([".plan/a.md", "lean/TsLeanCorpus/A.lean", "packages/translate/test/recorded/requests/a.json", "a.gz", ".reports/a.json"].filter(isJudged)).toEqual([])
  })

  it("a task without a commit outside of main has no base, and nothing is judged for it", () => {
    expect(firstBases(root, ["T-P6-9"], "main").bases).toEqual(new Map())
    expect(lostIn(root, ["T-P6-9"])).toMatchObject({ lines: [], tests: [], named: 0 })
  })

  it("refuses to run without a task or with a word it does not know", () => {
    vi.spyOn(console, "error").mockReturnValue()
    expect([main([], root), main(["--all"], root)]).toEqual([2, 2])
  })
})
