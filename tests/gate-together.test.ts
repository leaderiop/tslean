import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { CHECKS, GENERATED, MAKERS } from "../scripts/lib/gate-rules.mjs"
import { type Branch, branchOf, git, joint, type Joint, put, started, until } from "./support/gate-world.ts"

/** T-P6-443: one gate for several finished branches, on fake checks in repositories of their own. */

const [A, B, C, D] = ["T-P0-02", "T-P0-03", "T-P0-04", "T-P0-05"] as const
const all = (...branches: Branch[]): string[] => branches.map(({ task }) => branchOf(task))
const land = (made: Joint, ...branches: Branch[]) => made.together("--merge", ...all(...branches))
const goOn = (made: Joint, ...branches: Branch[]) => made.together("--merge", "--go-on", ...all(...branches))
const a: Branch = { task: A, commits: [{ "a/one": "1" }, { "a/two": "1" }] }
const b: Branch = { task: B, commits: [{ "b/one": "1" }] }
const c: Branch = { task: C, commits: [{ "shared/one": "1" }] }
const trackers = (...tasks: string[]): string => `${tasks.join(", ")}: regenerate both trackers (done)`

describe("node scripts/gate-together.mjs (T-P6-443)", { timeout: 180_000 }, () => {
  it("judges the branches once, together, and lands exactly that tree, each task with its own commits side by side", () => {
    const made = joint([a, b, c])
    const { status, out } = land(made, a, b, c)
    expect(out).toContain(`MERGED ${A}, ${B}, ${C}`)
    expect(status).toBe(0)
    expect(started(made.ran()).sort()).toEqual(["a", "b", "lean-build", "plan", "shared", "slow-quick"])
    expect(made.landed()).toEqual([`${A}: 1`, `${A}: 2`, `${A}: done`, `${B}: 1`, `${B}: done`, `${C}: 1`, `${C}: done`, trackers(A, B, C)])
    // What was judged is what is there, but for the trackers.
    const judged = JSON.parse(readFileSync(path.join(made.primary, ".git/worktrees/joint/tsl-gate/a.json"), "utf8")) as { tree: string }
    expect(git(made.primary, "diff", "--name-only", judged.tree, "main")).toBe(".plan/TRACKER.md\n.tasks/TRACKER.md")
    // Each can be reverted alone, by the range that is printed.
    const range = new RegExp(`${A} +git revert --no-edit ([0-9a-f]+)\\^\\.\\.([0-9a-f]+)`).exec(out)!
    git(made.primary, "revert", "--no-edit", `${range[1]}^..${range[2]}`)
    for (const file of ["a/one", "a/two"]) expect(existsSync(path.join(made.primary, file)), file).toBe(false)
    expect(existsSync(path.join(made.primary, "b/one"))).toBe(true)
    expect(existsSync(path.join(made.joint, ".git/worktrees/joint/tsl-gate/together.lock"))).toBe(false)
  })

  it("without --merge it judges and lands nothing; the next call with it runs nothing twice", () => {
    const made = joint([a, b])
    const before = git(made.primary, "rev-parse", "main")
    expect(made.together(...all(a, b))).toEqual({ status: 0, out: expect.stringContaining("GREEN together") })
    expect(git(made.primary, "rev-parse", "main")).toBe(before)
    made.ran()
    expect(land(made, a, b).status).toBe(0)
    expect(started(made.ran())).toEqual([])
  })

  it("`--suite` reaches the gate, the merge and the question for the branch at fault (T-P6-789)", () => {
    const bad: Branch = { ...b, commits: [{ "cli-suite/bad": "1", "b/one": "1" }] }
    const made = joint([a, bad])
    expect(made.together("--suite", "no", ...all(a, bad))).toEqual({ status: 2, out: expect.stringContaining("--suite takes front, translate, cli, drt, not no") })
    expect(started(made.ran())).toEqual([])
    const { status, out } = made.together("--merge", "--suite", "cli", ...all(a, bad))
    expect(status).toBe(1)
    expect(out).toMatch(new RegExp(`OUT +${B}[^\\n]*cli-suite is red with it and green on`))
    expect(out).toContain(`MERGED ${A}`)
    expect(started(made.ran()).filter((name) => name === "cli-suite").length).toBeGreaterThan(2)
  })

  it("the order: what matters most first, and what stands on another branch behind it; it is printed", () => {
    const urgent: Branch = { ...c, priority: "critical-path" }
    const needs: Branch = { ...b, priority: "critical-path", depends: A }
    const made = joint([a, needs, urgent])
    const { out } = land(made, needs, a, urgent)
    expect(out).toContain(`order: ${C} (critical-path), ${A}, ${B} (critical-path, after ${A})`)
    expect(made.landed().filter((line) => line.endsWith(": 1"))).toEqual([`${C}: 1`, `${A}: 1`, `${B}: 1`])
  })

  it("a branch that stands on another one brings its own commits only", () => {
    const upper: Branch = { ...b, on: A }
    const made = joint([a, upper, c])
    expect(land(made, upper, c, a).status).toBe(0)
    expect(made.landed().filter((line) => line.startsWith(A))).toEqual([`${A}: 1`, `${A}: 2`, `${A}: done`])
    expect(made.landed().at(-1)).toBe(trackers(C, A, B))
  })

  // T-P6-471. Each changes the line that the one below it wrote, so that an old copy of that one is a conflict.
  const low: Branch = { ...a, commits: [{ "a/one": "1" }, { "a/one": "2" }] }
  const middle: Branch = { ...b, on: A, commits: [{ "a/one": "3" }] }
  const top: Branch = { ...c, on: B, commits: [{ "a/one": "4" }, { "a/one": "5" }] }
  const plan = (made: Joint): string => made.commit(made.primary, { ".plan/OBJECTIVES.md": "a line more" })

  it.each([[[top, low, middle]], [[top, middle, low]]])("three that stand on each other, given in the wrong order, land when main has gained a plan commit: %#", (given) => {
    const made = joint([low, middle, top])
    plan(made)
    const { status, out } = land(made, ...given)
    expect(out).toMatch(new RegExp(`order: ${A}, ${B} \\(after ${A}\\), ${C} \\(after (${A}, ${B}|${B}, ${A})\\)`))
    expect(out).not.toContain("OUT")
    expect(out, "each brings only its own").not.toContain("left out")
    expect(status).toBe(0)
    expect(made.landed().slice(1)).toEqual([`${A}: 1`, `${A}: 2`, `${A}: done`, `${B}: 1`, `${B}: done`, `${C}: 1`, `${C}: 2`, `${C}: done`, trackers(A, B, C)])
    expect(readFileSync(path.join(made.primary, "a/one"), "utf8")).toBe("5")
    expect(started(made.ran()).filter((name) => name === "a")).toHaveLength(1)
  })

  it("they are stacked again when main moves while they are judged, also with a third between them", async () => {
    const urgent: Branch = { task: D, priority: "critical-path", commits: [{ "b/one": "1" }] }
    const made = joint([low, middle, urgent])
    writeFileSync(path.join(made.dir, "hold-b"), "")
    const child = made.startTogether("--merge", ...all(low, middle, urgent))
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await until(() => existsSync(path.join(made.dir, "ran.txt")) && readFileSync(path.join(made.dir, "ran.txt"), "utf8").includes("start b"))
    made.commit(made.primary, { "shared/repair": "1" })
    rmSync(path.join(made.dir, "hold-b"))
    expect(await ended).toBe(0)
    expect(made.landed().at(-1)).toBe(trackers(D, A, B))
    expect(readFileSync(path.join(made.primary, "a/one"), "utf8")).toBe("3")
  })

  it("a branch that stands on one that is not given stops the command, which names that one", () => {
    const made = joint([low, middle, { ...c, commits: [{ "q/x": "1" }] }])
    plan(made)
    // The one below is on main in another form: what stands on its old copy is in conflict.
    made.commit(made.primary, { "a/one": "0" })
    const before = git(made.primary, "rev-parse", "main")
    const { status, out } = land(made, middle, c)
    expect(out).toMatch(new RegExp(`OUT +${B}[^\\n]*conflict in a/one[^]*it holds commits of ${A} \\(done\\) too`))
    expect(status).toBe(3)
    expect(git(made.primary, "rev-parse", "main")).toBe(before)
    expect(made.ran()).toEqual([])
  })

  it("a branch in conflict is not told of the commits below it that main has already", () => {
    const made = joint([low, middle])
    plan(made) // so that main has copies of them
    git(made.primary, "cherry-pick", `main..${branchOf(A)}`)
    made.commit(made.primary, { "a/one": "0" })
    const { status, out } = land(made, middle)
    expect(out).toMatch(new RegExp(`OUT +${B}[^\\n]*conflict in a/one`))
    expect(out).not.toContain("it holds commits of")
    expect(status).toBe(3)
  })

  it("a branch that stands on another state of one that is given is not taken for one that stands on it", () => {
    const made = joint([low, middle])
    // Someone writes the last commit of the lower branch again after the upper one was begun.
    git(made.joint, "switch", "-q", branchOf(A))
    git(made.joint, "commit", "-q", "--amend", "--allow-empty", "-m", `${A}: done, said again`)
    git(made.joint, "switch", "-q", "tsl/together")
    const { status, out } = land(made, low, middle)
    expect(out).toMatch(new RegExp(`REFUSED: 1 of 2 branches[^]*OUT +${B}[^\\n]*does not stand on the branch of ${A} that is given[^\\n]*rebase it`))
    expect(status).toBe(3)
    expect(made.ran()).toEqual([])
  })

  it("a branch that is really in conflict stops the command before anything runs, with all that stands on it; --go-on judges the others", () => {
    const free: Branch = { task: D, commits: [{ "b/one": "1" }] }
    const made = joint([low, middle, top, free])
    made.commit(made.primary, { "a/one": "0" })
    const before = git(made.primary, "rev-parse", "main")
    const stopped = land(made, low, middle, top, free)
    expect(stopped.out).toMatch(new RegExp(`REFUSED: 3 of 4 branches cannot land, and nothing was run[^]*OUT +${A}[^\\n]*conflict in a/one[^]*OUT +${B}[^\\n]*it stands on ${A}[^]*OUT +${C}[^\\n]*it stands on ${A}[^]*--go-on`))
    expect(stopped.status).toBe(3)
    expect(git(made.primary, "rev-parse", "main")).toBe(before)
    expect(made.ran()).toEqual([])
    const { status, out } = goOn(made, low, middle, top, free)
    expect(out).toContain(`MERGED ${D}`)
    expect(status).toBe(1)
    expect(made.landed().at(-1)).toBe(trackers(D))
  })

  it.each<[string, (made: Joint) => string[], RegExp]>([
    ["a task is not done", () => [branchOf(A), branchOf(D)], /T-P0-05 is review, not done/],
    ["a branch is not there", () => [branchOf(A), "tsl/T-P0-09-x"], /T-P0-09-x/],
    ["a branch names no task", ({ primary }) => (git(primary, "branch", "loose", branchOf(A)), ["loose"]), /names no task: loose=T-/],
    ["a branch is given twice", () => [branchOf(A), branchOf(A)], /twice/],
    ["an edit is not committed", ({ joint: own }) => (writeFileSync(path.join(own, "a/x"), "2"), all(a)), /commit first/],
    ["the worktree has a branch that is somebody's work", ({ joint: own }) => (git(own, "switch", "-q", "-c", "tsl/work"), all(a)), /tsl\/together/],
    ["no branch is given", () => [], /which branches/],
  ])("refuses when %s, and changes nothing", (_title, spoil, message) => {
    const made = joint([a, { ...b, task: D, status: "review" }])
    const args = spoil(made)
    const before = [git(made.primary, "rev-parse", "main"), git(made.joint, "rev-parse", "HEAD")]
    const { status, out } = made.together("--merge", ...args)
    expect(out).toMatch(message)
    expect(status).toBe(3)
    expect([git(made.primary, "rev-parse", "main"), git(made.joint, "rev-parse", "HEAD")]).toEqual(before)
    expect(made.ran()).toEqual([])
  })

  it("a red check that only one branch can affect names it when it is red again; the others land in the next round", () => {
    const bad: Branch = { ...b, commits: [{ "b/bad": "1" }] }
    const made = joint([a, bad, c].map((branch) => (branch === c ? { ...c, commits: [{ "q/x": "1" }] } : branch)))
    const { status, out } = land(made, a, bad, c)
    expect(status).toBe(1)
    expect(out).toMatch(new RegExp(`OUT +${B}[^\\n]*b is red, twice, and no other branch here changes what it reads`))
    expect(made.landed()).toEqual([`${A}: 1`, `${A}: 2`, `${A}: done`, `${C}: 1`, `${C}: done`, trackers(A, C)])
    expect(out.trimEnd().split("\n").at(-1), "the last line names it once more").toBe(`together: WENT OUT: ${B}. What was judged after that says nothing about it`)
    // Again on the same tree, and on main too, when the others had landed.
    const ran = made.ran()
    expect(started(ran).filter((name) => name === "b")).toHaveLength(3)
    expect(ran.lastIndexOf("start b")).toBeGreaterThan(ran.indexOf("--write locked"))
    // The log is kept for its reviewer: later runs write over the one of the gate.
    const log = /log: (\S+)/.exec(out)![1]!
    expect(readFileSync(log, "utf8")).toContain("output of b")
  })

  it("two branches that are right alone and wrong together: the later one goes, found by running that check alone, and is not called guilty", () => {
    const half: Branch = { ...a, commits: [{ "a/half": "1" }] }
    const other: Branch = { ...c, commits: [{ "shared/half": "1" }] }
    const made = joint([half, b, other])
    const { status, out } = land(made, half, b, other)
    expect(status).toBe(1)
    expect(out).toMatch(new RegExp(`OUT ${C}: a is red with it and green on the tree that ends with`))
    expect(out).toMatch(new RegExp(`OUT +${C} [^\\n]*a is red only with these two together, ${A} and this one\\. This one is not at fault alone`))
    expect(git(made.joint, "rev-parse", "tsl/together^{tree}")).not.toBe(git(made.joint, "rev-parse", `${branchOf(C)}^{tree}`))
    expect(made.landed().at(-1)).toBe(trackers(A, B))
    const ran = started(made.ran())
    expect(ran.filter((name) => name === "b").length).toBeLessThanOrEqual(2)
  })

  it("the middle one of many is found by halving", () => {
    const branches = [1, 2, 3, 4, 5, 6].map((n): Branch => ({ task: `T-P0-1${n}`, commits: [n === 3 ? { "shared/bad": "1" } : { [`shared/f${n}`]: "1" }] }))
    const made = joint(branches)
    const { status, out } = land(made, ...branches)
    expect(status).toBe(1)
    expect(out).toMatch(/OUT +T-P0-13/)
    expect(made.landed().at(-1)).toBe(trackers(...branches.map(({ task }) => task).filter((task) => task !== "T-P0-13")))
    expect(out).toMatch(/OUT +T-P0-13 [^\n]*shared is red with it, also without the others/)
    // Twice together, three times by halving at most, the red one again, once for the rest, and that branch alone.
    expect(started(made.ran()).filter((name) => name === "shared").length).toBeLessThanOrEqual(8)
  })

  // T-P6-558: below such a branch the check has nothing to run. That is not red, and nobody saw it green.
  it("a branch that brings the only test of a check, and it is red, goes; the others land", () => {
    const brings: Branch = { ...b, commits: [{ "brought/test": "1", "brought/bad": "1" }] }
    const made = joint([{ ...a, commits: [{ "shared/a": "1" }] }, brings, c])
    const { status, out } = land(made, a, brings, c)
    expect(out).toMatch(new RegExp(`OUT ${B}: brought is red with it and has nothing to run on the tree that ends with ${A}`))
    expect(out).toMatch(new RegExp(`OUT +${B} [^\\n]*brought is red with it, also without the others`))
    expect(status).toBe(1)
    expect(made.landed().at(-1)).toBe(trackers(A, C))
  })

  it("a branch that is red only with the test another one brings: it is said that without it the check has nothing to run", () => {
    const brings: Branch = { ...a, commits: [{ "brought/test": "1" }] }
    const breaks: Branch = { ...b, commits: [{ "brought/bad": "1" }] }
    const made = joint([brings, breaks])
    const { status, out } = land(made, brings, breaks)
    expect(out).toMatch(new RegExp(`OUT ${B}: brought is red with it and green on the tree that ends with ${A}`))
    expect(out).toMatch(new RegExp(`OUT +${B} [^\\n]*on top of ${A}\\. Without those the check has nothing to run, so nobody can say`))
    expect(out).not.toContain("not at fault alone")
    expect(status).toBe(1)
    expect(made.landed().at(-1)).toBe(trackers(A))
  })

  it("what stands on a branch that goes, goes with it", () => {
    const bad: Branch = { ...a, commits: [{ "a/bad": "1" }] }
    const made = joint([bad, { ...b, on: A }, { ...c, commits: [{ "q/x": "1" }] }])
    const { status, out } = land(made, bad, b, c)
    expect(status).toBe(1)
    expect(out).toMatch(new RegExp(`OUT +${B}[^\\n]*stands on ${A}`))
    expect(made.landed().at(-1)).toBe(trackers(C))
  })

  it("a check that is red on main alone is main's: no branch goes, nothing lands", () => {
    const made = joint([a, b])
    made.commit(made.primary, { "slow-quick/bad": "1" })
    const { status, out } = land(made, a, b)
    expect(status).toBe(3)
    expect(out).toContain("slow-quick is red on main alone")
    expect(out).not.toContain("OUT")
    expect(made.landed()).toHaveLength(1)
  })

  it("a branch that went out by the inputs of a check is asked for on main at the end: red there too, nothing is held against it", () => {
    const made = joint([a, b])
    made.commit(made.primary, { "a/bad": "1" })
    const { status, out } = land(made, a, b)
    expect(status).toBe(1)
    expect(out).toMatch(new RegExp(`OUT +${A} [^\\n]*a is red on main alone too, which says nothing against this branch`))
    expect(made.landed().at(-1)).toBe(trackers(B))
    expect(git(made.joint, "branch", "--show-current")).toBe("tsl/together")
  })

  it("a red check that is green when it runs again takes nobody out, and that is said", () => {
    const made = joint([{ ...a, commits: [{ "shared/a": "1" }] }, { ...b, commits: [{ "shared/b": "1" }] }])
    writeFileSync(path.join(made.dir, "red-once-shared"), "")
    const { status, out } = land(made, a, b)
    expect(out).toContain("shared was red once and is green on the same tree")
    expect(status).toBe(0)
  })

  it.each<[string, Branch, Branch, RegExp]>([
    ["the same lines", { ...a, commits: [{ "a/x": "2" }] }, { ...b, commits: [{ "a/x": "3" }] }, /conflict in a\/x/],
    ["files no rule knows on both sides", { ...a, commits: [{ "odd-1": "1" }] }, { ...b, commits: [{ "odd-2": "1" }] }, /odd-2, which no rule knows, as T-P0-02 did/],
  ])("the later of two that change %s goes, before anything runs", (_title, one, two, reason) => {
    const made = joint([one, two, { ...c, commits: [{ "q/x": "1" }] }])
    const { status, out } = goOn(made, one, two, c)
    expect(status).toBe(1)
    expect(out).toMatch(new RegExp(`OUT +${B}`))
    expect(out).toMatch(reason)
    expect(made.landed().at(-1)).toBe(trackers(A, C))
  })

  // T-P6-738. A fake check is red, and notes it, when the packages here are not those of its tree.
  describe("branches that change the packages to install", () => {
    const FLAGS = "--offline --frozen-lockfile --ignore-scripts"
    const locked = (files: Record<string, string> = {}): Branch => ({ task: B, commits: [{ "pnpm-lock.yaml": "2\n", ...files }] })
    const installs = (lines: string[]): string[] => lines.filter((line) => /^(install|WRONG)/.test(line))

    it("one of them is the lowest, and its packages are there before the first check; the next command installs nothing", () => {
      const urgent: Branch = { ...a, priority: "critical-path" }
      const made = joint([urgent, locked()])
      const { status, out } = made.together(...all(urgent, locked()))
      expect(out).toContain(`order: ${B} (changes the packages), ${A} (critical-path)`)
      expect(status).toBe(0)
      const ran = made.ran()
      expect(ran[0]).toBe(`install 2 ${FLAGS}`)
      expect(installs(ran)).toHaveLength(1)
      expect(land(made, urgent, locked()).status).toBe(0)
      // What the records say is asked before each start (T-P6-718).
      expect(made.ran().filter((line) => /^(install|start)/.test(line))).toEqual(["start early"])
      expect(made.landed().at(-1)).toBe(trackers(B, A))
    })

    it("a second one goes out, and so does one that stands on another branch", () => {
      const second: Branch = { task: C, commits: [{ "a/package.json": "{}" }] }
      const made = joint([locked(), second])
      expect(goOn(made, locked(), second).out).toMatch(new RegExp(`OUT +${C}[^\\n]*a/package\\.json, and only the lowest branch may: ${B} is below it`))
      expect(made.landed().at(-1)).toBe(trackers(B))
      const above: Branch = { ...locked(), on: A }
      const other = joint([a, above])
      expect(goOn(other, a, above).out).toMatch(new RegExp(`OUT +${B}[^\\n]*pnpm-lock\\.yaml, and only the lowest branch may: ${A} is below it`))
    })

    it("each tree that the search for the branch at fault asks has its own packages, and so have the commands that write files", () => {
      const guilty: Branch = { task: C, commits: [{ "a/bad": "1", "in/quiet": "1" }] }
      const other: Branch = { task: A, commits: [{ "shared/one": "1" }] }
      const low = locked({ "a/two": "1" })
      const made = joint([low, guilty, other])
      const { status, out } = land(made, low, guilty, other)
      expect(status).toBe(1)
      expect(out).toMatch(new RegExp(`OUT +${C} [^\\n]*a is red with it, also without the others`))
      const ran = made.ran()
      // Together, and then that branch alone on main, and back.
      expect(installs(ran)).toEqual([`install 2 ${FLAGS}`, `install none ${FLAGS}`, `install 2 ${FLAGS}`])
      expect(made.landed().at(-1)).toBe(trackers(B, A))
    })

    it.each([["no-store", /cannot be installed offline/], ["others-packages", /not what the lock file of this tree asks for/]])("%s: it stops before a check, and the next command installs again", (file, why) => {
      const made = joint([locked()])
      writeFileSync(path.join(made.dir, file), "")
      const { status, out } = land(made, locked())
      expect(out).toMatch(why)
      expect(status).toBe(3)
      expect(started(made.ran())).toEqual([])
      rmSync(path.join(made.dir, file))
      expect(land(made, locked()).status).toBe(0)
      expect(installs(made.ran())).toEqual([`install 2 ${FLAGS}`])
    })
  })

  it.each([true, false])("a repair that reaches main while the branches are judged waits for nobody, and what it affects is judged again; to land: %s", async (merge) => {
    const made = joint([a, b])
    writeFileSync(path.join(made.dir, "hold-b"), "")
    const child = made.startTogether(...(merge ? ["--merge"] : []), ...all(a, b))
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await until(() => existsSync(path.join(made.dir, "ran.txt")) && readFileSync(path.join(made.dir, "ran.txt"), "utf8").includes("start b"))
    const lock = path.join(made.primary, ".git/tsl-main.lock")
    expect(existsSync(lock)).toBe(false)
    const theirs = made.commit(made.primary, { "a/repair": "1" })
    rmSync(path.join(made.dir, "hold-b"))
    expect(await ended).toBe(0)
    const ran = started(made.ran())
    expect(ran.filter((name) => name === "a")).toHaveLength(2)
    expect(ran.filter((name) => name === "b")).toHaveLength(1)
    expect(git(made.joint, "log", "--reverse", "--format=%H", "HEAD", "--not", `${theirs}^`).split("\n")[0], "they stand on it").toBe(theirs)
    if (merge) expect(made.landed().at(-1)).toBe(trackers(A, B))
    else expect(git(made.primary, "rev-parse", "main")).toBe(theirs)
  })

  it("main gains a commit of a branch while the merge waits for its lock: no range is printed that would take back something else", async () => {
    const made = joint([a, b])
    const lock = path.join(made.primary, ".git/tsl-main.lock")
    mkdirSync(lock)
    const child = made.startTogether("--merge", ...all(a, b))
    let out = ""
    child.stdout!.on("data", (data: Buffer) => (out += data.toString()))
    const ended = new Promise((resolve) => child.on("close", resolve))
    await until(() => out.includes("waiting for the lock of"))
    git(made.primary, "cherry-pick", `main..${branchOf(b.task)}~1`)
    const theirs = git(made.primary, "rev-parse", "main")
    rmSync(lock, { recursive: true })
    expect(await ended).toBe(0)
    expect(git(made.joint, "merge-base", "HEAD", theirs)).toBe(theirs)
    expect(out).toMatch(new RegExp(`LANDED[^]*${A}  main had some[^]*${B}  main had some`))
    // The one range is of the whole merge, and begins above what main had by then.
    expect([...out.matchAll(/git revert --no-edit (\S+)/g)].map(([, range]) => range)).toEqual([expect.stringMatching(new RegExp(`^${theirs.slice(0, 12)}\\.\\.[0-9a-f]{12}$`))])
  })

  it("the stress part of the front suite: red before the landing it takes its branch out, red after it main is red", () => {
    const front: Branch = { task: A, commits: [{ "front/x": "1" }] }
    // The last check in the queue waits until the stress part is known to be red.
    const long: Branch = { task: B, commits: [{ "q/x": "1" }] }
    const before = joint([front, long])
    for (const file of ["first-is-enough", "red-stress"]) writeFileSync(path.join(before.dir, file), "")
    before.after("queued-4", [path.resolve(before.joint, git(before.joint, "rev-parse", "--git-path", "tsl-gate/front-stress.json")), '"ok":false'])
    const first = land(before, front, long)
    expect(first.out).toMatch(new RegExp(`OUT +${A}[^\\n]*front-stress is red`))
    expect(first.status).toBe(1)
    expect(before.landed().at(-1)).toBe(trackers(B))

    const after = joint([front, b])
    for (const file of ["first-is-enough", "red-stress", "hold-stress"]) writeFileSync(path.join(after.dir, file), "")
    const child = after.startTogether("--merge", ...all(front, b))
    const ended = new Promise((resolve) => child.on("exit", resolve))
    return until(() => after.landed().at(-1) === trackers(A, B)).then(async () => {
      rmSync(path.join(after.dir, "hold-stress"))
      expect(await ended, "it waits for its end, and says that main is red").toBe(1)
    })
  })

  it("a second one in the same worktree is refused; ending the first ends its checks, and nothing lands", async () => {
    const made = joint([a, b])
    writeFileSync(path.join(made.dir, "hold-b"), "")
    const child = made.startTogether("--merge", ...all(a, b))
    const ended = new Promise((resolve) => child.on("exit", resolve))
    const notes = path.join(made.dir, "ran.txt")
    await until(() => existsSync(notes) && readFileSync(notes, "utf8").includes("start b"))
    const head = git(made.joint, "rev-parse", "HEAD")
    expect(made.together("--merge", ...all(a))).toEqual({ status: 3, out: expect.stringContaining("another one runs in this worktree") })
    expect(git(made.joint, "rev-parse", "HEAD")).toBe(head)
    writeFileSync(path.join(made.dir, "lingers-b"), "") // it needs a while to end
    child.kill("SIGTERM")
    expect(await ended).toBe(143)
    const lines = made.ran()
    expect(lines, "the first is gone only when its checks are: another one may begin now").toContain("ended b")
    expect(lines).not.toContain("end b")
    rmSync(path.join(made.dir, "hold-b"))
    rmSync(path.join(made.dir, "lingers-b"))
    expect(made.landed()).toEqual([""])
    // It left its mark, which holds up nobody: its process is gone.
    expect(land(made, a, b).status).toBe(0)
  })

  it("one that is ended while it judges the others still says at last who had gone out (T-P6-633)", async () => {
    const beside: Branch = { ...b, commits: [{ "a/one": "3" }] }
    const made = joint([low, beside, c])
    writeFileSync(path.join(made.dir, "hold-shared"), "")
    const child = made.startTogether("--go-on", ...all(low, beside, c))
    let said = ""
    child.stdout!.on("data", (text: Buffer) => (said += text.toString()))
    const ended = new Promise((resolve) => child.on("close", resolve))
    const notes = path.join(made.dir, "ran.txt")
    await until(() => existsSync(notes) && readFileSync(notes, "utf8").includes("start shared"))
    child.kill("SIGTERM")
    expect(await ended).toBe(143)
    // A check that ends with it can still print a line behind this one.
    expect(said).toMatch(new RegExp(`OUT ${B}: [^\\n]*conflict in a/one[^]*\\ntogether: WENT OUT: ${B}\\. What was judged after that says nothing about it\\n`))
  })
})
