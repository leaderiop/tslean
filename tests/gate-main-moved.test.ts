import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { processStart } from "../scripts/lib/check-slots.mjs"
import { DONE, git, put, started, until, world, type World } from "./support/gate-world.ts"
import { outputOf } from "./support/run-command.mjs"

/** `--merge` when main has gained code since the gate (T-P6-437), in repositories of their own. */

const ROOT = path.resolve(import.meta.dirname, "..")

describe("node scripts/gate.mjs --merge after main gained code (T-P6-437)", { timeout: 120_000 }, () => {
  /** A branch that is done and green, and main with these files more. */
  const behind = (theirs: Record<string, string>, mine: Record<string, string> = { "a/x": "1" }) => {
    const made = world({ ...mine, ...DONE })
    expect(made.gate().status).toBe(0)
    made.ran()
    return { ...made, head: git(made.work, "rev-parse", "HEAD"), theirs: made.commit(made.primary, theirs) }
  }
  const checks = (lines: string[]): string[] => started(lines).sort()

  it("rebases, runs again what the code of main can affect and nothing else, and merges", () => {
    const one = behind({ "b/x": "1", ".plan/a.md": "1" })
    const first = one.gate("--merge")
    expect(first).toEqual({ status: 0, out: expect.stringMatching(/main has gained 1 file\(s\) outside the plan \(b\/x\): rebased[^]*kept {3}a \(green\)[^]*MERGED T-P0-01/) })
    expect(checks(one.ran())).toEqual(["plan", "slow-quick"])
    expect(git(one.primary, "rev-parse", "main~2")).toBe(one.theirs)
    const other = behind({ "shared/x": "1" })
    expect(other.gate("--merge").status).toBe(0)
    expect(checks(other.ran())).toEqual(["a", "plan", "slow-quick"])
  })
  it("a gate that begins behind main rebases first, keeps what the code of main cannot affect, and runs again what it can (T-P6-833)", () => {
    for (const [file, runs] of [["b/x", ["plan", "slow-quick"]], ["shared/x", ["a", "plan", "slow-quick"]]] as const) {
      const { gate, ran, work, primary, theirs } = behind({ [file]: "1" })
      expect(gate()).toEqual({ status: 0, out: expect.stringContaining(`main has gained 1 file(s) outside the plan (${file}): rebased, and the gate runs again on what they can affect`) })
      expect(checks(ran())).toEqual(runs)
      expect(git(work, "merge-base", "HEAD", "main")).toBe(theirs)
      expect(git(primary, "rev-parse", "main"), "nothing is merged").toBe(theirs)
    }
  })
  it("a gate that begins behind main judges a branch that was never judged or was red, and rebases none with an edit in it", () => {
    const { dir, primary, work, gate, ran, commit } = world({ "a/x": "1" })
    writeFileSync(path.join(dir, "red-a"), "")
    expect(gate().status).toBe(1)
    const theirs = commit(primary, { "b/x": "1" })
    writeFileSync(path.join(work, "a/x"), "edited")
    ran()
    const head = git(work, "rev-parse", "HEAD")
    expect(gate()).toEqual({ status: 3, out: expect.stringContaining("commit first") })
    expect([git(work, "rev-parse", "HEAD"), ran()]).toEqual([head, []])
    git(work, "checkout", "-q", "--", "a/x")
    expect(gate().status, "red still").toBe(1)
    expect(git(work, "merge-base", "HEAD", "main")).toBe(theirs)
    rmSync(path.join(dir, "red-a"))
    expect(gate().status).toBe(0)
  })
  it("a gate that begins behind main rebases nothing under another gate of this worktree, between two of its checks either, or under the shared gate (T-P6-833)", async () => {
    const { dir, primary, work, start, gate, soFar, commit } = world({ "a/x": "1" })
    writeFileSync(path.join(dir, "hold-a"), "")
    const child = start()
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await until(() => soFar().includes("start a"))
    commit(primary, { "shared/x": "1" })
    const head = git(work, "rev-parse", "HEAD")
    const here = path.join(git(work, "rev-parse", "--absolute-git-dir"), "tsl-gate")
    const refused = { status: 3, out: expect.stringContaining("nothing is rebased under it") }
    expect(gate()).toEqual(refused)
    rmSync(path.join(here, "a.json")) // as between two checks: only the round says that the gate lives
    expect(gate()).toEqual(refused)
    expect(git(work, "rev-parse", "HEAD")).toBe(head)
    rmSync(path.join(dir, "hold-a"))
    expect(await ended).toBe(0)
    const lock = path.join(here, "together.lock")
    writeFileSync(lock, JSON.stringify({ pid: process.pid, started: processStart(process.pid) }))
    expect(gate()).toEqual(refused)
    expect(git(work, "rev-parse", "HEAD")).toBe(head)
    rmSync(lock)
    expect(gate().status, "all have ended").toBe(0)
  })
  it("red on the merged tree: exit 1, nothing reaches main, and the next --merge does not forget it", () => {
    const { dir, primary, gate, ran, theirs } = behind({ "shared/x": "1" })
    writeFileSync(path.join(dir, "red-a"), "")
    expect(gate("--merge")).toEqual({ status: 1, out: expect.stringContaining(`NOT MERGED: red on top of ${theirs.slice(0, 9)}`) })
    expect(git(primary, "rev-parse", "main")).toBe(theirs)
    ran()
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringContaining("red a: ") })
    expect(ran()).toEqual([])
  })

  it.each<[string, Record<string, string>, Record<string, string>, RegExp]>([
    ["both changed one place", { "a/x": "2" }, { "a/x": "1" }, /conflict/],
    ["both changed a file no rule knows", { "odd/x": "1" }, { "odder/y": "1" }, /this branch changed odder\/y and main odd\/x, which no rule knows/],
    ["main changed the packages to install", { "a/package.json": "{}" }, { "a/x": "1" }, /main changed a\/package\.json: rebase, run node scripts\/new-worktree\.mjs --packages/],
  ])("leaves the branch as it was and main alone when %s", (_title, theirs, mine, message) => {
    const made = behind(theirs, mine)
    for (const args of [["--merge"], []]) expect(made.gate(...args)).toEqual({ status: 3, out: expect.stringMatching(message) })
    expect(git(made.work, "rev-parse", "HEAD")).toBe(made.head)
    expect(git(made.work, "status", "--porcelain")).toBe("")
    expect(git(made.primary, "rev-parse", "main")).toBe(made.theirs)
    expect(made.ran()).toEqual([])
  })
  it.each<[string, boolean]>([["a/made-by-a", true], ["a/made-by-b", false], ["a/made-by-none", false]])("a generated file that both sides changed, without a conflict: %s, merged %s", (file, merged) => {
    const lines = (first: string, last: string): string => [first, ..."bcdefghij", last, ""].join("\n")
    const { gate, primary, work, commit, ran } = world({ "a/x": "1", ...DONE })
    commit(primary, { [file]: lines("a", "k") })
    git(work, "rebase", "-q", "main")
    commit(work, { [file]: lines("mine", "k") })
    expect(gate().status).toBe(0)
    const head = git(work, "rev-parse", "HEAD")
    const theirs = commit(primary, { [file]: lines("a", "theirs") })
    ran()
    const { status, out } = gate("--merge")
    if (merged) {
      expect(out).toContain("MERGED")
      expect(checks(ran())).toContain("a")
      expect(readFileSync(path.join(primary, file), "utf8")).toBe(lines("mine", "theirs"))
    } else {
      expect([status, out]).toEqual([3, expect.stringContaining(`both changed ${file}, which a command writes`)])
      expect([git(work, "rev-parse", "HEAD"), git(primary, "rev-parse", "main"), ran()]).toEqual([head, theirs, []])
    }
  })
  it("a generated file that one side changed alone does not stop the merge", () => {
    const { gate } = behind({ "b/x": "1" }, { "a/made-by-none": "1" })
    expect(gate("--merge")).toEqual({ status: 0, out: expect.stringContaining("MERGED") })
  })
  /** A green branch, whatever `prepare` does to it and to main, and main with a file more. */
  const lossy = (prepare: (made: World) => void) => {
    const made = world({ "a/x": "1", ...DONE })
    made.commit(made.primary, { "b/z": "1" }) // or a cherry-pick in the same second would be the same commit
    prepare(made)
    const { primary, work, gate, ran, commit } = made
    const theirs = commit(primary, { "b/y": "1" })
    // The branch is judged as it stands: main is put aside for that.
    git(primary, "reset", "-q", "--hard", git(work, "merge-base", "main", "HEAD"))
    expect(gate().status).toBe(0)
    git(primary, "reset", "-q", "--hard", theirs)
    ran()
    return { ...made, theirs, head: git(work, "rev-parse", "HEAD") }
  }
  /** A branch that stands on two commits for the same line; `land` puts them on main, as the rebase of the other branch did, and does what follows there. */
  const stacked = (land: (made: World, picked: [string, string]) => void) =>
    lossy((made) => {
      const { primary, work, commit } = made
      const picked: [string, string] = [git(work, "rev-parse", "HEAD"), commit(work, { "a/x": "2" })]
      commit(work, { "a/own": "1" })
      for (const one of picked) git(primary, "cherry-pick", one)
      land(made, picked)
    })
  it.each<[string, (made: World, picked: [string, string]) => void, number]>([
    ["landed", () => {}, 3],
    [
      "landed, was taken back and came again",
      ({ primary }, [, second]) => {
        git(primary, "revert", "--no-edit", "HEAD")
        git(primary, "cherry-pick", second)
      },
      5,
    ],
  ])("leaves out by name what the branch stood on when that %s", (_title, land, commits) => {
    const { primary, gate, theirs } = stacked(land)
    const { status, out } = gate("--merge")
    expect(out).toMatch(/left out, main holds the same change already:\n {2}[0-9a-f]+ c\n {2}[0-9a-f]+ c\n/)
    expect(status).toBe(0)
    expect(git(primary, "rev-parse", "main~2"), "one commit and the trackers").toBe(theirs)
    expect(git(primary, "log", "--format=%h", "main", "--", "a/x").split("\n")).toHaveLength(commits)
    expect(["a/x", "a/own"].map((file) => readFileSync(path.join(primary, file), "utf8"))).toEqual(["2", "1"])
  })
  it.each<[string, (made: World) => void, RegExp]>([
    [
      "it has a merge commit",
      ({ primary, work, commit }) => {
        commit(primary, { "b/x": "1" })
        git(work, "merge", "-q", "--no-commit", "--no-ff", "main")
        commit(work, { "a/own": "1" })
      },
      /the branch has a merge commit, and a rebase would drop what it holds of its own: [0-9a-f]+ c\. The branch is as it was/,
    ],
    ["main has its only commit", ({ primary, work }) => void git(primary, "cherry-pick", git(work, "rev-parse", "HEAD")), /main has had every commit of this branch \(without what main has had already: [0-9a-f]+ c\)/],
    [
      "main took back its only commit",
      ({ primary, work }) => {
        git(primary, "cherry-pick", git(work, "rev-parse", "HEAD"))
        git(primary, "revert", "--no-edit", "HEAD")
      },
      /main has had every commit of this branch, and took something of it back/,
    ],
  ])("leaves the branch as it was and main alone when %s", (_title, prepare, message) => {
    const { primary, work, gate, ran, head, theirs } = lossy(prepare)
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(message) })
    expect([git(work, "rev-parse", "HEAD"), git(work, "status", "--porcelain"), git(primary, "rev-parse", "main"), ran()]).toEqual([head, "", theirs, []])
    expect(gate("--list").status, "no rebase is left behind").toBe(0)
  })
  it.each([
    ["another message", `git commit -q --amend -m other`, "[0-9a-f]+ c has no counterpart with the same change"],
    ["the same line at another place", `(grep -v mine a/list; echo mine) > new; mv new a/list; git commit -qa --amend --no-edit`, "the files are not those of a merge: a/list"],
  ])("a rebase that leaves %s is taken back", (_title, command, message) => {
    const list = "1\n2\n3\n4\n5\n6\n"
    const { primary, work, gate, ran, commit } = world({ "a/x": "1", ...DONE })
    commit(primary, { "a/list": list })
    git(work, "rebase", "-q", "main")
    const head = commit(work, { "a/list": list.replace("3", "3\nmine") })
    expect(gate().status).toBe(0)
    ran()
    const theirs = commit(primary, { "b/x": "1" })
    // A hook stands for whatever makes git give another result than expected.
    put(primary, ".git/hooks/post-rewrite", `#!/bin/sh\n[ "$1" = rebase ] || exit 0\n${command}\n`)
    chmodSync(path.join(primary, ".git/hooks/post-rewrite"), 0o755)
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(new RegExp(`lost or changed something of the branch: ${message}`)) })
    expect([git(work, "rev-parse", "HEAD"), git(work, "status", "--porcelain"), git(primary, "rev-parse", "main"), ran()]).toEqual([head, "", theirs, []])
  })
  it.each<[string, (made: World, picked: [string, string]) => void, RegExp]>([
    ["taken back, below another one", ({ primary }) => void git(primary, "revert", "--no-edit", "HEAD"), /conflict in a\/x/],
    ["taken back with those above it", ({ primary }) => void git(primary, "revert", "--no-edit", "HEAD", "HEAD~1"), /the files are not those of a merge: \S+, a\/x \(without what main has had already: [0-9a-f]+ c; [0-9a-f]+ c\)/],
    [
      "in another form there",
      ({ primary }) => {
        put(primary, "a/more", "1")
        git(primary, "add", "a/more")
        git(primary, "commit", "-q", "--amend", "--no-edit")
      },
      /stops at [0-9a-f]+ c and finds nothing left of its change \(without what main has had already: [0-9a-f]+ c\)/,
    ],
    ["under another message there", ({ primary }) => void git(primary, "commit", "-q", "--amend", "-m", "other"), /stops at [0-9a-f]+ c and finds nothing left of its change/],
  ])("stops, with the branch as it was, when one commit it stands on is %s", (_title, land, message) => {
    const { primary, work, gate, ran, head, theirs } = stacked(land)
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(message) })
    expect([git(work, "rev-parse", "HEAD"), git(work, "status", "--porcelain"), git(primary, "rev-parse", "main"), ran()]).toEqual([head, "", theirs, []])
  })
  it("the settings of a user do not change the commits or move another branch", () => {
    const { primary, work, gate } = stacked(({ work, commit }) => {
      git(work, "config", "rebase.missingCommitsCheck", "error")
      for (const name of ["rebase.autoSquash", "rebase.updateRefs", "rebase.autoStash", "rerere.enabled", "rerere.autoUpdate"]) git(work, "config", name, "true")
      git(work, "config", "rebase.backend", "apply")
      git(work, "branch", "another")
      commit(work, { "a/z": "1" })
      git(work, "commit", "-q", "--amend", "-m", "fixup! c")
    })
    const another = git(work, "rev-parse", "another")
    expect(gate("--merge").out).toContain("MERGED")
    expect(git(primary, "log", "-3", "--format=%s", "main")).toBe("T-P0-01: regenerate both trackers (done)\nfixup! c\nc")
    expect(git(work, "rev-parse", "another")).toBe(another)
  })
  it("a rebase that somebody else began stays, and a worktree without a branch is refused", () => {
    const { work, primary, gate, head, theirs } = behind({ "b/x": "1" })
    outputOf("git", ["-c", "sequence.editor=echo break >", "rebase", "-i", "main"], { cwd: work })
    const begun = path.join(primary, ".git/worktrees/work/rebase-merge")
    expect(existsSync(begun)).toBe(true)
    expect(gate("--merge", "--task", "T-P0-01")).toEqual({ status: 3, out: expect.stringContaining("not finished in this worktree (rebase-merge)") })
    expect(existsSync(begun)).toBe(true)
    git(work, "rebase", "--abort")
    git(work, "switch", "-q", "--detach")
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringContaining("no branch is checked out") })
    expect([git(work, "rev-parse", "HEAD"), git(primary, "rev-parse", "main")]).toEqual([head, theirs])
  })
  it.each([
    ["second", ["a"]],
    ["third", ["a", "b"]],
  ])("killed for good while the %s gate runs, it merges nothing", async (_title, holds) => {
    const { dir, primary, start, commit } = behind({ "shared/x": "1" }, { "a/x": "1", "b/x": "1" })
    const notes = path.join(dir, "ran.txt")
    const said = (line: string) => until(() => existsSync(notes) && readFileSync(notes, "utf8").includes(line))
    for (const name of holds) writeFileSync(path.join(dir, `hold-${name}`), "")
    const child = start("--merge")
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await said("start a\n")
    if (holds.length > 1) {
      commit(primary, { "b/y": "1" })
      rmSync(path.join(dir, "hold-a"))
      await said("start b\n")
    }
    const theirs = git(primary, "rev-parse", "main")
    child.kill("SIGKILL")
    await ended
    const last = holds.at(-1)
    rmSync(path.join(dir, `hold-${last}`))
    await said(`end ${last}\n`)
    await new Promise((resolve) => setTimeout(resolve, 3000))
    expect(git(primary, "rev-parse", "main")).toBe(theirs)
    expect(existsSync(path.join(primary, ".git/tsl-main.lock"))).toBe(false)
  })
  it("a file no rule knows on one side only: every check of the change runs on the merged tree", () => {
    const { gate, ran } = behind({ "odd/x": "1" }, { "a/x": "1", "b/x": "1" })
    expect(gate("--merge").status).toBe(0)
    expect(checks(ran())).toEqual(["a", "b", "lean-build", "plan", "slow-quick"])
  })
  it("a branch that was not green before is not rebased", () => {
    const { work, gate, ran, commit } = behind({ "b/x": "1" })
    const head = commit(work, { "a/x": "2" })
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringMatching(/not judged[^]*stale a: since then a\/x/) })
    expect(git(work, "rev-parse", "HEAD")).toBe(head)
    expect(ran()).toEqual([])
  })
  it("main gains code again while the second gate runs: another round; the fifth is the last", async () => {
    const { dir, primary, start, ran, commit } = behind({ "shared/x": "1" })
    const notes = path.join(dir, "ran.txt")
    writeFileSync(path.join(dir, "hold-a"), "")
    const child = start("--merge")
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await until(() => existsSync(notes) && readFileSync(notes, "utf8").includes("start a\n"))
    const theirs = commit(primary, { "b/x": "1" })
    rmSync(path.join(dir, "hold-a"))
    expect(await ended).toBe(0)
    expect(git(primary, "rev-parse", "main~2")).toBe(theirs)
    expect(checks(ran())).toEqual(["a", "plan", "plan", "slow-quick", "slow-quick"])
    const late = behind({ "b/x": "1" })
    expect(late.gate("--merge", "--round", "5")).toEqual({ status: 3, out: expect.stringContaining("main gained code 5 times") })
    expect(late.gate("--merge", "--round", "6").status).toBe(2)
    expect(late.gate("--round", "2").status).toBe(2)
  })
  it("the gate of the merged tree judges it, not the one the branch had", () => {
    const { gate } = behind({ "scripts/gate.mjs": `${readFileSync(path.join(ROOT, "scripts/gate.mjs"), "utf8")}\nconsole.log("the gate of main")\n` })
    expect(gate("--merge")).toEqual({ status: 0, out: expect.stringContaining("the gate of main") })
  })
  it("ending it ends the gate of the merged tree, and nothing is merged", async () => {
    const { dir, primary, start, theirs } = behind({ "shared/x": "1" })
    const notes = path.join(dir, "ran.txt")
    writeFileSync(path.join(dir, "hold-a"), "")
    const child = start("--merge")
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await until(() => existsSync(notes) && readFileSync(notes, "utf8").includes("start a\n"))
    const second = readFileSync(`/proc/${child.pid}/task/${child.pid}/children`, "utf8").trim()
    expect(second).toMatch(/^\d+$/)
    child.kill("SIGTERM")
    expect(await ended).toBe(143)
    await until(() => !existsSync(`/proc/${second}`)) // it ends its checks a moment after the first gate has gone, and under load that took 2 s
    rmSync(path.join(dir, "hold-a"))
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(readFileSync(notes, "utf8")).not.toContain("end a")
    expect(git(primary, "rev-parse", "main")).toBe(theirs)
  })
  it.each([
    ["post-merge", false],
    ["pre-commit", false],
    ["post-merge", true],
    ["pre-commit", true],
  ])("ended in the middle of the merge, in the hook %s, its git ended too: %s: main has moved, and the log says it", async (hook, group) => {
    const { dir, primary, start, theirs } = behind({ "shared/x": "1" })
    // Git waits in this hook: after it has moved main, or before the commit of the trackers.
    put(dir, `hooks/${hook}`, `#!/bin/sh\n: > "$GATE_NOTES/in-hook"\nfor i in $(seq 600); do [ -e "$GATE_NOTES/go" ] && exit 0; sleep 0.05; done\n`)
    chmodSync(path.join(dir, "hooks", hook), 0o755)
    git(primary, "config", "core.hooksPath", path.join(dir, "hooks"))
    const child = start("--merge")
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await until(() => existsSync(path.join(dir, "in-hook")))
    const second = readFileSync(`/proc/${child.pid}/task/${child.pid}/children`, "utf8").trim()
    expect(second).toMatch(/^\d+$/)
    if (group) process.kill(-Number(second), "SIGTERM")
    else child.kill("SIGTERM")
    if (!group) expect(await ended).toBe(143)
    writeFileSync(path.join(dir, "go"), "")
    await until(() => !existsSync(`/proc/${second}`))
    await ended // 0 when the second gate had finished all of it before it saw the signal
    const said = readFileSync(path.join(dir, "said.txt"), "utf8")
    expect(said).not.toContain("REFUSED")
    const range = /MERGED T-P0-01 as [0-9a-f]+\. What this merge added is taken back with: git revert --no-edit ([0-9a-f]+)\.\.([0-9a-f]+)\n/.exec(said)!
    expect([git(primary, "rev-parse", range[1]!), git(primary, "merge-base", "main", range[2]!)]).toEqual([theirs, git(primary, "rev-parse", range[2]!)])
    if (group && hook === "pre-commit") return expect(said).toMatch(/T-P0-01 IS MERGED, but git commit [^]*failed[^]*Repair the trackers/)
    expect(git(primary, "log", "-1", "--format=%s")).toBe("T-P0-01: regenerate both trackers (done)")
    expect(git(primary, "status", "--porcelain")).toBe("")
  })
  it("the stress part that still reads the worktree ends before the rebase, and a red one stops it", async () => {
    const { dir, primary, work, gate, start, said, commit } = world({ "front/x": "1", ...DONE })
    for (const file of ["first-is-enough", "hold-stress", "red-stress"]) writeFileSync(path.join(dir, file), "")
    expect(gate().status).toBe(0)
    const head = git(work, "rev-parse", "HEAD")
    const theirs = commit(primary, { "b/x": "1" })
    const child = start("--merge")
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await said("the rebase waits for its end")
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect([child.exitCode, git(work, "rev-parse", "HEAD")]).toEqual([null, head])
    rmSync(path.join(dir, "hold-stress"))
    expect(await ended).toBe(3)
    expect([git(work, "rev-parse", "HEAD"), git(primary, "rev-parse", "main")]).toEqual([head, theirs])
  })
})
