import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { DONE, git, put, world, type World } from "./support/gate-world.ts"

/** `--merge` when main holds an earlier landing of the task (T-P6-437), in repositories of their own. */

describe("node scripts/gate.mjs --merge after an earlier landing of the task (T-P6-437)", { timeout: 120_000 }, () => {
  /** A landing under `subject` with its trackers, what `then` does to main, and a branch that goes on from the landing. */
  const landedBefore = (subject: string, then: (made: World) => void) => {
    const made = world({ ...DONE })
    const { primary, work, commit, gate, ran } = made
    commit(primary, { "a/list": "1\n2\n3\n4\n5\n6\n", "a/old": "old\n" })
    commit(primary, { "a/x": "1", "a/old": "new\n", "a/list": "1\nmine\n2\n3\n4\n5\n6\n" })
    git(primary, "commit", "-q", "--amend", "-m", subject)
    const landing = git(primary, "rev-parse", "--short", "HEAD")
    commit(primary, { ".plan/TRACKER.md": "new" })
    git(primary, "commit", "-q", "--amend", "-m", "T-P0-01: regenerate both trackers (done)")
    git(work, "rebase", "-q", "main")
    commit(work, { "a/more": "1" })
    const before = git(primary, "rev-parse", "main")
    then(made)
    const theirs = git(primary, "rev-parse", "main")
    git(primary, "reset", "-q", "--hard", before)
    expect(gate().status).toBe(0)
    git(primary, "reset", "-q", "--hard", theirs)
    ran()
    return { ...made, landing, theirs, head: git(work, "rev-parse", "HEAD") }
  }
  const named = ({ primary, commit }: World, subject: string, files: Record<string, string>) => {
    commit(primary, files)
    git(primary, "commit", "-q", "--amend", "-m", subject)
  }
  const revert = ({ primary }: World) => void git(primary, "revert", "--no-edit", "HEAD~1")
  const byHand = ({ primary, commit }: World) => void commit(primary, { "a/x": "0", "b/z": "1" })
  it.each<[string, (made: World) => void, RegExp]>([
    ["by git revert", revert, /T-P0-01 landed before[^]*T-P0-01: the repair: taken back or changed since in a\/list, a\/old, a\/x\n[^]*\nWas it taken back/],
    ["by hand, in part and among other changes", byHand, /taken back or changed since in a\/x\n/],
    ["or not: the same line was changed again", ({ primary, commit }) => void commit(primary, { "a/x": "2" }), /other commits changed the same lines since, so nobody can tell/],
    ["before the task landed again", (made) => {
      revert(made)
      named(made, "T-P0-01: more", { "a/second": "1" })
      named(made, "T-P0-01: regenerate both trackers (done)", { ".plan/TRACKER.md": "newer" })
    }, /T-P0-01: the repair: taken back or changed since in a\/list, a\/old, a\/x\n[^]*\nWas/],
  ])("stops when an earlier landing of the task was taken back %s", (_title, then, message) => {
    const { primary, work, gate, head, theirs, landing } = landedBefore("T-P0-01: the repair", then)
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(message) })
    expect([git(work, "rev-parse", "HEAD"), git(primary, "rev-parse", "main")]).toEqual([head, theirs])
    // A person who rebases loses the landing the same way.
    git(work, "rebase", "-q", "main")
    expect(gate().status).toBe(0)
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(message) })
    expect(gate("--merge", "--without", git(primary, "rev-parse", "--short", "main")).out, "another commit").toMatch(message)
    expect(gate("--merge", "--without", landing).out).toContain("MERGED")
  })
  it("a conflict in the trackers, which the gate solves by itself, hides no landing that was taken back (T-P6-703)", () => {
    const { primary, work, gate, head, theirs, landing } = landedBefore("T-P0-01: the repair", (made) => {
      revert(made)
      made.commit(made.work, { ".plan/TRACKER.md": "of the branch" })
      made.commit(made.primary, { ".plan/TRACKER.md": "of main" })
    })
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(/T-P0-01 landed before[^]*taken back or changed since in a\/list, a\/old, a\/x\n/) })
    expect([git(work, "rev-parse", "HEAD"), git(primary, "rev-parse", "main")]).toEqual([head, theirs])
    expect(gate("--merge", "--without", landing).out).toMatch(/those of main stand[^]*MERGED/)
  })
  it.each<[string, (made: World) => void, string]>([
    ["the commit of another task that changed a line", (made) => named(made, "T-P0-02: two", { "a/x": "2" }), "a/x: missing since HASH T-P0-02: two\n      | 1\n"],
    ["the one that took a file away", (made) => {
      git(made.primary, "rm", "-q", "a/x")
      git(made.primary, "commit", "-qm", "T-P0-02: no x")
    }, "a/x: missing since HASH T-P0-02: no x\n      | 1\n"],
    ["the one that put a removed line back", (made) => named(made, "T-P0-02: back", { "a/old": "old\n" }), "a/old: there again since HASH T-P0-02: back\n      | old\n"],
    ["no line that was there before the landing", (made) => named(made, "T-P0-02: two", { "a/list": "uno\nother\n2\n3\n4\n5\n6\n" }), "a/list: missing since HASH T-P0-02: two\n      | mine\n"],
    ["this branch", ({ work, commit }) => void commit(work, { "a/x": "2" }), "a/x: missing since this branch\n      | 1\n"],
    // A rebase whose conflict was resolved for the wrong side: nothing tells it from a change that was meant, so the gate does not go on by itself.
    ["a rebase of another task that lost the landing", ({ primary }) => {
      git(primary, "switch", "-q", "-c", "two", "HEAD~2")
      put(primary, "a/x", "2")
      git(primary, "add", "-A")
      git(primary, "commit", "-qm", "T-P0-02: two")
      git(primary, "rebase", "-q", "-X", "theirs", "main")
      git(primary, "switch", "-q", "main")
      git(primary, "merge", "-q", "--ff-only", "two")
    }, "a/x: missing since HASH T-P0-02: two\n      | 1\n"],
  ])("a stop names the lines of the earlier landing that are not there, and %s", (_title, then, lines) => {
    const { primary, gate } = landedBefore("T-P0-01: the repair", then)
    const { status, out } = gate("--merge")
    expect(status).toBe(3)
    expect(out).toContain(`    ${lines.replace("HASH", git(primary, "rev-parse", "--short", "main"))}Was it taken back?`)
  })
  const text = (...lines: string[]): string => lines.map((line) => `${line}\n`).join("")
  it.each<[string, string, string[], string[], [string, string[]][], RegExp]>([
    ["a line that was moved and later lost stands under the commit that lost it", "a/f", ["1", "2", "3", "4", "5"], ["1", "mine", "2", "3", "4", "5"], [["moves", ["1", "2", "3", "4", "mine", "5"]], ["loses", ["1", "2", "3", "4", "5"]]], /a\/f: missing since \S+ T-P0-02: loses\n +\| mine\n/],
    ["the second copy of a line is back, beside another change", "a/f", ["same", "1", "2", "same", "3", "4", "v=old"], ["same", "1", "2", "3", "4", "v=new"], [["two", ["same", "1", "2", "same", "3", "4", "v=other"]]], /a\/f: missing since \S+ T-P0-02: two\n +\| v=new\n +a\/f: there again since \S+ T-P0-02: two\n +\| same \[2 times, 1 after the landing\]\n/],
    ["one of two copies is missing", "a/f", ["1", "2"], ["same", "1", "2", "same"], [["two", ["same", "1", "2"]]], /a\/f: missing since \S+ T-P0-02: two\n +\| same \[1 of 2 are there\]\n/],
    ["two copies that two commits lost stand under both", "a/f", ["1", "2", "3"], ["same", "1", "2", "same", "3"], [["one", ["1", "2", "same", "3"]], ["both", ["1", "2", "3"]]], /a\/f: missing since \S+ T-P0-02: one\n +\| same\n +a\/f: missing since \S+ T-P0-02: both\n +\| same\n/],
    ["a copy that was lost, put back and lost again stands under the last loss", "a/f", ["1", "2", "3"], ["same", "1", "2", "same", "3"], [["first", ["1", "2", "same", "3"]], ["again", ["same", "1", "2", "same", "3"]], ["last", ["same", "1", "2", "3"]]], /a\/f: missing since \S+ T-P0-02: last\n +\| same \[1 of 2 are there\]\n/],
    ["two copies that two commits brought back stand under both", "a/f", ["same", "1", "2", "same", "3"], ["1", "2", "3"], [["one", ["1", "2", "same", "3"]], ["both", ["same", "1", "2", "same", "3"]]], /a\/f: there again since \S+ T-P0-02: one\n +\| same\n +a\/f: there again since \S+ T-P0-02: both\n +\| same\n/],
    ["a blank line that the landing took out is back, beside another change", "a/f", ["1", "", "2", "3", "4", "v=1"], ["1", "2", "3", "4", "v=2"], [["two", ["1", "", "2", "3", "4", "v=3"]]], /a\/f: missing since \S+ T-P0-02: two\n +\| v=2\n +a\/f: and changes this list cannot name: [^\n]*\n/],
    ["a line that was taken out and put back is there", "a/f", ["1", "2", "3", "4"], ["1", "mine", "2", "3", "v", "4"], [["out", ["1", "2", "3", "v", "4"]], ["back", ["1", "mine", "2", "3", "v", "4"]], ["other", ["1", "mine", "2", "3", "w", "4"]]], /a\/f: missing since \S+ T-P0-02: other\n +\| v\n/],
    ["a blank line has no number of its own, and that is said", "a/f", ["1", "2", "3", "4", "v=1"], ["1", "", "2", "3", "4", "v=2"], [["two", ["1", "2", "3", "4", "v=3"]]], /a\/f: missing since \S+ T-P0-02: two\n +\| v=2\n +a\/f: and changes this list cannot name: [^\n]*\n/],
    ["a blank line alone names who changed the file", "a/f", ["1", "2"], ["1", "", "2"], [["two", ["1", "2"]]], /a\/f: this list cannot name what differs [^\n]*; changed since by \S+ T-P0-02: two\n/],
    ["the indentation is shown, and a name that git quotes is not", "a/fü", ["1", "2"], ["1", "  mine", "2"], [["two", ["1", "    mine", "2"]]], /a\/fü: missing since \S+ T-P0-02: two\n +\| {3}mine\n/],
  ])("a stop, by the number of each line: %s", (_title, file, before, landing, later, lines) => {
    const { gate } = landedBefore("T-P0-01: the repair", (made) => {
      named(made, "T-P0-02: before", { [file]: text(...before) })
      named(made, "T-P0-01: more", { [file]: text(...landing) })
      for (const [title, contents] of later) named(made, `T-P0-02: ${title}`, { [file]: text(...contents) })
    })
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(new RegExp(`(?:changed the same lines since, so nobody can tell|in ${file})\\n +${lines.source}Was it taken back`)) })
  })
  it("a stop writes out five lines for each commit, and says how many more there are", () => {
    const many = (text: string) => Array.from({ length: 8 }, (_, i) => `${text} ${i}\n`).join("")
    const { gate } = landedBefore("T-P0-01: the repair", (made) => {
      named(made, "T-P0-01: more", { "a/many": many("own") })
      named(made, "T-P0-02: two", { "a/many": many("other") })
    })
    expect(gate("--merge").out).toMatch(/a\/many: missing since \S+ T-P0-02: two\n(?: +\| own \d\n){5} +and 3 more\n/)
  })
  it("goes on after what the message says: the landing is applied again before the new commits", () => {
    const { primary, work, gate, landing, head } = landedBefore("T-P0-01: the repair", revert)
    git(work, "reset", "-q", "--hard", "main")
    git(work, "cherry-pick", landing, `${head}~1`, head)
    expect(gate().status).toBe(0)
    expect(gate("--merge").out).toContain("MERGED")
    expect(["a/x", "a/more"].map((file) => readFileSync(path.join(primary, file), "utf8"))).toEqual(["1", "1"])
  })
  it.each<[string, string, (made: World) => void]>([
    ["it is still there, and other lines of its files changed", "T-P0-01: the repair", ({ primary, commit }) => void commit(primary, { "a/list": "1\nmine\n2\n3\n4\n5\n6\nother\n" })],
    ["main applied it again", "T-P0-01: the repair", (made) => {
      revert(made)
      git(made.primary, "revert", "--no-edit", "HEAD")
    }],
    ["it was the landing of another task", "T-P0-011: other", revert],
    ["the change of another task was taken back that stood between a note and a repair of this one", "T-P0-01: the repair", (made) => {
      named(made, "T-P0-01: a note", { ".plan/note.md": "1" })
      named(made, "T-P0-02: other", { "b/x": "1" })
      named(made, "T-P0-01: more", { "a/second": "1", ".plan/note.md": "3" })
      named(made, "T-P0-01: regenerate both trackers (done)", { ".plan/TRACKER.md": "newer" })
      named(made, "T-P0-02: taken back", { "b/x": "0", ".plan/note.md": "2" })
    }],
  ])("an earlier landing does not stop the gate when %s", (_title, subject, then) => {
    const { primary, gate } = landedBefore(subject, then)
    expect(gate("--merge").out).toContain("MERGED")
    expect(readFileSync(path.join(primary, "a/more"), "utf8")).toBe("1")
  })
})
