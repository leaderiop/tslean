import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { processStart, QUICK_MEMORY } from "../scripts/lib/check-slots.mjs"
import { DONE, git, started, until, world, type World } from "./support/gate-world.ts"
import { runCommand } from "./support/run-command.mjs"

/** T-P6-733: a gate stood still for the 42 to 62 s of its quick checks. */
describe("the long checks begin beside the quick ones", { timeout: 200_000 }, () => {
  const has = ({ work }: World, name: string): boolean => existsSync(path.join(git(work, "rev-parse", "--absolute-git-dir"), `tsl-gate/${name}.json`))

  it("a suite begins while a quick check runs, and what judges the records waits for both", () => {
    const { gate, ran, after } = world({ "a/x": "1", "last/x": "1" })
    after("slow-quick", "end a")
    const { status, out } = gate()
    expect(status, out).toBe(0)
    const lines = ran()
    expect(lines.indexOf("start a")).toBeLessThan(lines.indexOf("end slow-quick"))
    expect(lines.indexOf("start judges")).toBeGreaterThan(lines.indexOf("end slow-quick"))
  })

  it("the queue knows of the quick checks while they run, and no longer", async () => {
    const { dir, start } = world({ "a/x": "1" })
    writeFileSync(path.join(dir, "hold-slow-quick"), "")
    writeFileSync(path.join(dir, "hold-a"), "")
    // A note goes away with its folder in two steps: one that has lost its file already is none, as for the queue.
    const read = (name: string): { mayTake: number; groups: number[]; pid: number }[] => {
      try {
        return [JSON.parse(readFileSync(path.join(dir, "slots", name, "owner.json"), "utf8"))]
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return []
        throw error
      }
    }
    const notes = () => (existsSync(path.join(dir, "slots")) ? readdirSync(path.join(dir, "slots")) : []).filter((name) => name.startsWith("beside-")).flatMap(read)
    const child = start()
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await until(() => notes()[0]?.groups.length === 1)
    expect(notes()).toEqual([expect.objectContaining({ mayTake: QUICK_MEMORY, pid: child.pid })])
    rmSync(path.join(dir, "hold-slow-quick"))
    await until(() => notes().length === 0) // a suite still runs
    expect(child.exitCode).toBeNull()
    rmSync(path.join(dir, "hold-a"))
    expect(await ended).toBe(0)
  })

  it("a gate that cannot write that note says so once and goes on", async () => {
    const { dir, gate } = world({ "a/x": "1" })
    writeFileSync(path.join(dir, "slots"), "a file at the place of the folder")
    const never = gate()
    expect(never.status, never.out).toBe(0)
    expect(never.out.match(/the queue does not know what memory the quick checks may take: /g)).toHaveLength(1)
    // The folder goes away while the checks run.
    const other = world({ "a/x": "1" })
    for (const file of ["hold-slow-quick", "hold-a"]) writeFileSync(path.join(other.dir, file), "")
    const child = other.start()
    const ended = new Promise((resolve) => child.on("exit", resolve))
    const slots = path.join(other.dir, "slots")
    await until(() => existsSync(slots) && readdirSync(slots).some((name) => name.startsWith("beside-")))
    await until(() => other.soFar().includes("start slow-quick"))
    renameSync(slots, `${slots}-gone`) // in one step: the gate writes into it meanwhile
    for (const file of ["hold-slow-quick", "hold-a"]) rmSync(path.join(other.dir, file))
    expect(await ended).toBe(0)
  })

  it("the build of Lean begins beside the quick checks, and no suite before it is green", () => {
    const made = world({ "a/x": "1", "lean/x": "1" })
    const { dir, gate, ran, after } = made
    after("slow-quick", "end lean-build")
    writeFileSync(path.join(dir, "red-lean-build"), "")
    expect(gate().status).toBe(1)
    const red = ran()
    expect(red.indexOf("end lean-build")).toBeLessThan(red.indexOf("end slow-quick"))
    expect(started(red)).not.toContain("a")
    rmSync(path.join(dir, "red-lean-build"))
    expect(gate().status).toBe(0)
    const lines = ran()
    expect(lines.indexOf("start a")).toBeGreaterThan(lines.indexOf("end lean-build"))
  })

})

describe("the two stages of a round (T-P6-832)", { timeout: 200_000 }, () => {
  const has = ({ work }: World, name: string): boolean => existsSync(path.join(git(work, "rev-parse", "--absolute-git-dir"), `tsl-gate/${name}.json`))

  it("a red check of the first stage, one about the plan or a longer one, lets the others of it run to their end, and no dear one begins; the next gate runs the red one and the dear one", () => {
    for (const name of ["plan", "a"]) {
      const made = world({ "a/x": "1", "b/x": "1", "leads/x": "1" })
      const { dir, gate, ran, after } = made
      writeFileSync(path.join(dir, `red-${name}`), "")
      after("leads", `end ${name}`)
      after("b", `end ${name}`)
      const { status, out } = gate()
      expect(status, out).toBe(1)
      expect(out).toMatch(/^gate: second stage, when all others are green: long$/m)
      const lines = ran()
      expect(lines, name).toEqual(expect.arrayContaining(["end slow-quick", "end plan", "end a", "end b", "end leads"]))
      expect(started(lines), name).not.toContain("long")
      expect(["leads", "b"].map((each) => has(made, each))).toEqual([true, true])
      rmSync(path.join(dir, `red-${name}`))
      expect(gate().status).toBe(0)
      expect(started(ran()).sort(), name).toEqual([name, "long"].sort())
    }
  })

  it("a red quick check ends the long ones with one result for the whole, also one that has not begun, and says so at once; the quick ones, a short one and the first part of a suite go on (T-P6-856)", () => {
    const made = world({ "b/x": "1", "front/stages/x": "1", "late/x": "1", "leads/x": "1", "quick/x": "1" })
    const { dir, gate, ran, after } = made
    for (const file of ["red-slow-quick", "slow", "hold-leads"]) writeFileSync(path.join(dir, file), "")
    after("slow-quick", "start leads")
    for (const name of ["quick-of-4", "b", "cheap-whole"]) after(name, "end slow-quick")
    const { status, out } = gate()
    expect(status, out).toBe(1)
    expect(out).toMatch(/^gate: slow-quick is red, so this round does not land\. It ends (?=.*leads).*, or does not begin it: /m)
    expect(out).toMatch(/^gate: ENDED {2}leads {2}\d+ s: slow-quick is red$/m)
    const lines = ran()
    expect(lines).toEqual(expect.arrayContaining(["end slow-quick", "end plan", "end quick-of-4", "end b", "end cheap-whole"]))
    expect(lines).not.toContain("end leads")
    expect(started(lines)).not.toContain("long")
    expect(["leads", "b", "front-first", "quick-of-4"].map((name) => has(made, name))).toEqual([false, true, true, true])
    for (const file of ["red-slow-quick", "slow", "hold-leads"]) rmSync(path.join(dir, file))
    const next = gate()
    expect(next.status, next.out).toBe(0)
    expect(started(ran())).toEqual(expect.arrayContaining(["slow-quick", "leads", "long"]))
  })

  it("a long one that is red already is not named as ended by a red quick check after it (T-P6-856)", () => {
    const { dir, gate, after, kept } = world({ "leads/x": "1" })
    for (const name of ["leads", "slow-quick"]) writeFileSync(path.join(dir, `red-${name}`), "")
    // Red for the gate, and not only at the last line of its command: a loaded machine can show the gate the end of the other one first.
    after("slow-quick", [kept("leads")[0], '"ok":false'])
    const { status, out } = gate()
    expect(status, out).toBe(1)
    expect(out.match(/^gate: RED {2}[\w-]+/gm)).toEqual(["gate: RED  leads", "gate: RED  slow-quick"])
    expect(out).not.toContain("It ends")
  })

  it("with the build of Lean still running, a red quick check leaves the long ones with one result unbegun (T-P6-856)", () => {
    const { dir, gate, ran, after, kept } = world({ "a/x": "1", "lean/x": "1", "leads/x": "1" })
    writeFileSync(path.join(dir, "red-slow-quick"), "")
    after("lean-build", [kept("slow-quick")[0], '"ok":false'])
    const { status, out } = gate()
    expect(status, out).toBe(1)
    const lines = ran()
    expect(lines).toContain("end a")
    expect(started(lines)).not.toContain("leads")
  })

  it("with room on the processor the dear ones begin when all of the first stage has begun; a red one ends them with all that they started, and they leave no record", () => {
    const made = world({ "b/x": "1", "leads/x": "1" })
    const { dir, gate, ran, after } = made
    for (const file of ["ahead", "red-leads", "slow", "hold-long"]) writeFileSync(path.join(dir, file), "")
    after("leads", "start long")
    const { status, out } = gate()
    expect(status, out).toBe(1)
    expect(out).toMatch(/the second stage begins before the end of the first one: \d+ % of the processor has nothing to do, and only .*leads.* still run/)
    expect(out).toMatch(/^gate: ENDED {2}long {2}\d+ s: a check of the first stage is not green$/m)
    expect(out).not.toMatch(/RED {2}long /)
    expect(["b", "long"].map((name) => has(made, name))).toEqual([true, false])
    for (const file of ["red-leads", "slow", "hold-long", "after-leads"]) rmSync(path.join(dir, file))
    const lines = ran()
    expect(lines).not.toContain("end long")
    const next = gate()
    expect(next.status, next.out).toBe(0)
    const again = ran()
    expect(started(again).sort()).toEqual(["leads", "long"])
    expect([...lines, ...again], "the child of the ended check lived on").not.toContain("child of long")
  })

  it("the dear part of a suite waits for its first stage also when there is room, and other dear ones do not", () => {
    const { dir, gate, ran, after } = world({ "front/stages/x": "1", "leads/x": "1" })
    writeFileSync(path.join(dir, "ahead"), "")
    after("cheap-whole", "start long")
    const { status, out } = gate()
    expect(status, out).toBe(0)
    const lines = ran()
    expect(lines.indexOf("start long")).toBeLessThan(lines.indexOf("end cheap-whole"))
    expect(lines.indexOf("start whole")).toBeGreaterThan(lines.indexOf("end cheap-whole"))
  })

  it("a task that another landing place judges since before: the first stage runs, the second one is refused; a gate that has ended, another task and a worktree that is no place hold nobody", () => {
    const { dir, primary, work, gate, ran } = world({ "leads/x": "1" })
    const other = path.join(dir, "other")
    git(primary, "worktree", "add", "-q", "-b", "tsl/together-2", other)
    const round = path.join(git(other, "rev-parse", "--absolute-git-dir"), "tsl-gate/round.json")
    mkdirSync(path.dirname(round))
    const note = (values: object) => writeFileSync(round, JSON.stringify({ tasks: ["T-P0-07", "T-P0-01"], pid: process.pid, started: processStart(process.pid), since: 1, ...values }))
    const again = (values: object) => {
      note(values)
      rmSync(path.join(git(work, "rev-parse", "--absolute-git-dir"), "tsl-gate"), { recursive: true, force: true })
      ran()
      const { status, out } = gate("--task", "T-P0-01")
      return { status, out, long: started(ran()).includes("long") }
    }
    expect(again({}), "the worktree of an author").toMatchObject({ status: 0, long: true })
    git(work, "branch", "-m", "tsl/together-1")
    const refused = again({})
    expect(refused).toMatchObject({ status: 3, long: false, out: expect.stringContaining(`REFUSED: the first stage is green, and the second one does not begin: T-P0-01 is judged in ${other} too`) })
    expect(refused.out).toContain("green  leads")
    expect(again({ tasks: ["T-P0-07"] }), "another task").toMatchObject({ status: 0, long: true })
    expect(again({ started: "another process" }), "that gate has ended").toMatchObject({ status: 0, long: true })
    expect(again({ since: Date.now() + 3_600_000 }), "it began later, and is told itself").toMatchObject({ status: 0, long: true })
  })
})

describe("a test file of two checks runs in one of them (T-P6-885)", { timeout: 200_000 }, () => {
  const KNOWN = { "twice/x": "1", "tests/known-failures.json": "[]" }
  const row = (mark: string, file: string) => ` ${mark} |unit| packages/drt/test/${file}.test.ts (3 tests) 12ms`
  /** A gate whose suite says `lines` of its files. */
  const twice = (...lines: string[]) => {
    const made = world(KNOWN)
    const says = (...now: string[]) => writeFileSync(path.join(made.dir, "uses-drt-suite"), now.join("\n"))
    says(...lines)
    return { ...made, says }
  }

  it("the check of the scripts leaves the files of the suite to it and says which; what the suite ran or took over counts for both", () => {
    const { gate, work } = twice(row("✓", "a"), `${row("=", "b")} reused`)
    const { status, out } = gate()
    expect(status, out).toBe(0)
    expect(out).toContain("script-tests leaves 2 test file(s) to drt-suite: packages/drt/test/a.test.ts, packages/drt/test/b.test.ts")
    const record = JSON.parse(readFileSync(path.join(git(work, "rev-parse", "--absolute-git-dir"), "tsl-gate/script-tests.json"), "utf8"))
    expect(record.commands).toEqual([["node", "fake.mjs", "script-tests", "0", "twice/x", "--tests-only", "tests/c.test.ts"]])
  })

  it("a file with a known failure stays with the scripts, whose run is held against the whole list", () => {
    const { dir, gate, work } = world({ ...KNOWN, "tests/known-failures.json": '[{ "id": "packages/drt/test/a.test.ts > it fails" }]' })
    writeFileSync(path.join(dir, "uses-drt-suite"), [row("✓", "a"), row("✓", "b")].join("\n"))
    const { status, out } = gate()
    expect(status, out).toBe(0)
    expect(out).toContain("script-tests leaves 1 test file(s) to drt-suite: packages/drt/test/b.test.ts")
    const record = JSON.parse(readFileSync(path.join(git(work, "rev-parse", "--absolute-git-dir"), "tsl-gate/script-tests.json"), "utf8"))
    expect(record.commands[0]).toContain("packages/drt/test/a.test.ts")
  })

  it("a file without a result there is red by its name, also one that is red or was broken off in the log, and the suite runs again", () => {
    const { gate, ran, says } = twice(row("✓", "a"), row("❯", "b"))
    const first = gate()
    expect(first.status, first.out).toBe(1)
    expect(first.out).toContain("RED  drt-suite has no result of packages/drt/test/b.test.ts, which script-tests left to it")
    expect(first.out).not.toContain("GREEN")
    ran()
    says(row("✓", "a"), row("✓", "b"))
    const second = gate()
    expect(second.status, second.out).toBe(0)
    expect(started(ran())).toEqual(["drt-suite"])
  })

  it("checks that were made green one by one do not land while a left file has no result; the gate runs the suite again, and then they do", () => {
    const made = world({ ...KNOWN, ...DONE })
    const says = (...lines: string[]) => writeFileSync(path.join(made.dir, "uses-drt-suite"), lines.join("\n"))
    says(row("✓", "a"))
    const before = git(made.work, "rev-parse", "main")
    for (const name of ["slow-quick", "plan", "drt-suite", "script-tests"]) {
      const { status, out } = made.gate("--only", name, "--asked-by", "HEAD", "--front", "whole")
      expect(status, out).toBe(0)
      // Its green says nothing of them, and the line says so.
      expect(out.includes("script-tests leaves 2 test file(s) to drt-suite: packages/drt/test/a.test.ts, packages/drt/test/b.test.ts"), name).toBe(name === "script-tests")
    }
    const refused = made.gate("--merge")
    expect(refused.status, refused.out).not.toBe(0)
    expect(refused.out).toContain("RED  drt-suite has no result of packages/drt/test/b.test.ts, which script-tests left to it")
    expect(refused.out).toContain("a test file has no result, run the gate")
    expect(git(made.work, "rev-parse", "main")).toBe(before)
    made.ran()
    says(row("✓", "a"), row("✓", "b"))
    const again = made.gate()
    expect(again.status, again.out).toBe(0)
    expect(started(made.ran())).toEqual(["drt-suite"])
    const merged = made.gate("--merge")
    expect(merged.status, merged.out).toBe(0)
    expect(git(made.work, "rev-parse", "main")).not.toBe(before)
  })

  it("a red suite makes the gate red, and a whole run that counts from before has a result of each file", () => {
    const { dir, gate } = twice("heavy: REUSED npx vitest run packages/drt → exit 0. Nothing was run; --fresh runs it.")
    writeFileSync(path.join(dir, "red-drt-suite"), "")
    expect(gate().status).toBe(1)
    rmSync(path.join(dir, "red-drt-suite"))
    const { status, out } = gate()
    expect(status, out).toBe(0)
  })
})

describe("the build of Lean in the worktree of a gate (T-P6-885)", { timeout: 200_000 }, () => {
  it("one that is not made from its sources is made so before the first check, also where `lean-build` is kept green; one that is whole builds nothing", () => {
    const { dir, gate, ran, work, commit } = world({ "a/x": "1" })
    const old = () => writeFileSync(path.join(dir, "old-build"), "A.Tests.One\n")
    const asked = () => existsSync(path.join(dir, "asked-lean"))
    // `lean-build` runs here, and it ends with the same step: nobody asks.
    old()
    const first = gate()
    expect(first.status, first.out).toBe(0)
    expect(started(ran())).toContain("lean-build")
    expect([asked(), first.out.includes("whole-build")]).toEqual([false, false])
    // As on 2027-01-02: its green is kept, and the folder has a hole.
    commit(work, { "a/x": "2" })
    const second = gate()
    expect(second.status, second.out).toBe(0)
    expect(second.out).toContain("kept   lean-build (green)")
    expect(second.out).toContain("the build of Lean in this worktree is not made from its sources, or not whole: A.Tests.One. It is made so now, before the first check")
    expect(second.out).toMatch(/gate: green {2}whole-build {2}/)
    expect(second.out.search(/gate: green {2}whole-build /)).toBe(second.out.search(/gate: green {2}/))
    expect(started(ran())).toContain("a")
    rmSync(path.join(dir, "asked-lean"))
    commit(work, { "a/x": "3" })
    const third = gate()
    expect(third.status, third.out).toBe(0)
    expect([asked(), third.out.includes("whole-build")]).toEqual([true, false])
  })

  it("when it cannot be built the gate is red with the words of Lake, and no check begins", () => {
    const { dir, gate, ran } = world({ "b/x": "1" })
    writeFileSync(path.join(dir, "old-build"), "A.Base\n")
    writeFileSync(path.join(dir, "red-whole-build"), "")
    const { status, out } = gate()
    expect(status, out).toBe(1)
    expect(out).toMatch(/gate: RED {2}whole-build {2}/)
    expect(out).toContain("error: lean/A/Base.lean:1:5: Type mismatch")
    expect(started(ran())).toEqual([])
  })

  it("the last lines name the files that ran without a key, and a gate that ran nothing has none", () => {
    const { dir, gate } = world({ "twice/x": "1", "tests/known-failures.json": "[]" })
    const row = (file: string) => ` ✓ |unit| packages/drt/test/${file}.test.ts (3 tests) 2000ms alone, 90 MiB, no key: read a build of Lean that is not made from the sources (A.Tests.One)`
    writeFileSync(path.join(dir, "uses-drt-suite"), ["a", "b", "c", "d", "e", "f"].map(row).join("\n"))
    const { status, out } = gate()
    expect(status, out).toBe(0)
    expect(out).toContain("gate: without a key: 6 test file(s) that ran, 12 s; ")
    expect(out).toContain("gate: KEYS LOST: 6 test files could have a key and have none, 12 s: ")
    expect(gate().out).not.toContain("without a key")
  })
})

describe("the red files of the long checks (T-P6-885)", { timeout: 200_000 }, () => {
  it("a long check that is red notes its files for the first stages of later rounds, a short one does not, nor does one that is green", () => {
    const { dir, gate, work } = world({ "twice/x": "1", "tests/known-failures.json": "[]" })
    const history = path.join(git(work, "rev-parse", "--path-format=absolute", "--git-common-dir"), "tsl-red-before.jsonl")
    const row = (mark: string, file: string) => ` ${mark} |unit| packages/drt/test/${file}.test.ts (3 tests) 12ms`
    writeFileSync(path.join(dir, "uses-script-tests"), row("❯", "short"))
    writeFileSync(path.join(dir, "red-script-tests"), "")
    expect(gate().status).toBe(1)
    expect(existsSync(history)).toBe(false)
    rmSync(path.join(dir, "red-script-tests"))
    writeFileSync(path.join(dir, "uses-drt-suite"), [row("✓", "a"), row("❯", "b")].join("\n"))
    writeFileSync(path.join(dir, "red-drt-suite"), "")
    expect(gate().status).toBe(1)
    const lines = readFileSync(history, "utf8").trim().split("\n").map((line) => JSON.parse(line))
    expect(lines).toEqual([{ file: "packages/drt/test/b.test.ts", check: "drt-suite", commit: git(work, "rev-parse", "HEAD"), at: expect.any(Number) }])
    rmSync(path.join(dir, "red-drt-suite"))
    gate()
    expect(readFileSync(history, "utf8").trim().split("\n")).toHaveLength(1)
  })
})

describe("a round on the head of the other landing place (T-P6-841)", { timeout: 200_000 }, () => {
  const standing = () => {
    const made = world({ "a/x": "1", ...DONE })
    const { dir, primary, work, commit, gate } = made
    const other = path.join(dir, "other")
    git(primary, "worktree", "add", "-q", "-b", "tsl/together-2", other)
    const base = commit(other, { "b/x": "1" })
    git(work, "branch", "-m", "tsl/together-1")
    git(work, "rebase", "-q", "tsl/together-2")
    const recordsOf = (root: string) => path.join(git(root, "rev-parse", "--absolute-git-dir"), "tsl-gate")
    mkdirSync(recordsOf(other), { recursive: true })
    const note = (values: object, root = other) => writeFileSync(path.join(recordsOf(root), "round.json"), JSON.stringify({ tasks: ["T-P0-07"], commit: base, ok: null, pid: process.pid, started: processStart(process.pid), since: 1, ...values }))
    const read = (name: string) => JSON.parse(readFileSync(path.join(recordsOf(work), `${name}.json`), "utf8"))
    return { ...made, other, base, recordsOf, note, read, above: (commit: string) => gate("--task", "T-P0-01", "--above", commit) }
  }

  it("the touches count from that commit, every other check judges the whole change, and the round says what came out of it", () => {
    const { work, base, note, read, above, ran } = standing()
    note({})
    const { status, out } = above(base.slice(0, 9))
    expect(status, out).toBe(0)
    expect(out).toContain("give the gate once more without --above")
    expect(read("plan").commands).toEqual([["node", "fake.mjs", "plan", "0", "T-P0-01", "--above", base]])
    expect(started(ran()), "the files of the other place are judged too").toEqual(expect.arrayContaining(["a", "b"]))
    expect(read("round")).toMatchObject({ tasks: ["T-P0-01"], commit: git(work, "rev-parse", "HEAD"), ok: true })
  })

  it("a round that is green and has ended is a base; a red one, one that was broken off, one on another commit and a worktree that is no place are none", () => {
    const { dir, other, work, base, recordsOf, note, above, ran, read } = standing()
    const no = { status: 3, out: expect.stringContaining("no other landing place judges it now or has found it green, and it is not on main") }
    for (const values of [{ ok: false }, { started: "another process" }, { commit: git(work, "rev-parse", "main") }]) {
      note(values)
      expect(above(base), JSON.stringify(values)).toMatchObject(no)
    }
    note({})
    git(other, "branch", "-m", "tsl/T-P0-07-x")
    expect(above(base), "the worktree of an author").toMatchObject(no)
    git(other, "branch", "-m", "tsl/together-2")
    const own = git(work, "rev-parse", "HEAD")
    expect(above(own), "a commit of its own, which would hide what it changes").toMatchObject(no)
    mkdirSync(recordsOf(work), { recursive: true })
    note({ commit: own, ok: true }, work)
    expect(above(own), "and its own round was green there").toMatchObject(no)
    expect(above("no-commit")).toMatchObject({ status: 3, out: expect.stringContaining("there is no such commit") })
    const beside = git(other, "commit-tree", "-p", base, "-m", "beside", "HEAD^{tree}")
    note({ commit: beside })
    expect(above(beside)).toMatchObject({ status: 3, out: expect.stringContaining("this round does not stand on it") })
    expect(ran(), "nothing ran").toEqual([])
    note({ ok: true, started: "another process" })
    writeFileSync(path.join(dir, "red-a"), "")
    expect(above(base).status).toBe(1)
    expect(read("round")).toMatchObject({ ok: false })
  })

  it("a round that was green stays a base while its place asks again on another commit, as it does before the merge (T-P6-856)", () => {
    const { other, base, note, recordsOf, above } = standing()
    note({ ok: true })
    const read = (): unknown => JSON.parse(readFileSync(path.join(recordsOf(other), "round.json"), "utf8"))
    git(other, "commit", "-q", "--allow-empty", "-m", "moved")
    const places = path.join(process.cwd(), "scripts/lib/gate-places.mjs")
    const noted = (ok: boolean | null): void => void runCommand(process.execPath, ["-e", `import(${JSON.stringify(places)}).then(({ noteRound }) => noteRound(${JSON.stringify(other)}, ["T-P0-07"], ${ok}))`])
    const moved = git(other, "rev-parse", "HEAD")
    for (const ok of [null, false]) {
      noted(ok)
      expect(read()).toMatchObject({ commit: moved, ok, green: base })
    }
    const { status, out } = above(base)
    expect(status, out).toBe(0)
    // The next green one takes its place.
    noted(true)
    noted(null)
    expect(read()).toMatchObject({ green: moved })
    noted(false) // red on that same commit
    expect(read()).not.toHaveProperty("green")
  })

  it("the merge counts from main: the plan is asked once more when the other round has landed, and nothing else", () => {
    const { primary, base, note, above, gate, ran } = standing()
    note({ ok: true })
    expect(above(base).status).toBe(0)
    git(primary, "merge", "-q", "--ff-only", "tsl/together-2")
    expect(gate("--task", "T-P0-01", "--merge", "--above", base).status, "the merge knows no base").toBe(2)
    expect(gate("--task", "T-P0-01", "--merge")).toMatchObject({ status: 3, out: expect.stringContaining("missing plan: its command is another one now") })
    ran()
    const again = gate("--task", "T-P0-01")
    expect(again.status, again.out).toBe(0)
    expect(started(ran())).toEqual(["plan"])
    const merged = gate("--task", "T-P0-01", "--merge")
    expect(merged.status, merged.out).toBe(0)
  })

  it("the other round was changed before the merge: main has gained its files, so nobody counts above the old head, and what they can affect runs again", () => {
    const { primary, base, note, above, gate, commit, ran, other, work } = standing()
    note({ ok: true })
    expect(above(base).status).toBe(0)
    git(other, "reset", "-q", "--hard", "main")
    commit(other, { "b/x": "2" })
    git(primary, "merge", "-q", "--ff-only", "tsl/together-2")
    ran()
    expect(above(base)).toMatchObject({ status: 3, out: expect.stringContaining("put the round on the head that the other place has now, or on main") })
    git(work, "rebase", "-q", "--onto", "main", base)
    const again = gate("--task", "T-P0-01")
    expect(again.status, again.out).toBe(0)
    expect(started(ran())).toContain("plan")
  })
})

describe("the check that leads (T-P6-794)", { timeout: 200_000 }, () => {
  const files = { "leads/x": "1", "a/x": "1" }

  it("nobody has prepared it: it goes first, the other long checks wait for it, and the short ones do not; when it is red they do not begin", () => {
    const { dir, gate, ran, after } = world(files)
    after("leads", "end a")
    writeFileSync(path.join(dir, "red-leads"), "")
    const red = gate()
    expect(red.status, red.out).toBe(1)
    expect(started(ran())).not.toContain("long")
    rmSync(path.join(dir, "red-leads"))
    const { status, out } = gate()
    expect(status, out).toBe(0)
    expect(out).toContain("leads runs in the first stage, since nobody has prepared it for this tree (node scripts/gate.mjs --prepare)")
    const lines = ran()
    expect(lines.indexOf("start long")).toBeGreaterThan(lines.indexOf("end leads"))
  })

  it.each([["compile Lean", "compiles"], ["make files", "makes"]])("two that %s, a short one and one that waits for the lead, still go one after the other", async (_, what) => {
    const { dir, start, soFar } = world({ [`leads/${what}/x`]: "1" })
    for (const file of ["ahead", `hold-${what}-for-60`]) writeFileSync(path.join(dir, file), "")
    const child = start()
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await until(() => soFar().includes("end long")) // the second stage has begun
    await until(() => soFar().includes(`start ${what}-for-60`)) // on a full machine it can begin after that
    expect(soFar()).not.toContain(`start ${what}-for-130`)
    rmSync(path.join(dir, `hold-${what}-for-60`))
    expect(await ended).toBe(0)
    const lines = soFar()
    expect(lines).toContain(`end ${what}-for-60`)
    expect(lines.indexOf(`start ${what}-for-130`)).toBeGreaterThan(lines.indexOf(`end ${what}-for-60`))
  })

  it("`--prepare` runs it alone, and the gate of another worktree takes the result, also when the plan has changed since, and lands with it", () => {
    const made = world({ ...files, ...DONE })
    const { dir, primary, work, gate, ran, commit } = made
    const other = path.join(dir, "other")
    git(primary, "worktree", "add", "-q", "--detach", other, git(work, "rev-parse", "HEAD"))
    const prepare = () => runCommand("node", ["scripts/gate.mjs", "--prepare"], { cwd: other, env: { ...process.env, GATE_NOTES: dir, TSL_SLOT_DIR: path.join(dir, "slots") } })
    const first = prepare()
    expect(first.code, first.stdout + first.stderr).toBe(0)
    expect(started(ran())).toEqual(["lean-build", "leads"])
    expect(prepare().stdout).toContain("kept   leads (green), prepared before")
    expect(ran()).toEqual([])
    commit(work, { ".plan/note.md": "1" })
    const judged = gate()
    expect(judged.status, judged.out).toBe(0)
    expect(judged.out).toMatch(/TAKEN {2}leads \(green\), prepared at [0-9a-f]{9} in .*\/other/)
    expect(judged.out).toContain("kept   leads (green)")
    expect(judged.out).not.toContain("nobody has prepared")
    expect(started(ran())).not.toContain("leads")
    const landed = gate("--merge")
    expect(landed.status, landed.out).toBe(0)
  })

  it("a result of another tree, of other packages or a red one is not taken", () => {
    const { dir, work, gate, ran, commit } = world(files)
    const lock = path.join(work, "node_modules/.pnpm/lock.yaml")
    writeFileSync(path.join(dir, "red-leads"), "")
    expect(gate("--prepare").status).toBe(1)
    rmSync(path.join(dir, "red-leads"))
    expect(gate("--prepare").status).toBe(0)
    // This worktree has the result as its own too: only what every worktree has is asked here.
    const forget = () => rmSync(path.join(git(work, "rev-parse", "--absolute-git-dir"), "tsl-gate"), { recursive: true, force: true })
    forget()
    ran()
    expect(gate("--list").out).toContain("the gate takes leads as prepared, green")
    mkdirSync(path.dirname(lock), { recursive: true })
    writeFileSync(lock, "other packages")
    expect(gate("--list").out, "other packages").not.toContain("as prepared")
    rmSync(lock)
    commit(work, { "shared/other": "1" })
    expect(gate("--list").out, "another tree").not.toContain("as prepared")
    expect(gate().status).toBe(0)
    expect(started(ran())).toContain("leads")
  })
})

it("an early red of what judges the records ends no other check: they keep their results, the gate stays red, and after the repair only what the repair touches runs again (T-P6-794)", () => {
  const { dir, work, gate, ran, after, commit } = world({ "a/x": "1", "b/x": "1", "last/x": "1", ...DONE })
  for (const file of ["quick-a", "red-early"]) writeFileSync(path.join(dir, file), "")
  after("b", "end early")
  const { status, out } = gate()
  expect(status, out).toBe(1)
  expect(out).toContain("RED  judges, asked early: the gate is red at its end, and the other checks go on and keep their results")
  const lines = ran()
  expect(lines).toContain("end b")
  // It names every record that is wrong; it is green here, and the gate is red all the same.
  expect(lines.indexOf("start judges")).toBeGreaterThan(lines.indexOf("end b"))
  expect(gate("--list").out).toMatch(/^red +judges/m)
  expect(gate("--merge").out).toContain("red judges")
  rmSync(path.join(dir, "red-early"))
  ran()
  commit(work, { "last/x": "the row" })
  const next = gate()
  expect(next.status, next.out).toBe(0)
  expect(started(ran()).filter((name) => !name.startsWith("early"))).toEqual(expect.not.arrayContaining(["a", "b"]))
}, 200_000)
