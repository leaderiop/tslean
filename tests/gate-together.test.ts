import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { CHECKS, GENERATED, MAKERS } from "../scripts/lib/gate-rules.mjs"
import { type Branch, branchOf, git, joint, type Joint, put, started, until } from "./support/gate-world.ts"

/** T-P6-443: one gate for several finished branches, on fake checks in repositories of their own. */

const [A, B, C, D] = ["T-P0-02", "T-P0-03", "T-P0-04", "T-P0-05"] as const
const all = (...branches: Branch[]): string[] => branches.map(({ task }) => branchOf(task))
const land = (made: Joint, ...branches: Branch[]) => made.together("--merge", ...all(...branches))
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

  it("a red check that only one branch can affect names it without another run; the others land in the next round", () => {
    const bad: Branch = { ...b, commits: [{ "b/bad": "1" }] }
    const made = joint([a, bad, c].map((branch) => (branch === c ? { ...c, commits: [{ "q/x": "1" }] } : branch)))
    const { status, out } = land(made, a, bad, c)
    expect(status).toBe(1)
    expect(out).toMatch(new RegExp(`OUT +${B}[^\\n]*b is red, and no other branch here changes what it reads`))
    expect(made.landed()).toEqual([`${A}: 1`, `${A}: 2`, `${A}: done`, `${C}: 1`, `${C}: done`, trackers(A, C)])
    // Asked on main too, when the others had landed.
    const ran = made.ran()
    expect(started(ran).filter((name) => name === "b")).toHaveLength(2)
    expect(ran.lastIndexOf("start b")).toBeGreaterThan(ran.indexOf("--write locked"))
    // The log is kept for its reviewer: later runs write over the one of the gate.
    const log = /log: (\S+)/.exec(out)![1]!
    expect(readFileSync(log, "utf8")).toContain("output of b")
  })

  it("two branches that are right alone and wrong together: the later one goes, found by running that check alone", () => {
    const half: Branch = { ...a, commits: [{ "a/half": "1" }] }
    const other: Branch = { ...c, commits: [{ "shared/half": "1" }] }
    const made = joint([half, b, other])
    const { status, out } = land(made, half, b, other)
    expect(status).toBe(1)
    expect(out).toMatch(new RegExp(`OUT +${C}[^\\n]*a is red with it and green without it`))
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
    // Once together, three times by halving at most, once for the rest.
    expect(started(made.ran()).filter((name) => name === "shared").length).toBeLessThanOrEqual(5)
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
    const { status, out } = land(made, one, two, c)
    expect(status).toBe(1)
    expect(out).toMatch(new RegExp(`OUT +${B}`))
    expect(out).toMatch(reason)
    expect(made.landed().at(-1)).toBe(trackers(A, C))
  })

  it("a branch that changes the packages to install lands alone", () => {
    const made = joint([{ ...a, commits: [{ "a/package.json": "{}" }] }, b])
    const { status, out } = land(made, a, b)
    expect(status).toBe(1)
    expect(out).toMatch(new RegExp(`OUT +${A}[^\\n]*a/package\\.json: it lands alone`))
    expect(made.landed().at(-1)).toBe(trackers(B))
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

  it("the stress part of the front suite: red before the landing it takes its branch out, red after it main is red", () => {
    const front: Branch = { task: A, commits: [{ "front/x": "1" }] }
    // Four checks of a second in the queue: the stress part has ended before them.
    const long: Branch = { task: B, commits: [{ "q/x": "1" }] }
    const before = joint([front, long])
    for (const file of ["first-is-enough", "red-stress"]) writeFileSync(path.join(before.dir, file), "")
    writeFileSync(path.join(before.dir, "slow"), "")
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
    child.kill("SIGTERM")
    expect(await ended).not.toBe(0)
    rmSync(path.join(made.dir, "hold-b"))
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(made.ran()).not.toContain("end b")
    expect(made.landed()).toEqual([""])
    // It left its mark, which holds up nobody: its process is gone.
    expect(land(made, a, b).status).toBe(0)
  })
})

describe("the files that a command writes (T-P6-443)", { timeout: 180_000 }, () => {
  const made1: Branch = { task: A, commits: [{ "in/a": "1", "made/list": "a 1\nsum 1\n" }] }

  it("every maker names a check of the table and writes what the table calls generated", () => {
    for (const { check, writes } of MAKERS) {
      expect(CHECKS.map(({ name }) => name)).toContain(check)
      for (const pattern of writes.map(([written]) => written).filter((file) => file !== ".reports/tsl/verify/report.json")) expect(GENERATED).toContainEqual([pattern, check])
    }
  })

  it("lines that claim nothing are made again behind the task that moved them, and land", () => {
    const quiet: Branch = { task: B, commits: [{ "in/quiet": "1" }] }
    const made = joint([made1, quiet])
    const { status, out } = land(made, made1, quiet)
    expect(out).toContain("no line of them claims anything")
    expect(status).toBe(0)
    expect(readFileSync(path.join(made.primary, "made/list"), "utf8")).toBe("a 1\nsum 2\n")
    expect(made.landed()).toEqual([`${A}: 1`, `${A}: done`, `${B}: 1`, `${B}: done`, `${B}: made again on top of ${A}: made/list`, trackers(A, B)])
    expect(git(made.primary, "log", "-1", "--format=%b", "main~1")).toContain("Co-Authored-By: A <a@example.invalid>")
    // Its range holds that commit too.
    expect(out).toContain(git(made.primary, "rev-parse", "main~1").slice(0, 12))
  })

  it("a line that claims something and that its branch does not have sends the branch back, with the line", () => {
    const old: Branch = { task: B, commits: [{ "in/z": "1" }] }
    const made = joint([made1, old])
    const { status, out } = land(made, made1, old)
    expect(status).toBe(1)
    expect(out).toMatch(new RegExp(`OUT +${B}[^\\n]*moves lines of made/list that its branch does not have`))
    expect(out).toContain("made/list: +z 1")
    expect(out).not.toContain("+sum")
    expect(made.landed().at(-1)).toBe(trackers(A))
  })

  it("a line that a person has read lands with its task, under its name; the same words for other lines do not", () => {
    const quiet: Branch = { task: B, commits: [{ "in/b": "1" }] }
    const made = joint([made1, quiet, { ...c, commits: [{ "b/one": "1" }] }])
    const names = [branchOf(A), branchOf(B), branchOf(C)]
    const first = made.together(...names)
    expect(first.status).toBe(1)
    const moved = /--moved (T-P0-03:[0-9a-f]+)/.exec(first.out)![1]!
    expect(first.out).not.toMatch(new RegExp(`OUT +${A}`))
    expect(made.together("--moved", `${B}:00000000`, ...names).status).toBe(1)
    const { status, out } = made.together("--merge", "--moved", moved, ...names)
    expect(out).toContain("MERGED")
    expect(status).toBe(0)
    expect(readFileSync(path.join(made.primary, "made/list"), "utf8")).toBe("a 1\nb 1\nsum 2\n")
    expect(made.landed()).toEqual([`${A}: 1`, `${A}: done`, `${B}: 1`, `${B}: done`, `${B}: made again on top of ${A}: made/list`, `${C}: 1`, `${C}: done`, trackers(A, B, C)])
  })

  it("a command that fails once takes no branch out", () => {
    const quiet: Branch = { task: B, commits: [{ "in/quiet": "1" }] }
    const made = joint([quiet])
    writeFileSync(path.join(made.dir, "make-fails-once"), "")
    expect(land(made, quiet).status).toBe(0)
  })

  it("a file that is old on main already is nobody's: it stops", () => {
    const made = joint([made1, b])
    made.commit(made.primary, { "in/main": "1" })
    const { status, out } = land(made, made1, b)
    expect(status).toBe(3)
    expect(out).toMatch(/made\/list is old on main[^]*\+main 1/)
    expect(made.landed()).toHaveLength(1)
  })

  it("a branch on which the command fails goes, and the others land", () => {
    const breaks: Branch = { task: B, commits: [{ "in/breaks": "1" }] }
    const made = joint([made1, breaks])
    const { status, out } = land(made, made1, breaks)
    expect(status).toBe(1)
    expect(out).toMatch(new RegExp(`OUT +${B}[^\\n]*node make\\.mjs fails with it`))
    expect(made.landed().at(-1)).toBe(trackers(A))
    expect(git(made.joint, "status", "--porcelain")).toBe("")
  })
})

describe("what the review of T-P6-443 got past it", { timeout: 180_000 }, () => {
  const runs = (made: Joint): string => (existsSync(path.join(made.dir, "ran.txt")) ? readFileSync(path.join(made.dir, "ran.txt"), "utf8") : "")

  it("a red check that only one branch can affect, and that is green when it runs again, takes nobody out", () => {
    const made = joint([a, b])
    put(made.dir, "red-once-a", "")
    const { status, out } = land(made, a, b)
    expect(out).not.toContain(`OUT ${A}`)
    expect(out).toContain(`MERGED ${A}, ${B}`)
    expect(status).toBe(0)
  })

  it("a sum that a person has read does not stand for the same words at another place of the file", () => {
    const one: Branch = { task: A, commits: [{ "in/x": "1" }] }
    const made = joint([one])
    // Of two functions one is refused, and what else is on main decides which.
    made.commit(made.primary, {
      "make.mjs": `import { existsSync, readFileSync, writeFileSync } from "node:fs"
const bad = !existsSync("in/x") ? "" : existsSync("in/other") ? "g" : "f"
const text = ["f", "g"].map((name) => name + ":\\n" + (name === bad ? "refused" : "proven") + "\\n").join("")
if (process.argv.includes("--check")) process.exit(readFileSync("made/list", "utf8") === text ? 0 : 1)
writeFileSync("made/list", text)
`,
      "made/list": "f:\nproven\ng:\nproven\n",
    })
    const read = /--moved (\S+:[0-9a-f]+)/.exec(land(made, one).out)?.[1]
    expect(read).toBeDefined()
    made.commit(made.primary, { "in/other": "1" })
    const { status, out } = made.together("--merge", "--moved", read!, ...all(one))
    expect(out).not.toContain("MERGED")
    expect(status).toBe(1)
  })

  it("main changes the packages to install while the branches are judged: nothing is judged with the old ones", async () => {
    const made = joint([a])
    put(made.dir, "hold-a", "")
    const child = made.startTogether("--merge", ...all(a))
    await until(() => runs(made).includes("start a"))
    made.commit(made.primary, { "package.json": "{}" })
    rmSync(path.join(made.dir, "hold-a"))
    expect(await new Promise((resolve) => child.on("exit", resolve))).toBe(3)
    expect(made.landed()).toEqual(["c"])
  })

  it("the commits of a task that is not named, and not done, do not land under the name of the branch above them", () => {
    const below: Branch = { task: D, commits: [{ "a/d": "1" }], status: "review" }
    const above: Branch = { ...b, on: D }
    const made = joint([below, above])
    const { status, out } = land(made, above)
    expect(out).toContain(D)
    expect(out).not.toContain("MERGED")
    expect(status).not.toBe(0)
  })

  it("the search asks a smaller tree for the same part of the front suite that was red", () => {
    // Alone, the first branch waits for the first part only; its fault is in the other part, which the second one asks for.
    const guilty: Branch = { task: A, commits: [{ "front/a": "1" }] }
    const innocent: Branch = { task: B, commits: [{ "front/whole": "1" }] }
    const made = joint([guilty, innocent])
    made.commit(made.primary, {
      "scripts/heavy.mjs": 'import { existsSync } from "node:fs"\nprocess.exit(existsSync("front/whole") ? 3 : 0)\n',
      "fake.mjs": readFileSync(path.join(made.primary, "fake.mjs"), "utf8").replace("const together =", 'if (name === "whole" && existsSync("front/a")) process.exit(1)\nconst together ='),
    })
    const { out } = made.together(...all(guilty, innocent))
    expect(out).toContain(`OUT ${A}: front-suite`)
    expect(out).not.toContain(`OUT ${B}`)
  })

  it("ended by a signal, its exit code is not the one of a landing with a branch less", async () => {
    const made = joint([a])
    put(made.dir, "hold-a", "")
    const child = made.startTogether("--merge", ...all(a))
    await until(() => runs(made).includes("start a"))
    child.kill("SIGTERM")
    expect(await new Promise((resolve) => child.on("exit", resolve))).toBe(143)
  })
})
