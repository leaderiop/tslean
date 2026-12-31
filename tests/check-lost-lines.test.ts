import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { goneFrom, hashOf, hunksOf, isJudged, madeByHand, main, namedIn } from "../scripts/check-lost-lines.mjs"
import { outputOf, runCommand } from "./support/run-command.mjs"

// T-P6-599: where a commit is not what git's own merge gives. The two losses of 2026-12-29 stand here with their shape: one line of T-P6-455 in
// `module-init.ts`, lost in the rebase of T-P6-461 and T-P6-497, and three test files cut to a few lines in the stack of a gate.

let root: string
/** Each command of git runs a second after the one before, so that the order of the versions is that of their dates. `still`: all in one second. */
let clock = 1_800_000_000
let still = false
const environment = () => {
  if (!still) clock++
  return { ...process.env, GIT_AUTHOR_DATE: `${clock} +0000`, GIT_COMMITTER_DATE: `${clock} +0000`, GIT_EDITOR: "true", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" }
}
const SETTINGS = ["user.name=t", "user.email=t@example.invalid", "commit.gpgsign=false", "core.hooksPath=/dev/null", "rerere.enabled=false"].flatMap((each) => ["-c", each])
const git = (...args: string[]): string => outputOf("git", [...SETTINGS, ...args], { cwd: root, env: environment() }).trim()
/** The same for a command that ends with a conflict. */
const conflicts = (...args: string[]) => expect(runCommand("git", [...SETTINGS, ...args], { cwd: root, env: environment() }).code, args.join(" ")).toBe(1)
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
/** What the check finds, short. */
const found = () => madeByHand(root).items.map(({ kind, title, hunks }) => ({ kind, title, hunks: hunks.map(({ file, minus, plus }) => ({ file, minus, plus })) }))
const kinds = () => found().map(({ kind, title }) => `${kind} ${title}`)
/** The lines of the first side of every hunk. */
const minus = () => found().flatMap(({ hunks }) => hunks.flatMap((hunk) => hunk.minus.map((line) => line.trim())))
const QUIET: never[] = []

const F = "packages/front/src/a.ts"
const body = (...lines: string[]) => `export function f(a, b) {\n  const one = start(a)\n${lines.map((line) => `  ${line}\n`).join("")}  const two = end(b)\n  return two\n}\n`
const GUARD = "if (a === undefined) return undefined"
const MINE = "T-P6-1: mine"

beforeEach(() => {
  still = false
  root = mkdtempSync(path.join(os.tmpdir(), "tsl-lost-"))
  git("init", "-q", "-b", "main")
  put(F, body("const x = 1"))
  put("notes.md", "one\ntwo\n")
  commit("first")
})
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true })
})

/** The branch `work` gets a commit, and main another one; `work` is the branch that is checked out then. */
const both = (mine: () => void, theirs: () => void, title = MINE) => {
  git("switch", "-q", "-c", "work")
  mine()
  commit(title)
  git("switch", "-q", "main")
  theirs()
  commit("T-P6-9: main")
  git("switch", "-q", "work")
}
/** `work` is laid on main with a conflict, and `result` is what a hand makes of it. */
const rebaseTo = (result: () => void) => {
  conflicts("rebase", "main")
  result()
  git("add", "-A")
  git("rebase", "--continue")
}

describe("a commit that is laid on another base", () => {
  it("is quiet where it is what git's own merge gives, whatever its author takes out", () => {
    both(() => put(F, body("const x = 1").replace("  const two = end(b)\n  return two\n", "  return end(b)\n")), () => put(F, `// main\n${body("const x = 1")}`))
    git("rebase", "main")
    expect(found()).toEqual(QUIET)
    // Once more, and with another title.
    git("switch", "-q", "main")
    put("other.md", "x\n")
    commit("T-P6-8: other")
    git("switch", "-q", "work")
    git("rebase", "main")
    git("commit", "-q", "--amend", "-m", "T-P6-1, T-P6-2: another title")
    expect(found()).toEqual(QUIET)
  })

  it("a dropped line of main is printed with both sides, also after another rebase, under another title and on another branch", () => {
    both(() => put(F, body("const x = 2")), () => put(F, body("const x = 1", GUARD)))
    rebaseTo(() => put(F, body("const x = 2")))
    const hand = [{ file: F, minus: [expect.stringMatching(/^<{7} /), "  const x = 1", `  ${GUARD}`, "======="], plus: [] }, { file: F, minus: [expect.stringMatching(/^>{7} /)], plus: [] }]
    expect(found()).toEqual([{ kind: "HAND", title: MINE, hunks: hand }])
    git("commit", "-q", "--amend", "-m", "fix(front): mine (T-P6-1)")
    git("switch", "-q", "main")
    put("other.md", "x\n")
    commit("T-P6-8: other")
    git("switch", "-q", "work")
    git("rebase", "main")
    const again = [{ kind: "HAND", title: "fix(front): mine (T-P6-1)", hunks: hand }]
    expect(found()).toEqual(again)
    git("switch", "-q", "-c", "joined", "main")
    git("cherry-pick", "work")
    expect(found()).toEqual(again)
  })

  it("the known case: the line of T-P6-455 that fell out when T-P6-461 was laid on it", () => {
    const init = "packages/front/src/lower/module-init.ts"
    const reads = (reflect: string, condition: string) => `export function readsAny(access: Node): void {\n  const member = nameOf(access)\n  const every = member === "get"\n${reflect}  if (${condition}) return\n  out.writes.add("any")\n}\n`
    put(init, reads("", "!every && !readsByName(member)"))
    commit("T-P6-400: the reader")
    both(() => put(init, reads("", "!every && !readsByName(member) && !calls(access)")), () => put(init, reads('  const reflect = member === "get" && textOf(base.name) === "Reflect"\n', "!every && !reflect && !readsByName(member)")))
    rebaseTo(() => put(init, reads("", "!every && !readsByName(member) && !calls(access)")))
    expect(minus()).toContain('const reflect = member === "get" && textOf(base.name) === "Reflect"')
  })

  it.each<[string, () => void, () => void, () => void, string]>([
    ["main took a condition out, and the side of the branch won", () => put(F, body("if (known(a) && old(b) && mine(b)) return a")), () => put(F, body("if (known(a)) return a")), () => put(F, body("if (known(a) && old(b) && mine(b)) return a")), "if (known(a)) return a"],
    ["a guard is gone, and a block with all its words stands there", () => put(F, body("if (blocked.length > 9) {", "  log(a)", "  return", "}")), () => put(F, body("if (blocked) return", "const x = 1")), () => put(F, body("if (blocked.length > 9) {", "  log(a)", "  return", "}")), "if (blocked) return"],
    ["the same guard is new in another file", () => put(F, body("const x = 2")), () => put(F, body(GUARD, "const x = 1")), () => { put(F, body("const x = 2")); put("tests/other.test.ts", `  ${GUARD}\n`) }, GUARD],
    ["the same guard is new elsewhere in the file", () => put(F, body("const x = 2")), () => put(F, body(GUARD, "const x = 1")), () => put(F, `${body("const x = 2")}function g(a) {\n  ${GUARD}\n}\n`), GUARD],
    ["a line of a workflow", () => put(".github/workflows/ci.yml", "a: 2\n"), () => put(".github/workflows/ci.yml", "a: 1\nrun: pnpm check\n"), () => put(".github/workflows/ci.yml", "a: 2\n"), "run: pnpm check"],
  ])("%s: no excuse", (_what, mine, theirs, result, line) => {
    put(".github/workflows/ci.yml", "a: 1\n")
    if (_what.startsWith("main took")) put(F, body("if (known(a) && old(b)) return a"))
    commit("T-P6-3: before")
    both(mine, theirs)
    rebaseTo(result)
    expect(minus()).toContain(line)
  })

  const table = (n: number) => `it.each([\n${Array.from({ length: n }, (_, i) => `  ["case ${i}", ${i}],\n`).join("")}])("%s", (_, i) => expect(f(i)).toBe(i))\n`
  const rows = (name: string, n: number) => Array.from({ length: n }, (_, i) => `it("${name} ${i}", () => expect(${name}(${i})).toBe(${i}))\n`).join("")
  const page = (n: number) => Array.from({ length: n }, (_, i) => `Rule ${i} says that it holds.\n`).join("")
  it.each<[string, string, string, string]>([
    ["the table of an it.each cut from 200 cases to 2", "packages/front/test/a.test.ts", table(200), table(2)],
    ["six rows of main for six others", "packages/front/test/a.test.ts", rows("old", 6), rows("mine", 6)],
    ["a page of the spec cut from 400 lines to 3", "spec/a.md", page(400), page(3)],
    ["a whole file", "packages/translate/test/array-sort.test.ts", rows("sort", 16), ""],
  ])("%s: red in the join, and the author's own business in his first version", (_what, file, was, is) => {
    put(file, was)
    commit("T-P6-3: before")
    both(() => put(file, is), () => put(F, body("const x = 7")))
    git("rebase", "main")
    expect(found(), "he did it, and git laid it on main").toEqual(QUIET)
    git("switch", "-q", "main")
    git("branch", "-q", "-D", "work")
    both(() => put(F, body("const x = 8"), ), () => put(F, body("const x = 9")), "T-P6-2: another")
    rebaseTo(() => {
      put(F, body("const x = 8"))
      put(file, is)
    })
    expect(minus()).toEqual(expect.arrayContaining(was.trimEnd().split("\n").filter((line) => !is.includes(line)).map((line) => line.trim())))
  })

  it("a resolution that git remembered is one made by hand, and settings of git hide nothing", () => {
    both(() => put(F, body("const x = 2")), () => put(F, body("const x = 1", GUARD)))
    rebaseTo(() => put(F, body("const x = 2")))
    const plain = found()
    for (const setting of ["rerere.enabled", "diff.noprefix", "diff.mnemonicPrefix", "log.showSignature"]) git("config", setting, "true")
    git("config", "merge.conflictStyle", "zdiff3")
    git("config", "color.ui", "always")
    expect(minus()).toContain(GUARD)
    expect(found()).toEqual(plain)
  })

  it("of two ways the one with the least to read counts, and a wrong one on the way to a right one is not printed", () => {
    both(() => put(F, body("const x = 2")), () => put(F, `// main\n${body("const x = 1")}`))
    const first = git("rev-parse", "HEAD")
    git("switch", "-q", "-c", "wrong", "main")
    git("cherry-pick", "--no-commit", first)
    put(F, body("const x = 2"))
    git("add", "-A")
    git("commit", "-q", "-C", first)
    expect(minus()).toEqual(["// main"])
    git("switch", "-q", "work")
    git("rebase", "main")
    expect(found()).toEqual(QUIET)
  })
})

describe("a commit that is changed in place", () => {
  const laid = () => {
    both(() => put(F, body("const x = 1", "const y = 2")), () => put(F, `// main\n${body("const x = 1")}`))
    git("rebase", "main")
  }
  const amend = () => {
    git("add", "-A")
    git("commit", "-q", "--amend", "--no-edit")
  }

  it("is red when a line of its parent goes that its version before still had", () => {
    laid()
    change(F, "// main\n", "")
    amend()
    expect(found()).toEqual([{ kind: "HAND", title: MINE, hunks: [{ file: F, minus: ["// main"], plus: [] }] }])
  })

  it("is quiet for what it adds, for its own lines, and before the branch was laid on another base", () => {
    laid()
    change(F, "const y = 2", "const y = 3\n  const z = 4")
    amend()
    expect(found()).toEqual(QUIET)
    git("switch", "-q", "-c", "new", "main")
    put("notes.md", "one\n")
    commit("T-P6-5: a note less")
    put("notes.md", "")
    amend()
    expect(found()).toEqual(QUIET)
  })
})

describe("a commit without an earlier version", () => {
  it("made after a rebase, it is named with each line that it takes out and the new base had brought, or brings back", () => {
    put(F, body("const x = 1", "old(a)"))
    commit("T-P6-3: before")
    both(() => put("mine.ts", "export const m = 1\n"), () => put(F, body(GUARD, "const x = 1")))
    git("rebase", "main")
    put(F, body("const x = 1"))
    commit("T-P6-1: resolved")
    put(F, body("const x = 1", "old(a)"))
    commit("T-P6-1: resolved again")
    const items = [
      { kind: "NOT JUDGED", title: "T-P6-1: resolved", hunks: [{ file: F, minus: [`  ${GUARD}`], plus: [] }] },
      { kind: "NOT JUDGED", title: "T-P6-1: resolved again", hunks: [{ file: F, minus: [], plus: ["  old(a)"] }] },
    ]
    expect(found()).toEqual(items)
    // Another rebase does not make it one that was compared.
    git("switch", "-q", "main")
    put("other.md", "x\n")
    commit("T-P6-8: other")
    git("switch", "-q", "work")
    git("rebase", "main")
    expect(found()).toEqual(items)
  })

  it("in a file where a hand worked, every line that it takes out is named; what it adds or does elsewhere is quiet, and counted", () => {
    both(() => put(F, body("const x = 2")), () => put(F, body("const x = 3")))
    rebaseTo(() => put(F, body("const x = 5")))
    change(F, "  const one = start(a)\n", "")
    commit("T-P6-1: resolved")
    change(F, "  return two\n", "  log(two)\n  return two\n")
    put("notes.md", "one\n")
    commit("T-P6-1: more")
    expect(kinds()).toEqual([`HAND ${MINE}`, "NOT JUDGED T-P6-1: resolved"])
    expect(madeByHand(root)).toMatchObject({ commits: 3, later: [{ title: MINE, out: 1 }, { title: "T-P6-1: more", out: 1 }] })
  })

  it("the same cut in a commit of its own is no line of a new base: it is named with its size, not red", () => {
    const log = vi.spyOn(console, "log").mockReturnValue()
    put("a.test.ts", Array.from({ length: 200 }, (_, i) => `row(${i})\n`).join(""))
    commit("T-P6-3: before")
    both(() => put("mine.ts", "export const m = 1\n"), () => put("notes.md", "one\n"))
    git("rebase", "main")
    put("a.test.ts", "row(0)\n")
    commit("T-P6-1: resolved")
    expect(main([], root)).toBe(0)
    expect(log.mock.calls.flat().join("\n")).toMatch(/^ {2}\w{9} takes out 199 line\(s\) {2}T-P6-1: resolved$/m)
    expect(log.mock.calls.flat()).toContain("What these commits take out was never held against git's own merge:")
  })

  it("on a branch that never moved, it is its author's business", () => {
    git("switch", "-q", "-c", "work")
    commit(MINE)
    put(F, "")
    commit("T-P6-1: all gone")
    expect(found()).toEqual(QUIET)
  })

  it("made anew on another base, all in one second: its title finds the version before", () => {
    still = true
    both(() => put(F, body("const x = 2")), () => put(F, body("const x = 1", GUARD)), "T-P6-2: names a task that nobody asked for")
    git("reset", "-q", "--hard", "main")
    put(F, body("const x = 2"))
    commit("T-P6-2: names a task that nobody asked for")
    expect(minus()).toContain(GUARD)
  })

  it("several commits in one second under one name: another task and other files are no version of it", () => {
    still = true
    both(() => put(F, body("const x = 2")), () => put(F, body("const x = 1", GUARD)), "T-P6-7: another agent")
    git("switch", "-q", "-c", "third", "main~1")
    put("third.md", "x\n")
    commit("a note without a task")
    git("switch", "-q", "-c", "new", "main")
    put(F, body("const x = 5", GUARD))
    commit("T-P6-5: mine")
    expect(found()).toEqual(QUIET)
  })

  it("two commits of a branch in one second: the version of the one is none of the other", () => {
    still = true
    both(() => put(F, body("const x = 2")), () => put("notes.md", "one\n"), "the first half")
    put(F, body("const x = 2", "const y = 3"))
    commit("the second half")
    git("rebase", "main")
    expect(found()).toEqual(QUIET)
  })

  it("made anew at another time, its title finds the version before", () => {
    both(() => put(F, body("const x = 2")), () => put(F, body("const x = 1", GUARD)))
    git("switch", "-q", "-c", "new", "main")
    put(F, body("const x = 2"))
    commit(MINE)
    expect(kinds()).toEqual([`HAND ${MINE}`])
  })

  it("a version of the same second: the one that stands on less is the first", () => {
    still = true
    both(() => put(F, body("const x = 2")), () => put(F, body("const x = 1", GUARD)))
    rebaseTo(() => put(F, body("const x = 2")))
    git("commit", "-q", "--amend", "--allow-empty", "-m", "T-P6-1: another title")
    expect(kinds()).toEqual(["HAND T-P6-1: another title"])
  })

  it("the same title on other files is no version of it", () => {
    both(() => put("mine.ts", "export const m = 1\n"), () => put(F, body(GUARD)), "review, done")
    git("switch", "-q", "-c", "new", "main")
    put("notes.md", "one\n")
    commit("review, done")
    expect(found()).toEqual(QUIET)
  })

  it("that is not the first one, but git knows no other: it is printed whole", () => {
    both(() => put(F, body("const x = 2")), () => put(F, body("const x = 1", GUARD)))
    const old = git("rev-parse", "HEAD")
    git("switch", "-q", "-c", "new", "main")
    conflicts("cherry-pick", old)
    put(F, body("const x = 2"))
    git("add", "-A")
    git("cherry-pick", "--continue")
    git("branch", "-D", "work")
    git("reflog", "expire", "--expire=now", "--all")
    expect(found()).toEqual([{ kind: "NOT JUDGED", title: MINE, hunks: [{ file: F, minus: ["  const x = 1", `  ${GUARD}`], plus: ["  const x = 2"] }] }])
  })
})

describe("a branch that moved without a rebase (a23725fad9c9aea9e, 2026-12-29)", () => {
  const drops = () => put(F, body("const x = 2"))
  const guarded = () => put(F, body("const x = 1", GUARD))

  it.each<[string, () => void]>([
    ["a squash with a new title", () => { git("reset", "-q", "--soft", "main"); commit("T-P6-1: the whole task in one commit") }],
    ["a new author date and another title after a rebase", () => { rebaseTo(drops); git("commit", "-q", "--amend", "--reset-author", "-m", "T-P6-1: another title") }],
  ])("%s: the same task stood on an older base, so what came since is held against it", (_what, move) => {
    both(drops, guarded)
    move()
    expect(kinds()).toEqual([expect.stringMatching(/^NOT JUDGED T-P6-1: /)])
    expect(minus()).toContain(GUARD)
  })

  it("a task that was begun anew and takes out nothing that came since is quiet, and so is one on other files", () => {
    both(drops, () => put("notes.md", "one\n"))
    git("switch", "-q", "-c", "anew", "main")
    put(F, body("const x = 3"))
    commit("T-P6-1: begun anew")
    put("notes.md", "")
    commit("T-P6-1: other files")
    expect(found()).toEqual(QUIET)
  })

  it("an older commit of the task on other files does not make this one red; it is on the list", () => {
    both(() => put("mine.ts", "x\n"), guarded)
    git("switch", "-q", "-c", "anew", "main")
    put(F, body("const x = 1"))
    commit("T-P6-1: takes the guard out")
    expect(madeByHand(root)).toMatchObject({ items: [], later: [{ title: "T-P6-1: takes the guard out", out: 1 }] })
  })

  it("an old copy that was never committed keeps its name on the list after a rebase", () => {
    git("switch", "-q", "-c", "work")
    put(F, "")
    commit(MINE)
    git("switch", "-q", "main")
    put("notes.md", "one\n")
    commit("T-P6-9: main")
    git("switch", "-q", "work")
    git("rebase", "main")
    expect(madeByHand(root)).toMatchObject({ items: [], held: 1, later: [{ title: MINE, out: 5 }] })
  })

  it("a squash of commits that named no task is on the list, and so is a commit on a branch that never moved, with its amends", () => {
    both(drops, guarded, "wip")
    git("reset", "-q", "--soft", "main")
    commit("T-P6-1: whole")
    expect(madeByHand(root)).toMatchObject({ items: [], later: [{ title: "T-P6-1: whole", out: 2 }] })
    git("switch", "-q", "-c", "fresh", "main")
    put("mine.ts", "x\n")
    commit("T-P6-4: mine")
    put(F, "")
    git("add", "-A")
    git("commit", "-q", "--amend", "--no-edit")
    expect(madeByHand(root)).toMatchObject({ items: [], later: [{ title: "T-P6-4: mine", out: 6 }] })
  })

  it("a file that main turned into a folder, and back, has no lines there", () => {
    put("a", "one\ntwo\n")
    commit("T-P6-3: a file")
    both(() => put("mine.ts", "x\n"), () => {
      rmSync(path.join(root, "a"))
      put("a/b.ts", "three\n")
      put(F, body("const x = 1", GUARD))
    })
    git("rebase", "main")
    rmSync(path.join(root, "a"), { recursive: true })
    put("a", "one\ntwo\n")
    put(F, body("const x = 1"))
    commit("T-P6-1: resolved")
    expect(minus()).toEqual(expect.arrayContaining(["three", GUARD]))
  })

  it("a squash whose title names no task is on the list: nobody can look up what it was made of", () => {
    both(drops, guarded)
    git("reset", "-q", "--soft", "main")
    commit("all in one")
    expect(madeByHand(root)).toMatchObject({ items: [], later: [{ title: "all in one", out: 2 }] })
  })

  it("a merge of main, and then a commit that drops main's line", () => {
    both(() => put("mine.ts", "x\n"), guarded)
    git("merge", "-q", "--no-ff", "--no-edit", "main")
    put(F, body("const x = 1"))
    commit("T-P6-1: resolved")
    put("n.md", "n\n")
    commit("T-P6-1: more")
    for (const main of ["main", "main~1"]) expect(madeByHand(root, { main }).items, main).toMatchObject([{ kind: "NOT JUDGED", title: "T-P6-1: resolved", hunks: [{ file: F, minus: [`  ${GUARD}`] }] }])
  })

  it("a file in which a merge was settled by hand is one where a hand worked", () => {
    both(drops, guarded)
    conflicts("merge", "--no-edit", "main")
    put(F, body("const x = 2", GUARD))
    git("add", "-A")
    git("commit", "-q", "-m", "Merge main")
    change(F, "  const one = start(a)\n", "")
    commit("T-P6-1: more")
    expect(kinds()).toEqual(["HAND Merge main", "NOT JUDGED T-P6-1: more"])
    expect(madeByHand(root)).toMatchObject({ commits: 3, held: 1 })
  })

  it("main took a file out that the branch had changed, and it stays: git leaves it there, and names it", () => {
    const log = vi.spyOn(console, "log").mockReturnValue()
    both(drops, () => rmSync(path.join(root, F)))
    rebaseTo(() => {})
    expect(madeByHand(root).items).toMatchObject([{ kind: "HAND", title: MINE, hunks: [{ file: F, minus: [], plus: [], conflict: true }] }])
    expect(main([], root)).toBe(0)
    expect(log.mock.calls.flat().join("\n")).toContain("git found a conflict in this file and left no mark in it")
  })

  it("an amend after a clean rebase that brings back what main took out", () => {
    const letters = (...without: string[]) => ["a()", "b()", "c()", "d()", "e()", "f()"].filter((each) => !without.includes(each)).join("\n")
    put("two.ts", `${letters()}\n`)
    commit("T-P6-3: two")
    both(() => put("two.ts", `${letters()}\nmine()\n`), () => put("two.ts", `${letters("b()")}\n`))
    git("rebase", "main")
    put("two.ts", `${letters()}\nmine()\n`)
    git("add", "-A")
    git("commit", "-q", "--amend", "--no-edit")
    expect(found()).toEqual([{ kind: "HAND", title: MINE, hunks: [{ file: "two.ts", minus: [], plus: ["b()"] }] }])
  })

  const cutPage = () => put("spec/a.md", "Rule 0.\n")
  const pageOf400 = () => {
    put("spec/a.md", Array.from({ length: 400 }, (_, i) => `Rule ${i}.\n`).join(""))
    commit("T-P6-3: the page")
  }
  it("an amend after a clean rebase that cuts what main did not touch is on the list with its size", () => {
    pageOf400()
    both(drops, () => put("notes.md", "one\n"))
    git("rebase", "main")
    cutPage()
    git("add", "-A")
    git("commit", "-q", "--amend", "--no-edit")
    expect(madeByHand(root)).toMatchObject({ items: [], later: [{ title: MINE, out: 400 }] })
  })

  it("a commit that drops a line of main and cuts a page: the line is red, and the page is on the list, also once the line has its word", () => {
    pageOf400()
    both(() => put("mine.ts", "x\n"), guarded)
    git("rebase", "main")
    put(F, body("const x = 1"))
    cutPage()
    commit("T-P6-1: resolved")
    const later = [{ title: "T-P6-1: resolved", out: 399 }]
    const { items } = madeByHand(root)
    expect(items).toMatchObject([{ hunks: [{ file: F }] }])
    commit(`T-P6-1: read\n\nRead-by-hand: ${hashOf(items[0]!.hunks[0]!)}`)
    expect(madeByHand(root)).toMatchObject({ items: [], later })
  })

  it("the law of the plan is written by hand, unlike its trackers", () => {
    const law = (...lines: string[]) => put(".plan/PROTOCOL.md", ["one", "two", ...lines, ""].join("\n"))
    law()
    commit("T-P6-3: the law")
    both(() => law("mine"), () => { law("never force"); put(".plan/TRACKER.md", "x\n") })
    rebaseTo(() => { law("mine"); put(".plan/TRACKER.md", "") })
    expect(found().flatMap(({ hunks }) => hunks.map(({ file }) => file))).toEqual(expect.arrayContaining([".plan/PROTOCOL.md"]))
    expect(minus()).toContain("never force")
    expect(minus()).not.toContain("x")
  })

  it("the green sentence says how many commits were compared with nothing", () => {
    const log = vi.spyOn(console, "log").mockReturnValue()
    both(drops, () => put("notes.md", "one\n"))
    git("rebase", "main")
    put("mine.ts", "x\n")
    commit("T-P6-1: more")
    main([], root)
    // The name stays after a rebase: what the first version took out was held against nothing.
    expect(log.mock.calls.flat().slice(0, -1)).toEqual([expect.stringMatching(/^What these commits take out/), expect.stringMatching(/^ {2}\w{9} takes out 1 line\(s\) {2}T-P6-1: mine$/)])
    expect(log.mock.calls.flat().slice(-1)).toEqual(["check-lost-lines: nothing to read (2 commits: 1 held against git's own merge, 1 first made on their present base and compared with nothing)"])
  })
})

describe("a merge commit", () => {
  const merge = (result: () => void) => {
    both(() => put("mine.ts", "export const m = 1\n"), () => put(F, body("const x = 1", GUARD)))
    git("merge", "-q", "--no-commit", "--no-ff", "main")
    result()
    git("add", "-A")
    git("commit", "-q", "-m", "Merge main")
    // main is in it, so it is judged against main as it was.
    return madeByHand(root, { main: "main~1" }).items.filter(({ title }) => title === "Merge main")
  }
  it("is compared with git's own merge of its parents, in a file that the branch never changed too", () => {
    expect(merge(() => put(F, body("const x = 1")))).toMatchObject([{ kind: "HAND", hunks: [{ file: F, minus: [`  ${GUARD}`], plus: [] }] }])
  })
  it("is quiet where it is that", () => {
    expect(merge(() => {})).toEqual(QUIET)
  })
})

describe("a commit says that a hunk was read", () => {
  const lose = () => {
    both(() => put(F, body("const x = 2")), () => put(F, body("const x = 1", GUARD)))
    rebaseTo(() => put(F, body("const x = 2")))
  }

  it("prints what is to read with the line that says it was read, stops nothing, and is short once a commit says so", () => {
    const log = vi.spyOn(console, "log").mockReturnValue()
    lose()
    expect(main([], root)).toBe(0)
    const said = log.mock.calls.flat().join("\n")
    expect(said).toContain(`      -  ${GUARD}`)
    expect(said).toMatch(/^HAND {2}\w{9} T-P6-1: mine$/m)
    expect(said).toContain("2 hunk(s) to read in 1 commit(s) (1 commits: 1 held")
    const word = /Read-by-hand: .*/.exec(said)![0]
    commit(`T-P6-1: read\n\n${word}`)
    log.mockClear()
    expect(main([], root)).toBe(0)
    expect(log.mock.calls.flat()).toContain("check-lost-lines: nothing to read (2 commits: 1 held against git's own merge, 1 first made on their present base and compared with nothing; 2 hunks that a commit says were read)")
    // The marks of a conflict name other commits after the next rebase; the hash is the same.
    git("switch", "-q", "main")
    put("other.md", "x\n")
    commit("T-P6-8: other")
    git("switch", "-q", "work")
    git("rebase", "main")
    expect(main([], root)).toBe(0)
  })

  it("a word counts once: the same text lost a second time is red, and a word for nothing is said", () => {
    const log = vi.spyOn(console, "log").mockReturnValue()
    both(() => put("mine.ts", "export const m = 1\n"), () => put(F, body(GUARD, "const x = 1", GUARD)))
    git("rebase", "main")
    put(F, body("const x = 1", GUARD))
    commit("T-P6-1: resolved")
    const [hunk] = madeByHand(root).items[0]!.hunks
    commit(`T-P6-1: read\n\nRead-by-hand: ${hashOf(hunk!)} 0011223344`)
    expect(madeByHand(root)).toMatchObject({ items: [], named: 1, unused: ["0011223344"] })
    main([], root)
    expect(log.mock.calls.flat()).toContain("check-lost-lines: Read-by-hand names what is not there: 0011223344")
    put(F, body("const x = 1"))
    commit("T-P6-1: resolved once more")
    expect(kinds()).toEqual(["NOT JUDGED T-P6-1: resolved once more"])
  })
})

it("files that are made again, those of the plan and those that are no text are counted, not judged", () => {
  const log = vi.spyOn(console, "log").mockReturnValue()
  put("lean/TsLeanCorpus/A.lean", "def a := 1\n")
  put("pnpm-lock.yaml", "a: 1\n")
  put("a.bin", "\0one")
  commit("T-P6-3: before")
  both(() => put("mine.ts", "export const m = 1\n"), () => put("lean/TsLeanCorpus/A.lean", "def a := 2\n"))
  git("rebase", "main")
  for (const file of ["lean/TsLeanCorpus/A.lean", "pnpm-lock.yaml", ".plan/a.md"]) put(file, "")
  put("a.bin", "\0two")
  commit("T-P6-1: made again")
  expect(main([], root)).toBe(0)
  expect(log.mock.calls.flat().join("\n")).toMatch(/not looked at: 1 of \.plan\/, 1 of files that are no text, 1 of lean\/TsLeanCorpus\/, 1 of pnpm-lock\.yaml\)$/)
  expect(["a.ts", "a.sh", "a.yml", "Makefile", "lean/TsLean/Num.lean", "spec/a.md"].filter((file) => !isJudged(file))).toEqual([])
})

describe("the parts", () => {
  it("reads the hunks of a diff: a renamed file, one that is gone, a line that looks like a header, and one with no line at its end", () => {
    const diff = ["diff --git a/x.ts b/y.ts", "similarity index 90%", "--- a/x.ts", "+++ b/y.ts", "@@ -1 +1 @@", "--- a", "\\ No newline at end of file", "+++ b", "diff --git a/z.ts b/z.ts", "--- a/z.ts", "+++ /dev/null", "@@ -1,2 +0,0 @@", "-  one", "-two", "diff --git a/b.gz b/b.gz", "Binary files a/b.gz and b/b.gz differ"]
    expect(hunksOf(diff.join("\n"))).toEqual([
      { file: "y.ts", minus: ["-- a"], plus: ["++ b"] },
      { file: "z.ts", minus: ["  one", "two"], plus: [] },
      { file: "b.gz", minus: [], plus: [], binary: true },
    ])
  })

  it("counts how often a line is gone", () => {
    expect(goneFrom("a\na\nb\nc\n\n", "a\na\nb\n", "a\n")).toEqual(["a", "b"])
    expect(goneFrom("a\n", "x\n", "")).toEqual([])
  })

  it("a hash is that of the file, the lines and their side, not of the commits in the marks", () => {
    const of = (file: string, was: string[], is: string[]) => hashOf({ file, minus: was, plus: is })
    expect(of("a", ["<<<<<<< 0011"], [])).toBe(of("a", ["<<<<<<< 2233"], []))
    expect(new Set([of("a", ["x"], []), of("a", [], ["x"]), of("b", ["x"], []), of("a", ["x", "y"], []), of("a", ["x y"], [])]).size).toBe(5)
  })

  it("reads the words of all messages together", () => {
    expect(namedIn("title\n\nRead-by-hand: 0011223344 aabbccddee\nRead-by-hand: 0011223344 \n Read-by-hand: 1111111111\nRead-by-hand: 22\n")).toEqual(new Map([["0011223344", 2], ["aabbccddee", 1]]))
  })

  it("a failure of git is no green: a commit that is not there, a tree that cannot be read", () => {
    expect(() => madeByHand(root, { main: "nowhere" })).toThrow(/git merge-base nowhere/)
    both(() => put(F, body("const x = 1", "const y = 2")), () => put(F, `// main\n${body("const x = 1")}`))
    const blob = git("rev-parse", `HEAD:${F}`)
    git("rebase", "main")
    const place = path.join(root, ".git/objects", blob.slice(0, 2), blob.slice(2))
    renameSync(place, `${place}.away`)
    expect(() => madeByHand(root)).toThrow(/^git /)
  })

  it("refuses a word that it does not know", () => {
    vi.spyOn(console, "error").mockReturnValue()
    expect([main(["T-P6-1"], root), main(["--main"], root)]).toEqual([2, 2])
  })
})

describe("T-P6-759: a branch that was laid anew many times", () => {
  const BIG = "scripts/big.mjs"
  const MARK = "const theOnlyOne = 1"
  /** Three commits that were each laid on two other bases, and a new one that takes a line of main out of `BIG`, which no base changed, and one out of `F`. */
  const laidAnew = () => {
    put(BIG, `${MARK}\nconst other = 2\n`)
    commit("T-P6-7: a big file")
    git("switch", "-q", "-c", "work")
    for (const n of [1, 2, 3]) {
      put(`mine${n}.md`, `${n}\n`)
      commit(`T-P6-${n}: mine`)
    }
    for (const n of [1, 2]) {
      git("switch", "-q", "main")
      put(F, body("const x = 1", ...Array.from({ length: n }, (_, i) => `if (guard${i}) return`)))
      commit(`T-P6-9: guard ${n}`)
      git("switch", "-q", "work")
      git("rebase", "main")
    }
    put(BIG, "const other = 3\n")
    put(F, body("const x = 1"))
    commit("T-P6-5: new")
  }
  /** `git` runs through a script that does `work` with the arguments; `$GIT` is the real one. */
  const throughShim = (work: string): void => {
    const folder = path.join(root, ".git", "shim")
    mkdirSync(folder)
    writeFileSync(path.join(folder, "git"), `#!/bin/sh\nGIT=${outputOf("sh", ["-c", "command -v git"]).trim()}\n${work}\nexec "$GIT" "$@"\n`, { mode: 0o755 })
    vi.stubEnv("PATH", `${folder}:${process.env.PATH}`)
  }
  afterEach(() => void vi.unstubAllEnvs())
  const GONE = ["if (guard0) return", "if (guard1) return"]

  it("each content is read once, however many trees have it", () => {
    laidAnew()
    const log = path.join(root, ".git", "contents")
    throughShim(`case "$*" in *"cat-file --batch -z"*) "$GIT" "$@" | tee -a "${log}"; exit;; esac`)
    expect(minus()).toEqual(GONE)
    expect(readFileSync(log, "utf8").split(MARK)).toHaveLength(2)
  })

  it("the list is the same when each file is a part of its own", () => {
    laidAnew()
    const whole = madeByHand(root)
    expect(whole.items.flatMap(({ hunks }) => hunks.flatMap((hunk) => hunk.minus.map((line) => line.trim())))).toEqual(GONE)
    const log = path.join(root, ".git", "questions")
    throughShim(`case "$*" in *"cat-file --batch -z"*) echo asked >> "${log}";; esac`)
    const questions = (range: { part?: number }): number => {
      writeFileSync(log, "")
      expect(madeByHand(root, range)).toEqual(whole)
      return readFileSync(log, "utf8").split("\n").length
    }
    expect(questions({ part: 1 })).toBeGreaterThan(questions({}))
  })

  it.each([
    ["ends with an error", "exit 3", /^git cat-file --batch -z: /],
    ["ends in the middle of an answer", `"$GIT" "$@" | head -c 90; exit 0`, /^git cat-file: /],
  ])("it is no list when git %s", (_what, end, message) => {
    laidAnew()
    throughShim(`case "$*" in *"cat-file --batch -z"*) ${end};; esac`)
    expect(() => madeByHand(root)).toThrow(message)
  })
})
