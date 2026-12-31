import { spawn, spawnSync } from "node:child_process"
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { CHECKS, MAKERS } from "../scripts/lib/gate-rules.mjs"
import { type Branch, branchOf, git, joint, type Joint, put, started, until } from "./support/gate-world.ts"
import { runCommand } from "./support/run-command.mjs"

/** T-P6-443: the files that a command writes, and what the review found, on fake checks in repositories of their own (the rest is in gate-together.test.ts). */

const [A, B, C, D] = ["T-P0-02", "T-P0-03", "T-P0-04", "T-P0-05"] as const
const all = (...branches: Branch[]): string[] => branches.map(({ task }) => branchOf(task))
/** With `--go-on`: what goes out before anything runs would stop the command otherwise (T-P6-471). */
const land = (made: Joint, ...branches: Branch[]) => made.together("--merge", "--go-on", ...all(...branches))
const a: Branch = { task: A, commits: [{ "a/one": "1" }, { "a/two": "1" }] }
const b: Branch = { task: B, commits: [{ "b/one": "1" }] }
const c: Branch = { task: C, commits: [{ "shared/one": "1" }] }
const trackers = (...tasks: string[]): string => `${tasks.join(", ")}: regenerate both trackers (done)`


describe("the files that a command writes (T-P6-443)", { timeout: 180_000 }, () => {
  const made1: Branch = { task: A, commits: [{ "in/a": "1", "made/list": "a 1\nsum 1\n" }] }

  it("every maker names a check of the table", () => {
    for (const { check } of MAKERS) expect(CHECKS.map(({ name }) => name)).toContain(check)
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
    expect(out).toMatch(/made\/list, line 2, below "a 1":\n +\+z 1/)
    expect(out).not.toContain("+sum")
    expect(made.landed().at(-1)).toBe(trackers(A))
  })

  it("a line that a person has read lands with its task, under its name; the same words for other lines do not", () => {
    const quiet: Branch = { task: B, commits: [{ "in/b": "1" }] }
    const made = joint([made1, quiet, { ...c, commits: [{ "b/one": "1" }] }])
    const names = [branchOf(A), branchOf(B), branchOf(C)]
    const first = made.together(...names)
    expect(first.status, "it stops for a person to read").toBe(3)
    expect(started(made.ran())).toEqual([])
    const moved = /--moved (T-P0-03:[0-9a-f]+)/.exec(first.out)![1]!
    expect(first.out).not.toMatch(new RegExp(`OUT +${A}`))
    expect(made.together("--moved", `${B}:00000000`, ...names).status).toBe(3)
    const { status, out } = made.together("--merge", "--moved", moved, ...names)
    expect(out).toContain("MERGED")
    expect(status).toBe(0)
    expect(readFileSync(path.join(made.primary, "made/list"), "utf8")).toBe("a 1\nb 1\nsum 2\n")
    expect(made.landed()).toEqual([`${A}: 1`, `${A}: done`, `${B}: 1`, `${B}: done`, `${B}: made again on top of ${A}: made/list`, `${C}: 1`, `${C}: done`, trackers(A, B, C)])
  })

  it("a line that a person has read is read again when the rest of the file is another one, though the line and its place are the same", () => {
    const one: Branch = { task: A, commits: [{ "in/b": "1" }] }
    const made = joint([one])
    const read = /--moved (\S+:[0-9a-f]+)/.exec(land(made, one).out)![1]!
    made.commit(made.primary, { "in/z": "1", "made/list": "z 1\nsum 1\n" })
    const { status, out } = made.together("--merge", "--go-on", "--moved", read, ...all(one))
    expect(out).toMatch(/made\/list, line 1:\n +\+b 1/)
    expect(out).not.toContain("MERGED")
    expect(status).toBe(1)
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

describe("a check that makes its files itself, for minutes, is the only run of them (T-P6-684)", { timeout: 180_000 }, () => {
  const slow = (task: string, name: string, more: Record<string, string> = {}): Branch => ({ task, commits: [{ [`slow/${name}`]: "1", ...more }] })
  const runs = (lines: string[]): number => lines.filter((line) => line === "start late").length

  it("nothing moves: it ran once, in the gate and not before it, and they land", () => {
    const branches = [slow(A, "quiet"), { task: B, commits: [{ "slow/quiet-too": "1", "b/one": "1" }] }, c]
    const made = joint(branches)
    const { status, out } = land(made, ...branches)
    expect(out).toContain(`MERGED ${A}, ${B}, ${C}`)
    expect(status).toBe(0)
    expect(started(made.ran()).filter((name) => name.startsWith("late"))).toEqual(["late"])
  })

  it("a file moves: nobody goes out, the others run on and stay green; with --moved it lands behind the topmost branch that asks for it, and only its check runs again", () => {
    const branches = [slow(A, "one", { "late/list": "one\n" }), slow(B, "two", { "b/one": "1" }), { task: C, commits: [{ "a/one": "1" }] }]
    const made = joint(branches)
    const first = made.together("--merge", ...all(...branches))
    expect(first.status).toBe(3)
    expect(first.out).toMatch(/late makes late\/list otherwise than committed[^]*late\/list, line 2, below "one":\n +\+two/)
    expect(first.out).not.toContain("WENT OUT")
    const ran = made.ran()
    expect(runs(ran)).toBe(1)
    expect(started(ran)).toEqual(expect.arrayContaining(["a", "b"]))
    expect(git(made.joint, "status", "--porcelain")).toBe("")
    const moved = /--moved (T-P0-03:[0-9a-f]+)/.exec(first.out)![1]!
    const { status, out } = made.together("--merge", "--moved", moved, ...all(...branches))
    expect(out).toContain("MERGED")
    expect(status).toBe(0)
    expect(readFileSync(path.join(made.primary, "late/list"), "utf8")).toBe("one\ntwo\n")
    expect(made.landed()).toContain(`${B}: made again on top of ${A}: late/list`)
    const again = made.ran()
    expect(runs(again)).toBe(1)
    expect(started(again).filter((name) => ["a", "b"].includes(name))).toEqual([])
  })

  it("beside it another check is red: that branch goes out, and the new file is not lost", () => {
    const branches = [slow(A, "one"), { task: B, commits: [{ "b/bad": "1" }] }]
    const made = joint(branches)
    const { status, out } = made.together("--merge", ...all(...branches))
    expect(out).toMatch(new RegExp(`OUT ${B}`))
    expect(out).toMatch(/--moved T-P0-02:[0-9a-f]+ commits them behind T-P0-02/)
    expect(status).toBe(3)
    expect(runs(made.ran())).toBe(1)
  })

  it("red without a new file it is a red check like any other: the branch on which it fails goes, and the others land", () => {
    const branches = [slow(A, "quiet"), slow(B, "breaks")]
    const made = joint(branches)
    const { status, out } = land(made, ...branches)
    expect(out).toMatch(new RegExp(`OUT ${B}: late is red`))
    expect(status).toBe(1)
    expect(made.landed().at(-1)).toBe(trackers(A))
  })
})

describe("the first gate waits for the preparation of the round (T-P6-794)", { timeout: 180_000 }, () => {
  const slow = (task: string, name: string, more: Record<string, string> = {}): Branch => ({ task, commits: [{ [`slow/${name}`]: "1", ...more }] })
  const unprepared = (branches: readonly Branch[]) => {
    const made = joint(branches)
    writeFileSync(path.join(made.dir, "asks-preparation"), "")
    const prepare = () => runCommand("node", ["scripts/run-generators.mjs", "--long"], { cwd: made.joint, env: { ...process.env, GATE_NOTES: made.dir } })
    return { made, prepare }
  }

  it("without a result of a long generator for the tree of all it refuses, runs nothing and names the command; with it the same command lands them", () => {
    const branches = [slow(A, "quiet"), { task: B, commits: [{ "b/one": "1" }] }]
    const { made, prepare } = unprepared(branches)
    const refused = land(made, ...branches)
    expect(refused.status, refused.out).toBe(3)
    expect(refused.out).toContain("no result for this tree of late")
    expect(refused.out).toMatch(/the round is not prepared, and no check was run: .*: node scripts\/run-generators\.mjs --long\n/)
    expect(made.ran()).toEqual([])
    expect(prepare().code).toBe(0)
    made.ran()
    const { status, out } = land(made, ...branches)
    expect(status, out).toBe(0)
    expect(out).toContain("MERGED")
  })

  it("a branch that asks for no long generator needs no preparation", () => {
    const { made } = unprepared([c])
    const { status, out } = land(made, c)
    expect(status, out).toBe(0)
  })

  it("a file that the preparation moves in this worktree is taken by the same command, read by a person, and lands behind its branch", () => {
    const branches = [slow(A, "one", { "late/list": "one\n" }), slow(B, "two"), { task: C, commits: [{ "a/one": "1" }] }]
    const { made, prepare } = unprepared(branches)
    expect(land(made, ...branches).status).toBe(3)
    expect(prepare().code).toBe(0)
    expect(git(made.joint, "status", "--porcelain")).toBe("M late/list")
    made.ran()
    const asks = land(made, ...branches)
    expect(asks.status, asks.out).toBe(3)
    expect(asks.out).toMatch(/late makes late\/list otherwise than committed[^]*late\/list, line 2, below "one":\n +\+two/)
    expect(git(made.joint, "status", "--porcelain")).toBe("")
    expect(made.ran()).toEqual([])
    const moved = /--moved (T-P0-03:[0-9a-f]+)/.exec(asks.out)![1]!
    const { status, out } = made.together("--merge", "--moved", moved, ...all(...branches))
    expect(status, out).toBe(0)
    expect(readFileSync(path.join(made.primary, "late/list"), "utf8")).toBe("one\ntwo\n")
    expect(made.landed()).toContain(`${B}: made again on top of ${A}: late/list`)
  })

  it("what it moved for other branches is not taken, and any other edit is refused as before", () => {
    const branches = [slow(A, "one"), slow(B, "two")]
    const { made, prepare } = unprepared(branches)
    expect(land(made, ...branches).status).toBe(3)
    expect(prepare().code).toBe(0)
    writeFileSync(path.join(made.joint, "a/x"), "2")
    expect(land(made, ...branches).out).toMatch(/commit first/)
    git(made.joint, "checkout", "--", "a/x")
    const other = land(made, branches[0]!)
    expect(other.status, other.out).toBe(3)
    expect(other.out).toContain("is of another tree, and is not taken")
    expect(other.out).toContain("the round is not prepared")
  })
})

describe("what a branch is refused for without a run is said first (T-P6-509)", { timeout: 180_000 }, () => {
  const asks: Branch = { task: A, commits: [{ "in/a": "1", "made/list": "a 1\nsum 1\n" }] }
  /** The next run of the maker takes this file away. */
  const trap = (made: Joint): string => {
    const file = path.join(made.dir, "make-fails-once")
    writeFileSync(file, "")
    return file
  }

  it("every branch that cannot land is named before a command writes: a file outside its touches, a conflict, commits of another task", () => {
    const outside: Branch = { task: B, commits: [{ "b/one": "1", "a/other": "1" }], touches: "b/" }
    const clash: Branch = { task: C, commits: [{ "shared/one": "1" }] }
    const made = joint([asks, outside, clash, { task: D, commits: [{ "b/two": "1" }] }])
    const own = path.join(made.dir, "own")
    git(made.primary, "worktree", "add", "-q", own, branchOf(D))
    made.commit(own, { "b/three": "1" })
    git(own, "commit", "-q", "--amend", "-m", "T-P0-09: not given", "-m", "Co-Authored-By: A <a@example.invalid>")
    made.commit(made.primary, { "shared/one": "0" })
    const file = trap(made)
    const { status, out } = made.together("--merge", ...[A, B, C, D].map((task) => branchOf(task)))
    expect(out).toMatch(new RegExp(`REFUSED: 3 of 4 branches cannot land[^]*OUT +${B}[^\\n]*outside its touches on main: a/other[^]*OUT +${C}[^\\n]*conflict in shared/one[^]*OUT +${D}[^\\n]*it holds commits of T-P0-09`))
    expect(status).toBe(3)
    expect(existsSync(file), "no command ran").toBe(true)
    expect(started(made.ran())).toEqual([])
  })

  it("a branch above one behind which a command wrote is asked again, on what it stands on now", () => {
    // The command moves made/list below the second branch, which has its own copy of that line.
    const quiet: Branch = { task: A, commits: [{ "in/quiet": "1" }] }
    const upper: Branch = { task: B, commits: [{ "made/list": "sum 7\n" }] }
    const made = joint([quiet, upper])
    const { status, out } = made.together("--merge", ...all(quiet, upper))
    expect(out).toMatch(new RegExp(`REFUSED: 1 of 2 branches[^]*OUT +${B}[^\\n]*conflict in made/list`))
    expect(status).toBe(3)
  })

  it("the answer of a command is kept for a tree that differs in the plan alone, and for no other", () => {
    const quiet: Branch = { task: B, commits: [{ "in/quiet": "1" }] }
    const made = joint([asks, quiet])
    expect(made.together(...all(asks, quiet)).status).toBe(0)
    made.commit(made.primary, { ".plan/note.md": "1" })
    const file = trap(made)
    const again = made.together("--merge", ...all(asks, quiet))
    expect(again.out).toContain("node make.mjs: not run")
    expect(existsSync(file)).toBe(true)
    expect(again.status).toBe(0)
    expect(readFileSync(path.join(made.primary, "made/list"), "utf8")).toBe("a 1\nsum 2\n")
  })

  it("code that came to main asks the command again", () => {
    const made = joint([asks])
    expect(made.together(...all(asks)).status).toBe(0)
    made.commit(made.primary, { "b/new": "1" })
    const file = trap(made)
    expect(made.together(...all(asks)).out).not.toContain("not run, it has been asked")
    expect(existsSync(file)).toBe(false)
  })

  it("packages that somebody put here and that are not those of the tree are replaced before anything runs (T-P6-738)", () => {
    const made = joint([asks])
    put(made.joint, "node_modules/.pnpm/lock.yaml", "of another tree")
    expect(made.together(...all(asks)).status).toBe(0)
    expect(made.ran()[0]).toMatch(/^install none /)
  })

  it("an answer is not that of the same tree with another variable of ours", () => {
    const quiet: Branch = { task: B, commits: [{ "in/quiet": "1" }] }
    const made = joint([quiet])
    made.commit(made.primary, {
      "make.mjs": `import { readFileSync, writeFileSync } from "node:fs"
const text = "sum " + process.env.TSL_MADE_WITH + "\\n"
if (process.argv.includes("--check")) process.exit(readFileSync("made/list", "utf8") === text ? 0 : 1)
writeFileSync("made/list", text)
`,
    })
    const together = (state: string, ...flags: string[]) => {
      const env = { ...process.env, GATE_NOTES: made.dir, TSL_MADE_WITH: state }
      return spawnSync("node", ["scripts/gate-together.mjs", ...flags, ...all(quiet)], { cwd: made.joint, encoding: "utf8", env, timeout: 60_000, killSignal: "SIGKILL" })
    }
    expect(together("old").status).toBe(0)
    const { status, stdout } = together("new", "--merge")
    expect(stdout).not.toContain("not run, it has been asked")
    expect(status).toBe(0)
    expect(readFileSync(path.join(made.primary, "made/list"), "utf8")).toBe("sum new\n")
  })

  it("what the records say already is asked before a command writes: red there, nothing else runs (T-P6-718)", () => {
    const judged: Branch = { task: A, commits: [{ "in/a": "1", "made/list": "a 1\nsum 1\n", "last/x": "1" }] }
    const made = joint([judged])
    const file = trap(made)
    writeFileSync(path.join(made.dir, "red-early"), "1")
    const red = made.together(...all(judged))
    expect(red.out).toContain("REFUSED: judges is red before any generator")
    expect(red.status).toBe(3)
    expect(started(made.ran())).toEqual(["early"])
    expect(existsSync(file), "no command wrote").toBe(true)
    // Another exit code is no answer: the gate asks later.
    writeFileSync(path.join(made.dir, "red-early"), "2")
    expect(made.together(...all(judged)).out).toContain("no answer of judges before the generators (exit code 2)")
    expect(existsSync(file)).toBe(false)
  })

  it("an answer that git has dropped is asked for again", () => {
    const quiet: Branch = { task: B, commits: [{ "in/quiet": "1" }] }
    const made = joint([quiet])
    expect(made.together(...all(quiet)).status).toBe(0)
    const kept = path.join(made.primary, ".git/worktrees/joint/tsl-gate/makers.kept")
    writeFileSync(kept, readFileSync(kept, "utf8").replaceAll(/"made":"[0-9a-f]+"/g, `"made":"${"0".repeat(40)}"`))
    const file = trap(made)
    expect(made.together(...all(quiet)).status).toBe(0)
    expect(existsSync(file)).toBe(false)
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
    const { status, out } = made.together("--merge", "--go-on", "--moved", read!, ...all(one))
    expect(out).not.toContain("MERGED")
    expect(status).toBe(1)
  })

  it("main changes the packages to install while the branches are judged: they are installed, and it is judged again with them", async () => {
    const made = joint([a])
    put(made.dir, "hold-a", "")
    const child = made.startTogether("--merge", ...all(a))
    await until(() => runs(made).includes("start a"))
    made.commit(made.primary, { "pnpm-lock.yaml": "1\n" })
    rmSync(path.join(made.dir, "hold-a"))
    expect(await new Promise((resolve) => child.on("exit", resolve))).toBe(0)
    const ran = runs(made).split("\n")
    const at = ran.findIndex((line) => line.startsWith("install 1 "))
    expect(ran.slice(0, at)).toContain("start a")
    expect(ran.slice(at)).toContain("start a")
    expect(ran.join("\n")).not.toContain("WRONG")
    expect(made.landed().at(-1)).toMatch(/regenerate both trackers/)
  })

  it("a kept answer of a generator is asked for with the packages of its tree, also when main gets others on the way (T-P6-718)", async () => {
    const both: Branch = { task: A, commits: [{ "a/one": "1", "in/a": "1", "made/list": "a 1\nsum 1\n" }] }
    // Like the real one it reads what is installed once, at its first question.
    const made = joint([both], ({ primary, commit }) => {
      commit(primary, { "scripts/lib/made-record.mjs": `import { appendFileSync, existsSync, readFileSync } from "node:fs"
const lockOf = (file) => (existsSync(file) ? readFileSync(file, "utf8").trim() : "none")
export const madeAnswers = () => {
  let packages
  return () => {
    packages ??= lockOf("node_modules/.pnpm/lock.yaml")
    appendFileSync(process.env.GATE_NOTES + "/ran.txt", "asked with " + packages + " at " + lockOf("pnpm-lock.yaml") + "\\n")
  }
}
export const recorded = (maker) => maker.run
` })
    })
    put(made.dir, "hold-a", "")
    const child = made.startTogether("--merge", ...all(both))
    await until(() => runs(made).includes("start a"))
    made.commit(made.primary, { "pnpm-lock.yaml": "1\n" })
    rmSync(path.join(made.dir, "hold-a"))
    expect(await new Promise((resolve) => child.on("exit", resolve))).toBe(0)
    expect(runs(made).split("\n").filter((line) => line.startsWith("asked "))).toEqual(["asked with none at none", "asked with 1 at 1"])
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

  it("a flake in the middle of the search does not send the search the wrong way", () => {
    const three = [1, 2, 3].map((n): Branch => ({ task: `T-P0-1${n}`, commits: [n === 3 ? { "shared/bad": "1" } : { [`shared/f${n}`]: "1" }] }))
    const made = joint(three)
    put(made.dir, "red-at-shared", "3") // the first of the smaller trees
    const { out } = land(made, ...three)
    expect(out).toContain("OUT T-P0-13: shared")
    expect(out).not.toMatch(/OUT T-P0-1[12]/)
    expect(made.landed().at(-1)).toBe(trackers("T-P0-11", "T-P0-12"))
  })

  it("the first part of the front suite was red: the search does not ask for the whole of it", () => {
    const made = joint([{ task: A, commits: [{ "front/a": "1", "first/bad": "1" }] }, { task: B, commits: [{ "front/b": "1" }] }])
    put(made.dir, "first-is-enough", "")
    const { out } = made.together(...all(a, b))
    expect(out).toContain(`OUT ${A}: front-suite`)
    expect(started(made.ran())).not.toContain("whole")
  })

  it("a file outside the touches of its own task takes a branch out, also when it is inside those of another one here", () => {
    const wide: Branch = { ...a, touches: "a/, b/" }
    const narrow: Branch = { ...b, commits: [{ "a/other": "1", "b/one": "1" }], touches: "b/" }
    const made = joint([wide, narrow])
    const { status, out } = land(made, wide, narrow)
    expect(out).toContain(`OUT ${B}: ${B}: 1 path(s) outside its touches on main: a/other`)
    expect(made.landed().at(-1)).toBe(trackers(A))
    expect(status).toBe(1)
  })

  it.each([
    [`test(front): ${D} a row`, true],
    [`${B}, ${D}: both`, true],
    [`${B}: the rows of ${D} stay`, false],
    [`fix: as ${D} says`, false],
  ])("whose commit is it: %s", (subject, foreign) => {
    const made = joint([b])
    const own = path.join(made.dir, "own")
    git(made.primary, "worktree", "add", "-q", own, branchOf(B))
    made.commit(own, { "b/two": "1" })
    git(own, "commit", "-q", "--amend", "-m", subject, "-m", "Co-Authored-By: A <a@example.invalid>")
    const { out } = made.together(...all(b))
    if (foreign) expect(out).toContain(`OUT ${B}: it holds commits of ${D} (no task file) too`)
    else expect(out).toContain("GREEN together")
  })

  it("of many lines that moved the first are printed, and all are in the file it names", () => {
    const many: Branch = { task: A, commits: [Object.fromEntries(Array.from({ length: 25 }, (_, n) => [`in/f${n + 10}`, "1"]))] }
    const { out } = land(joint([many]), many)
    const file = /… and 6 more: read them all in (\S+)/.exec(out)?.[1]
    expect(readFileSync(file!, "utf8").split("\n").filter((line) => line.startsWith("  +"))).toHaveLength(25)
  })

  it("the worktree is installed for an older main: the packages of now are installed before anything runs (T-P6-738)", () => {
    const made = joint([a])
    made.commit(made.primary, { "pnpm-lock.yaml": "1\n" })
    expect(land(made, a).status).toBe(0)
    const ran = made.ran()
    expect(ran[0]).toMatch(/^install 1 /)
    expect(ran.filter((line) => /^(install|WRONG)/.test(line))).toHaveLength(1)
  })

  it("what is asked after the landing cannot run: the landing is reported all the same, with the way back and who went out", async () => {
    const [one, two, three]: Branch[] = [{ task: "T-P0-02", commits: [{ "a/bad": "1" }] }, { task: "T-P0-03", commits: [{ "b/bad": "1" }] }, { task: "T-P0-04", commits: [{ "q/x": "1" }] }]
    const made = joint([one!, two!, three!])
    const [notes, hold] = [path.join(made.dir, "ran.txt"), (name: string) => path.join(made.dir, `hold-${name}`)]
    writeFileSync(hold("b"), "")
    const child = spawn("node", ["scripts/gate-together.mjs", "--merge", ...[one, two, three].map((branch) => branchOf(branch!.task))], { cwd: made.joint, env: { ...process.env, GATE_NOTES: made.dir } })
    let out = ""
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (data: Buffer) => (out += data.toString()))
    const ended = new Promise((resolve) => child.on("close", resolve))
    const lines = () => (existsSync(notes) ? readFileSync(notes, "utf8").trim().split("\n") : [])
    const count = (line: string) => lines().filter((each) => each === line).length
    /** Each check is held in its next run before the other one goes on, so that every step is seen. */
    const pass = async (from: string, to: string, times: number) => {
      writeFileSync(hold(to), "")
      rmSync(hold(from))
      await until(() => count(`start ${to}`) === times)
    }
    await until(() => count("end a") === 1 && count("start b") === 1)
    await pass("b", "a", 2) // a is asked again
    await pass("a", "b", 2) // and b
    await pass("b", "a", 3) // both are out, the third has landed, and a is asked on main
    expect(made.landed().at(-1)).toBe(trackers("T-P0-04"))
    writeFileSync(path.join(made.joint, "stray"), "an edit that the next question refuses\n")
    rmSync(hold("a"))
    const code = await ended
    expect(out).toContain("T-P0-04  git revert --no-edit ")
    expect(out).toMatch(/OUT {2}T-P0-02[^]*OUT {2}T-P0-03/)
    expect(code, "3 says that nothing landed").toBe(1)
  })
})
