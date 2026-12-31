import { spawn } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { lostBetween, rebaseOnto } from "../scripts/lib/gate-rebase.mjs"
import { newTable, OLD, pointerOf, TABLE, writeOld } from "../scripts/lib/spec-changes.mjs"
import { children, DONE, git, started, TASK_FILE, world, type World } from "./support/gate-world.ts"
import { outputOf, runCommand } from "./support/run-command.mjs"

/** What `--merge` lands, and the proof that a rebase lost nothing (T-P6-385, T-P6-437), in repositories of their own. */

describe("node scripts/gate.mjs --merge (T-P6-385)", { timeout: 120_000 }, () => {
  it("merges what was judged under the lock, with both trackers and the authors of the task", () => {
    const { primary, work, gate, ran } = world({ "a/x": "1", ...DONE })
    gate()
    ran()
    const { status, out } = gate("--merge")
    expect(out).toContain("MERGED T-P0-01")
    expect(status).toBe(0)
    expect(ran()).toEqual(["--write locked", "--check-trackers locked"])
    expect(git(primary, "rev-parse", "main~1")).toBe(git(work, "rev-parse", "HEAD"))
    expect(git(primary, "log", "-1", "--format=%B")).toBe("T-P0-01: regenerate both trackers (done)\n\nCo-Authored-By: A <a@example.invalid>")
    expect(git(primary, "status", "--porcelain")).toBe("")
    expect(readFileSync(path.join(primary, ".tasks/TRACKER.md"), "utf8")).toBe("made again\n")
    expect(existsSync(path.join(primary, ".git/tsl-main.lock"))).toBe(false)
  })

  it("a suite that was asked for has to be green, also when the merge does not name it, and one that only the merge names (T-P6-789)", () => {
    const { dir, primary, gate, ran } = world({ "a/x": "1", ...DONE })
    const main = git(primary, "rev-parse", "main")
    expect(gate().status).toBe(0)
    expect(gate("--merge", "--suite", "cli")).toEqual({ status: 3, out: expect.stringContaining("missing cli-suite: never run here") })
    writeFileSync(path.join(dir, "red-cli-suite"), "")
    expect(gate().status, "the merge has asked for it").toBe(1)
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringContaining("red cli-suite") })
    expect(git(primary, "rev-parse", "main")).toBe(main)
    rmSync(path.join(dir, "red-cli-suite"))
    expect(gate().status).toBe(0)
    ran()
    expect(gate("--merge").out).toContain("MERGED T-P0-01")
  })

  it("main gained code: the gate of the merged tree runs the suite that was asked for (T-P6-789)", () => {
    const { primary, gate, ran, commit } = world({ "a/x": "1", ...DONE })
    expect(gate("--suite", "cli").status).toBe(0)
    commit(primary, { "b/x": "2" })
    ran()
    expect(gate("--merge").out).toContain("MERGED T-P0-01")
    expect(started(ran())).toContain("cli-suite")
  })

  /** The change records of T-P6-453, with a table that has no row yet. */
  const table = (() => {
    const old = writeOld([{ doc: "spec/README.md", lines: ["> | Change History | 1.7 (2026-12-01): CCR-EL-001 — T-P0-09 (x): old |"] }])
    return { "spec/README.md": `# S\n\n${pointerOf("spec/README.md")}\n`, "spec/a.md": "# A\n", [OLD]: old, [TABLE]: newTable(old, "1.7") }
  })()
  const record = (id: string) => ({ [`spec/changes/${id}.md`]: `---\ndate: 2026-12-20\ntask: T-P0-01\n---\n\nx\n\n## spec/a.md\n\ny\n` })

  it("two landings that start at once give their change records two numbers, each in the commit of its trackers", async () => {
    const { dir, primary, work, commit } = world({ "a/x": "1" })
    commit(primary, table)
    git(work, "rebase", "-q", "main")
    commit(work, { ...DONE, ...record("CCR-EL-010") })
    const second = path.join(dir, "second")
    const other = ".plan/phases/P0/tasks/T-P0-02-y.md"
    git(primary, "worktree", "add", "-q", "-b", "tsl/T-P0-02-y", second)
    commit(second, { "b/x": "1", [other]: "---\nid: T-P0-02\nstatus: done\n---\n", ...record("CCR-EL-011") })
    const run = (cwd: string, ...args: string[]) =>
      new Promise<{ code: number | null; out: string }>((resolve) => {
        const child = spawn("node", ["scripts/gate.mjs", ...args], { cwd, env: { ...process.env, GATE_NOTES: dir } })
        children.push(child)
        let out = ""
        for (const stream of [child.stdout, child.stderr]) stream.on("data", (data: Buffer) => (out += data.toString()))
        child.once("close", (code) => resolve({ code, out }))
      })
    for (const cwd of [work, second]) expect(await run(cwd)).toMatchObject({ code: 0 })
    for (const { code, out } of await Promise.all([run(work, "--merge"), run(second, "--merge")])) expect(code, out).toBe(0)
    const rows = readFileSync(path.join(primary, TABLE), "utf8").split("\n").filter((line) => /^\| \d/.test(line))
    expect(rows.map((line) => line.slice(0, 8))).toEqual(["| 1.9 | ", "| 1.8 | "])
    expect(rows.map((line) => /CCR-EL-\d+/.exec(line)?.[0]).sort()).toEqual(["CCR-EL-010", "CCR-EL-011"])
    expect(git(primary, "status", "--porcelain")).toBe("")
    expect(git(primary, "log", "--format=%s", "-2", "--", TABLE).split("\n")).toEqual([expect.stringContaining(": regenerate both trackers (done)"), expect.stringContaining(": regenerate both trackers (done)")])
  })

  it("the table of the changes that another landing wrote is no code that main gained", () => {
    const { primary, work, gate, ran, commit } = world({ "a/x": "1", ...DONE })
    commit(primary, table)
    git(work, "rebase", "-q", "main")
    expect(gate().status).toBe(0)
    ran()
    commit(primary, { ".plan/TRACKER.md": "newer\n", [TABLE]: `${table[TABLE]}\n` })
    expect(gate("--merge").out).toContain("MERGED T-P0-01")
    expect(ran()).toEqual(["start plan", "end plan", "--write locked", "--check-trackers locked"])
  })

  it("a slice names each of its tasks: all go to the check of the touches, all have to be done, and the commit names them", () => {
    const other = ".plan/phases/P0/tasks/T-P0-02-y.md"
    const { primary, work, gate, commit } = world({ "a/x": "1", ...DONE, [other]: "---\nid: T-P0-02\nstatus: review\n---\n" })
    git(work, "branch", "-m", "tsl/O3-slice")
    const both = ["--task", "T-P0-01", "--task", "T-P0-02"]
    expect(gate("--task", "T-P0-01").status).toBe(0)
    // The green result for one task is none for the two.
    expect(gate("--list", ...both).out).toMatch(/missing +plan:[^\n]*\n[^\n]*\n +its command is another one now/)
    expect(gate(...both).status).toBe(0)
    expect(gate("--merge", ...both)).toEqual({ status: 3, out: expect.stringContaining("status of T-P0-02 is review") })
    commit(work, { [other]: "---\nid: T-P0-02\nstatus: done\n---\n" })
    expect(gate("--merge", ...both).out).toContain("MERGED T-P0-01, T-P0-02")
    expect(git(primary, "log", "-1", "--format=%s")).toBe("T-P0-01, T-P0-02: regenerate both trackers (done)")
  })

  /** Each row makes one thing wrong after a green gate; nothing may reach main. */
  it.each<[string, (made: World) => void, RegExp]>([
    ["the tree is another one", ({ work, commit }) => commit(work, { "a/x": "2" }), /not judged[^]*stale a: since then a\/x/],
    ["the tree asks for one more check", ({ work, commit }) => commit(work, { "b/x": "2" }), /missing b: never run here/],
    ["an edit is not committed", ({ work }) => writeFileSync(path.join(work, "a/x"), "2"), /commit first/],
    ["a new file is not committed", ({ work }) => writeFileSync(path.join(work, "a/y"), "2"), /commit first/],
    ["the task is not done", ({ work, commit }) => commit(work, { [TASK_FILE]: "---\nstatus: review\n---\n" }), /status of T-P0-01 is review/],
    ["the plan conflicts", ({ primary, commit }) => commit(primary, { [TASK_FILE]: "---\nstatus: claimed\n---\n" }), /conflict/],
    ["the task is unknown", ({ work }) => git(work, "branch", "-m", "tsl/T-P0-09-x"), /0 task files of T-P0-09/],
    ["the primary checkout is elsewhere", ({ primary }) => git(primary, "switch", "-q", "-c", "other"), /not on main/],
    ["the primary checkout has an edit in the way", ({ primary }) => writeFileSync(path.join(primary, "a/x"), "mine"), /merge --ff-only/],
  ])("refuses when %s", (_title, spoil, message) => {
    const made = world({ "a/x": "1", ...DONE })
    expect(made.gate().status).toBe(0)
    spoil(made)
    const before = git(made.primary, "rev-parse", "main")
    const { status, out } = made.gate("--merge")
    expect(out).toMatch(message)
    expect(status).toBe(3)
    expect(git(made.primary, "rev-parse", "main")).toBe(before)
    expect(existsSync(path.join(made.primary, ".git/tsl-main.lock"))).toBe(false)
    expect(existsSync(path.join(made.primary, ".git/worktrees/work/rebase-merge"))).toBe(false)
  })

  it("a conflict in nothing but the trackers is solved: those of main stand, a commit that changed only them stays, and only what reads the plan runs again (T-P6-703)", () => {
    const { primary, work, gate, ran, commit } = world({ "a/x": "1", ".plan/TRACKER.md": "of the branch\n", ...DONE })
    commit(work, { ".plan/TRACKER.md": "of the branch, later\n", ".tasks/TRACKER.md": "of the branch\n" })
    expect(gate().status).toBe(0)
    ran()
    const main = commit(primary, { ".plan/other.md": "1", ".plan/TRACKER.md": "of main\n", ".tasks/TRACKER.md": "of main\n" })
    const { status, out } = gate("--merge")
    expect(out).toContain("those of main stand")
    expect(status).toBe(0)
    expect(started(ran())).toEqual(["plan"])
    expect(git(primary, "log", "--reverse", "--format=%s", `${main}..main`).split("\n")).toEqual(["c", "c", "T-P0-01: regenerate both trackers (done)"])
    expect(git(primary, "show", "main~1:.plan/TRACKER.md")).toBe("of main")
    expect([".plan", ".tasks"].map((dir) => readFileSync(path.join(primary, dir, "TRACKER.md"), "utf8"))).toEqual(["made again\n", "made again\n"])
    expect(readFileSync(path.join(primary, "a/x"), "utf8")).toBe("1")
  })

  it.each<[string, Record<string, string>, Record<string, string>, RegExp]>([
    ["another file of the plan is in it too", { [TASK_FILE]: "---\nstatus: claimed\n---\n" }, {}, /conflict in \.plan\/TRACKER\.md, \.plan\/phases/],
    ["another tracker of that name is", { "a/TRACKER.md": "main\n" }, { "a/TRACKER.md": "branch\n" }, /conflict in \.plan\/TRACKER\.md, a\/TRACKER\.md/],
  ])("a conflict in the trackers is refused when %s (T-P6-703)", (_title, ofMain, ofBranch, message) => {
    const { primary, work, gate, commit } = world({ "a/x": "1", ".plan/TRACKER.md": "of the branch\n", ...ofBranch, ...DONE })
    expect(gate().status).toBe(0)
    const [before, main] = [git(work, "rev-parse", "HEAD"), commit(primary, { ".plan/TRACKER.md": "of main\n", ...ofMain })]
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(message) })
    expect([git(work, "rev-parse", "HEAD"), git(primary, "rev-parse", "main")]).toEqual([before, main])
  })

  it("refuses without a gate, after a red one, and in the primary checkout", () => {
    const { dir, primary, gate } = world({ "a/x": "1", ...DONE })
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(/missing slow-quick[^]*missing a/) })
    writeFileSync(path.join(dir, "red-a"), "")
    gate()
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(/not judged, run the gate:\n {2}red a: [^\n]*\n$/) })
    const there = runCommand("node", ["scripts/gate.mjs", "--merge", "--task", "T-P0-01"], { cwd: primary, env: { ...process.env, GATE_NOTES: dir } })
    expect(there.stderr).toContain("primary checkout")
    expect(there.code).toBe(3)
  })

  it("over a plan commit of main it rebases and runs again only what reads the plan; red there, it refuses", () => {
    const { dir, primary, gate, ran, commit } = world({ "a/x": "1", ...DONE })
    gate()
    ran()
    commit(primary, { ".plan/other.md": "1" })
    writeFileSync(path.join(dir, "red-plan"), "")
    const red = gate("--merge")
    expect(red.out).toContain("red on the plan as it is now")
    expect(red.status).toBe(3)
    expect(started(ran())).toEqual(["plan"])
    rmSync(path.join(dir, "red-plan"))
    expect(gate().status).toBe(0)
    commit(primary, { ".plan/other.md": "2" })
    ran()
    expect(gate("--merge").out).toContain("MERGED")
    expect(ran()).toEqual(["start plan", "end plan", "--write locked", "--check-trackers locked"])
  })

  it("a plan commit that lands while it waits for the lock is taken in by another round", async () => {
    const { primary, start, said, gate, commit } = world({ "a/x": "1", ...DONE })
    gate()
    const lock = path.join(primary, ".git/tsl-main.lock")
    mkdirSync(lock)
    const child = start("--merge")
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await said("waiting for the lock of")
    const theirs = commit(primary, { ".plan/other.md": "1" })
    rmSync(lock, { recursive: true })
    expect(await ended).toBe(0)
    expect(git(primary, "rev-parse", "main~2")).toBe(theirs)
  })

  it("waits for a lock it did not make and leaves it alone; code that reached main meanwhile is judged with the branch", async () => {
    const { primary, start, said, gate, commit } = world({ "a/x": "1", ...DONE })
    gate()
    const lock = path.join(primary, ".git/tsl-main.lock")
    mkdirSync(lock)
    writeFileSync(path.join(lock, "owner"), "other")
    const child = start("--merge")
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await said("waiting for the lock of other")
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(child.exitCode).toBe(null)
    expect(readFileSync(path.join(lock, "owner"), "utf8")).toBe("other")
    const theirs = commit(primary, { "b/x": "1" })
    rmSync(lock, { recursive: true })
    expect(await ended).toBe(0)
    expect(git(primary, "rev-parse", "main~2")).toBe(theirs)
    expect(existsSync(lock)).toBe(false)
  })
})

describe("the proof that a rebase lost nothing (scripts/lib/gate-rebase.mjs, T-P6-437)", () => {
  const text = (...changed: [number, string][]): string => Array.from({ length: 30 }, (_, i) => changed.find(([at]) => at === i)?.[1] ?? `line ${i}`).join("\n") + "\n"
  /** Main moves the lines of the branch down; `remake` makes the commits of the branch again on it. */
  const proof = (remake: (made: World, commits: string[]) => void): string | null => {
    const made = world({ "a/x": text([20, "mine"]) })
    const { primary, work, commit } = made
    writeFileSync(path.join(work, "a/bin"), Buffer.from([0, 1, 2]))
    commit(work, { "a/y": "1" })
    const [before, base] = [git(work, "rev-parse", "HEAD"), git(work, "merge-base", "main", "HEAD")]
    const main = commit(primary, { "b/x": "1" })
    git(work, "switch", "-q", "--detach", "main")
    remake(made, [git(work, "rev-parse", `${before}~1`), before])
    return lostBetween(work, { base, before, main, after: "HEAD" })
  }
  const pick = ({ work }: World, ...commits: string[]) => commits.forEach((commit) => git(work, "cherry-pick", commit))

  it("the rebase itself refuses one that somebody else began, which can happen while the checks run", () => {
    const { primary, work, commit } = world({ "a/x": "1" })
    const main = commit(primary, { "b/x": "1" })
    outputOf("git", ["-c", "sequence.editor=echo break >", "rebase", "-q", "-i", "main"], { cwd: work })
    const todo = () => readFileSync(path.resolve(work, git(work, "rev-parse", "--git-path", "rebase-merge/orig-head")), "utf8")
    const theirs = todo()
    expect(rebaseOnto(work, main).refused).toMatch(/not finished in this worktree \(rebase-merge\)/)
    expect(todo()).toBe(theirs)
  })
  it("is content with the same commits, also when their lines moved", () => {
    expect(proof((made, commits) => pick(made, ...commits))).toBe(null)
    const { primary, work, commit } = world()
    commit(primary, { "a/x": text() })
    git(work, "reset", "-q", "--hard", "main")
    const before = commit(work, { "a/x": text([20, "mine"]) })
    const base = git(work, "rev-parse", "main")
    const main = commit(primary, { "a/x": `new\nlines\n${text()}` })
    git(work, "rebase", "-q", "main")
    expect(lostBetween(work, { base, before, main, after: "HEAD" })).toBe(null)
  })
  it.each<[string, (made: World, commits: string[]) => void, RegExp]>([
    ["one is missing", (made, [first]) => pick(made, first!), /has no counterpart/],
    ["the first is missing", (made, [, second]) => pick(made, second!), /has no counterpart/],
    ["they are in another order", (made, [first, second]) => pick(made, second!, first!), /has no counterpart/],
    ["one is empty", (made, [first, second]) => [pick(made, first!), git(made.work, "commit", "-q", "--allow-empty", "-C", second!)], /has no counterpart/],
    ["two are one", (made, commits) => [pick(made, ...commits), git(made.work, "reset", "-q", "--soft", "HEAD~2"), git(made.work, "commit", "-q", "-m", "c")], /has no counterpart/],
    ["one has another line", (made, commits) => [pick(made, ...commits), writeFileSync(path.join(made.work, "a/y"), "2"), git(made.work, "commit", "-qa", "--amend", "--no-edit")], /has no counterpart/],
    ["one has another binary file", (made, commits) => [pick(made, ...commits), writeFileSync(path.join(made.work, "a/bin"), Buffer.from([0, 1, 3])), git(made.work, "commit", "-qa", "--amend", "--no-edit")], /has no counterpart/],
    ["one has another message", (made, commits) => [pick(made, ...commits), git(made.work, "commit", "-q", "--amend", "-m", "other")], /has no counterpart/],
    ["there is one more", (made, commits) => [pick(made, ...commits), made.commit(made.work, { "a/more": "1" })], /came with the rebase/],
  ])("names a commit when %s", (_title, remake, message) => {
    expect(proof(remake)).toMatch(message)
  })
})
