import { chmodSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { branchOf, DONE, git, joint, put, started, until, world, type World } from "./support/gate-world.ts"

const ANSWERS = ".plan/LANDED-BEFORE.md"
/** The lines that a refusal prints for what main has lost, each with `reason`. */
const answersIn = (out: string, reason = "it was meant so"): string[] => [...out.matchAll(/^- (\w+ \w+): <why>$/gm)].map(([, pair]) => `- ${pair!}: ${reason}`)
/** What it prints for what the round itself takes away. */
const withoutIn = (out: string): string[] => out.split("Was it taken back?")[1]!.match(/--without [0-9a-f]+:[0-9a-f]{12}/g)?.flatMap((each) => each.split(" ")) ?? []
/** Writes these answers on main, after those that are there. */
const write = ({ primary, commit }: World, ...lines: string[]): void => {
  const before = git(primary, "ls-files", ANSWERS) === "" ? "# Answers\n\n" : readFileSync(path.join(primary, ANSWERS), "utf8")
  commit(primary, { [ANSWERS]: `${before}${lines.join("\n")}\n` })
}

/** `--merge` when main holds an earlier landing of the task (T-P6-437), in repositories of their own. */

describe("node scripts/gate.mjs --merge after an earlier landing of the task (T-P6-437)", { timeout: 120_000 }, () => {
  /** A landing under `subject` with its trackers, what `then` does to main, and a branch that goes on from the landing. The gate has judged the branch before that, with the exit code `first`. */
  const landedBefore = (subject: string, then: (made: World) => void, first = 0) => {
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
    expect(gate().status).toBe(first)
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
    const made = landedBefore("T-P0-01: the repair", then)
    const { primary, work, gate, head, theirs, landing, ran } = made
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(message) })
    expect([git(work, "rev-parse", "HEAD"), git(primary, "rev-parse", "main")]).toEqual([head, theirs])
    // A person who rebases loses the landing the same way. Then the gate asks before it runs anything (T-P6-727).
    git(work, "rebase", "-q", "main")
    const asked = gate()
    expect(asked).toEqual({ status: 3, out: expect.stringMatching(message) })
    expect(ran()).toEqual([])
    expect(asked.out).not.toContain("TAKEN AWAY")
    expect(gate("--merge", "--without", `${landing}:${"0".repeat(12)}`)).toEqual({ status: 3, out: expect.stringMatching(message) })
    write(made, ...answersIn(asked.out))
    expect(gate().status).toBe(0)
    expect(gate("--merge").out).toContain("MERGED")
  })
  it("a conflict in the trackers, which the gate solves by itself, hides no landing that was taken back (T-P6-703)", () => {
    const made = landedBefore("T-P0-01: the repair", (made) => {
      revert(made)
      made.commit(made.work, { ".plan/TRACKER.md": "of the branch" })
      made.commit(made.primary, { ".plan/TRACKER.md": "of main" })
    })
    const { primary, work, gate, head, theirs } = made
    const asked = gate("--merge")
    expect(asked).toEqual({ status: 3, out: expect.stringMatching(/T-P0-01 landed before[^]*taken back or changed since in a\/list, a\/old, a\/x\n/) })
    expect([git(work, "rev-parse", "HEAD"), git(primary, "rev-parse", "main")]).toEqual([head, theirs])
    write(made, ...answersIn(asked.out))
    expect(gate("--merge").out).toMatch(/those of main stand[^]*MERGED/)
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
    const { primary, gate } = landedBefore("T-P0-01: the repair", then, lines.includes("this branch") ? 3 : 0)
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

  // --- the answers (T-P6-727) ---
  const two = (made: World) => named(made, "T-P0-02: two", { "a/x": "2" })

  it("main loses the landing while the checks run: they are green, and the merge is refused", async () => {
    const made = landedBefore("T-P0-01: the repair", () => {})
    const { dir, primary, work, commit, start, gate, soFar } = made
    commit(work, { "a/more": "2" })
    writeFileSync(path.join(dir, "hold-a"), "")
    const running = start()
    const ended = new Promise((resolve) => running.on("exit", resolve))
    // Not by `ran`: it takes the notes away, and a check that ends at that moment cannot read them and is red.
    await until(() => soFar().includes("start a"))
    revert(made)
    rmSync(path.join(dir, "hold-a"))
    expect(await ended, readFileSync(path.join(dir, "said.txt"), "utf8")).toBe(0)
    const before = git(primary, "rev-parse", "main")
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(/LOST ON MAIN ALREADY:\n {2}\S+ T-P0-01: the repair: taken back or changed since in a\/list, a\/old, a\/x\n/) })
    expect(git(primary, "rev-parse", "main")).toBe(before)
  })
  it("what the round takes away stands first, and an answer for it holds at the merge, but not for what comes later, of the branch or of main", () => {
    const made = landedBefore("T-P0-01: the repair", ({ work, commit }) => void commit(work, { "a/x": "2" }), 3)
    const { primary, work, gate, commit, ran, landing } = made
    const asked = gate()
    expect(ran()).toEqual([])
    expect(asked.out).toMatch(/TAKEN AWAY BY WHAT WOULD LAND NOW:\n[^\n]*\n {4}a\/x: missing since this branch\n {6}\| 1\nWas it taken back/)
    expect(asked.out).not.toMatch(/LOST ON MAIN|LANDED-BEFORE/)
    const answer = withoutIn(asked.out)
    expect(answer).toEqual(["--without", expect.stringMatching(new RegExp(`^${landing}:`))])
    expect(gate(...answer).status).toBe(0)
    named(made, "T-P0-02: back", { "a/old": "old\n" })
    const later = gate("--merge", ...answer)
    expect(later).toEqual({ status: 3, out: expect.stringMatching(/not have all of it\.\nLOST ON MAIN ALREADY:\n[^\n]*\n {4}a\/old: missing since \S+ T-P0-02: back\n {6}\| new\n {4}a\/old: there again since \S+ T-P0-02: back\n/) })
    const both = gate("--merge").out
    expect(both.indexOf("TAKEN AWAY")).toBeGreaterThan(0)
    expect(both.indexOf("LOST ON MAIN")).toBeGreaterThan(both.indexOf("this branch"))
    write(made, ...answersIn(later.out))
    // More of the branch: another sum.
    commit(work, { "a/list": "1\n2\n3\n4\n5\n6\n" })
    git(work, "rebase", "-q", "main")
    const more = gate(...answer)
    expect(more).toEqual({ status: 3, out: expect.stringMatching(/a\/list: missing since this branch\n +\| mine\n/) })
    expect(more.out).not.toContain("LOST ON MAIN")
    const again = withoutIn(more.out)
    expect(gate(...again).status).toBe(0)
    expect(gate("--merge", ...again).out).toContain("MERGED")
    expect(readFileSync(path.join(primary, "a/x"), "utf8")).toBe("2")
  })
  it("a written answer holds for every later round, until another commit touches the landing: then only that one is asked", () => {
    const made = landedBefore("T-P0-01: the repair", two)
    const { work, gate, commit, landing } = made
    write(made, ...answersIn(gate("--merge").out))
    expect(gate("--merge").out).toContain("MERGED")
    git(work, "rebase", "-q", "main")
    commit(work, { "a/more": "2" })
    expect(gate().status, "the next round").toBe(0)
    named(made, "T-P0-03: three", { "a/list": "1\n2\n3\n4\n5\n6\n" })
    const asked = gate("--merge")
    expect(asked).toEqual({ status: 3, out: expect.stringMatching(/a\/list: missing since \S+ T-P0-03: three\n/) })
    expect(asked.out).not.toContain("T-P0-02")
    expect(answersIn(asked.out)).toHaveLength(1)
    expect(asked.out).toContain(`- ${landing} ${git(made.primary, "rev-parse", "--short", "main")}: <why>`)
  })
  it("a written answer for one landing is none for another that the same commit touched", () => {
    const made = landedBefore("T-P0-01: the repair", (made) => {
      named(made, "T-P0-01: more", { "a/second": "1" })
      named(made, "T-P0-01: regenerate both trackers (done)", { ".plan/TRACKER.md": "newer" })
      named(made, "T-P0-02: two", { "a/x": "2", "a/second": "2" })
    })
    const [first, second] = answersIn(made.gate("--merge").out)
    write(made, first!)
    const asked = made.gate("--merge")
    expect(asked).toEqual({ status: 3, out: expect.stringMatching(/a\/second: missing since \S+ T-P0-02: two\n/) })
    expect(asked.out).not.toContain("a/x")
    expect(answersIn(asked.out)).toEqual([second])
  })
  it.each<[string, (line: string) => string]>([
    ["has no reason", (line) => line.replace(/:.*/, ":")],
    ["has the words that the refusal prints in the place of a reason", (line) => line.replace(/:.*/, ": <why it is right>")],
    ["has one word for a reason", (line) => line.replace(/:.*/, ": ok")],
    ["names one commit", (line) => line.replace(/^- \w+ /, "- ")],
    ["names the landing twice", (line) => line.replace(/^- (\w+) \w+/, "- $1 $1")],
    ["cannot be read", (line) => line.replace("- ", "- \u0000")],
  ])("a written answer that %s does not count", (_title, spoil) => {
    const made = landedBefore("T-P0-01: the repair", two)
    const { out } = made.gate("--merge")
    expect(answersIn(out)).toHaveLength(1)
    write(made, spoil(answersIn(out)[0]!))
    expect(made.gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(/a\/x: missing since \S+ T-P0-02: two\n/) })
    write(made, ...answersIn(out))
    expect(made.gate("--merge").out).toContain("MERGED")
  })
  it("an answer counts from main alone: not from the branch, and not from a file that nobody committed", () => {
    const made = landedBefore("T-P0-01: the repair", two)
    const { primary, work, gate, commit } = made
    const lines = `${answersIn(gate("--merge").out).join("\n")}\n`
    put(primary, ANSWERS, lines)
    expect(gate("--merge").status).toBe(3)
    rmSync(path.join(primary, ANSWERS))
    commit(work, { [ANSWERS]: lines })
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringContaining("LOST ON MAIN ALREADY") })
  })
  it("a written answer does not cover what the round itself takes away, and the option not what main has lost", () => {
    const made = landedBefore("T-P0-01: the repair", ({ work, commit }) => void commit(work, { "a/x": "2" }), 3)
    const { work, gate, landing } = made
    write(made, `- ${landing} ${git(work, "rev-parse", "--short", "HEAD")}: it was meant so`)
    const { status, out } = gate()
    expect([status, out]).toEqual([3, expect.stringContaining("a/x: missing since this branch")])
    named(made, "T-P0-02: back", { "a/old": "old\n" })
    expect(gate("--merge", ...withoutIn(out)).status).toBe(3)
  })
  it.each([["the commit alone, as it was before", (landing: string) => landing], ["a commit of main in place of the sum", (landing: string) => `${landing}:${landing}`]])("--without takes the sum that the refusal prints, and not %s", (_title, value) => {
    const { gate, landing } = landedBefore("T-P0-01: the repair", two)
    expect(gate("--merge", "--without", value(landing))).toEqual({ status: 2, out: expect.stringMatching(/<landing>:<sum>[^]*LANDED-BEFORE/) })
  })
  it("a loss in a file whose name is a pattern of git is asked about, though all lines of the file that it matches are there", () => {
    const made = landedBefore("T-P0-01: the repair", (made) => {
      named(made, "T-P0-01: more", { "b/[y]": "\0\n", "b/y": "1\n" })
      named(made, "T-P0-01: regenerate both trackers (done)", { ".plan/TRACKER.md": "newer" })
      // No line of it can be shown: git calls it binary, and the end of a line does not count.
      named(made, "T-P0-02: two", { "b/[y]": "\0 \n" })
    })
    const { status, out } = made.gate("--merge")
    expect(out).toMatch(/b\/\[y\]: this list cannot name what differs [^\n]*T-P0-02: two/)
    expect(status).toBe(3)
  })

  it("a conflict beside the lines of the landing is no question: all of them are there", () => {
    const made = landedBefore("T-P0-01: the repair", (made) => named(made, "T-P0-02: beside", { "a/list": "uno\nmine\ndos\n3\n4\n5\n6\n" }))
    expect(made.gate("--merge").out).toContain("MERGED")
  })
  it("the mode of a file, and a file without lines, are asked about under the commit that changed them", () => {
    const bytes = (n: number) => `\u0000${"x".repeat(n)}`
    const made = landedBefore("T-P0-01: the repair", (made) => {
      const { primary } = made
      put(primary, "a/run", "1\n2\n")
      named(made, "T-P0-02: before", { "a/bytes": bytes(1) })
      chmodSync(path.join(primary, "a/run"), 0o755)
      named(made, "T-P0-01: more", { "a/bytes": bytes(2) })
      chmodSync(path.join(primary, "a/run"), 0o644)
      named(made, "T-P0-02: plain", {})
      named(made, "T-P0-02: bytes", { "a/bytes": bytes(3) })
    })
    const { status, out } = made.gate("--merge")
    expect(status).toBe(3)
    expect(out).toMatch(/a\/run: this list cannot name what differs [^\n]* T-P0-02: plain\n/)
    expect(out).toMatch(/a\/bytes: [^]*T-P0-02: bytes\n/)
  })

  describe("in the shared gate", () => {
    const [A, B] = ["T-P0-11", "T-P0-12"]
    /** A landed once with `a/first`, and has a branch for more; B changes something of its own. */
    const made = (b: Record<string, string>) => {
      const all = joint([{ task: A, commits: [{ "a/more": "1" }] }, { task: B, commits: [b] }])
      const { primary, commit } = all
      named(all, `${A}: first`, { "a/first": "1" })
      const landing = git(primary, "rev-parse", "--short", "HEAD")
      commit(primary, { ".plan/TRACKER.md": "new" })
      git(primary, "commit", "-q", "--amend", "-m", `${A}: regenerate both trackers (done)`)
      git(all.joint, "merge", "-q", "--ff-only", "main")
      return { ...all, landing, branches: [branchOf(A), branchOf(B)] }
    }
    it("what main has lost stops it before anything runs, and is not asked again once it is answered on main", () => {
      const all = made({ "b/y": "1" })
      named(all, "T-P0-02: two", { "a/first": "2" })
      all.ran()
      const asked = all.together("--merge", ...all.branches)
      expect(asked).toEqual({ status: 3, out: expect.stringMatching(/LOST ON MAIN ALREADY:\n[^]*a\/first: missing since \S+ T-P0-02: two\n[^]*OUT T-P0-11: an earlier landing/) })
      expect(started(all.ran())).toEqual([])
      write(all, ...answersIn(asked.out))
      expect(all.together("--merge", ...all.branches)).toEqual({ status: 0, out: expect.stringContaining("LANDED") })
    })
    it("what another branch of the round takes away is asked before the first check, and answered for this round", () => {
      const all = made({ "b/y": "1" })
      git(all.primary, "worktree", "add", "-q", path.join(all.dir, "b"), branchOf(B))
      git(path.join(all.dir, "b"), "rebase", "-q", "main")
      put(path.join(all.dir, "b"), "a/first", "2")
      git(path.join(all.dir, "b"), "commit", "-qam", `${B}: over it`)
      git(all.primary, "worktree", "remove", "--force", path.join(all.dir, "b"))
      all.ran()
      const asked = all.together("--merge", ...all.branches)
      expect(asked).toEqual({ status: 3, out: expect.stringMatching(/TAKEN AWAY BY WHAT WOULD LAND NOW:\n[^]*a\/first: missing since this branch\n/) })
      expect(started(all.ran())).toEqual([])
      const answer = withoutIn(asked.out)
      expect(answer[1]).toMatch(new RegExp(`^${all.landing}:`))
      expect(all.together("--merge", ...answer, ...all.branches)).toEqual({ status: 0, out: expect.stringContaining("LANDED") })
    })
  })
})
