import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { timeOfFiles } from "../scripts/lib/file-time.mjs"
import { describeUse } from "../scripts/lib/memory-scope.mjs"
import { DONE, git, started, until, world } from "./support/gate-world.ts"
import { runCommand } from "./support/run-command.mjs"

/** The runner of the gate before a merge, on fake checks in repositories of their own (T-P6-385). Not this repository: so these files have a record (T-P6-493). */

describe("node scripts/gate.mjs (T-P6-385)", { timeout: 120_000 }, () => {
  it("runs the quick checks and the build of Lean, then the others side by side, and keeps what it judged", () => {
    const { dir, gate, ran, after } = world({ "a/x": "1", "b/x": "1" })
    writeFileSync(path.join(dir, "slow"), "")
    after("a", "start b", "child of a")
    after("b", "start a")
    const first = gate()
    expect(first.out).toMatch(/green {2}lean-build {2}\d+ s, [1-9]\d* s of processor time\n/)
    expect(first.out).toMatch(/GREEN: 5 checks on tree [0-9a-f]{9}/)
    expect(first.status).toBe(0)
    const lines = ran()
    expect(lines).toContain("child of a")
    expect(started(lines).slice(0, 3).sort()).toEqual(["lean-build", "plan", "slow-quick"])
    const at = (line: string): number => lines.indexOf(line)
    expect(Math.min(at("start a"), at("start b"))).toBeGreaterThan(at("end lean-build"))
    expect(Math.max(at("start a"), at("start b"))).toBeLessThan(Math.min(at("end a"), at("end b")))
    expect(gate().status).toBe(0)
    expect(ran()).toEqual([])
  })

  it("starts the two longest of the quick checks at once, and beside them the others, the short ones first (T-P6-645, T-P6-703)", () => {
    const { gate, ran, after } = world({ "quick/x": "1" })
    after("plan", "start slow-quick", "start quick-of-4")
    after("slow-quick", "end quick-of-3")
    after("quick-of-4", "end quick-of-3")
    expect(gate().status).toBe(0)
    const lines = ran()
    expect(started(lines).slice(0, 3).sort()).toEqual(["plan", "quick-of-4", "slow-quick"])
    expect(started(lines).slice(3, 5)).toEqual(["quick-of-2", "quick-of-3"])
  })

  it("runs the checks that compile Lean one after the other, the longest first, and the others beside them (T-P6-499)", () => {
    const { gate, ran, after } = world({ "lean/Tests/x": "1" })
    after("compiles-3", "start asks-lean")
    after("asks-lean", "start compiles-3")
    expect(gate().status).toBe(0)
    const lines = ran()
    expect(lines.filter((line) => line.includes("compiles"))).toEqual([3, 2, 1].flatMap((n) => [`start compiles-${n}`, `end compiles-${n}`]))
    expect(lines.indexOf("start asks-lean")).toBeLessThan(lines.indexOf("end compiles-3"))
  })

  it("a check that makes committed files for minutes begins with the first of the others, though it is the longest and they fill the places (T-P6-684)", () => {
    const { gate, after, ran } = world({ "a/x": "1", "b/x": "1", "shared/x": "1", "slow/quiet": "1" })
    for (const name of ["a", "b", "shared"]) after(name, "start late")
    expect(gate().status).toBe(0)
    const lines = ran()
    for (const name of ["a", "b", "shared"]) expect(lines.indexOf("start late")).toBeLessThan(lines.indexOf(`end ${name}`))
  })

  it("says in its own lines that a suite reused nothing and left no record, green or red, and what alone kept records from counting (T-P6-709, T-P6-737)", () => {
    const { dir, work, gate, commit } = world({ "a/x": "1", "b/x": "1" })
    writeFileSync(path.join(dir, "no-reuse-a"), "")
    expect(gate().out.match(/^gate: NO REUSE.*$/gm)).toEqual(["gate: NO REUSE a: no key can be made: why"])
    writeFileSync(path.join(dir, "red-b"), "")
    writeFileSync(path.join(dir, "no-reuse-b"), "")
    commit(work, { "b/x": "2" })
    expect(gate().out.match(/^gate: NO REUSE.*$/gm)).toEqual(["gate: NO REUSE b: no key can be made: why"])
    // Files ran again whose inputs were on record: what alone differs is said too (T-P6-737).
    for (const file of ["red-b", "no-reuse-b"]) rmSync(path.join(dir, file))
    writeFileSync(path.join(dir, "uses-b"), "test-reuse: ONLY the environment (TZ) differs: 80 files have a green record with the same inputs\ntest-reuse: 81 test files: 1 reused")
    commit(work, { "b/x": "3" })
    expect(gate().out.match(/^gate: NO REUSE.*$/gm)).toEqual(["gate: NO REUSE b: ONLY the environment (TZ) differs: 80 files have a green record with the same inputs"])
  })

  it("says in its own lines that a list by hand was shown to be wrong, however green the suite is (T-P6-849)", () => {
    const { dir, gate } = world({ "a/x": "1", "b/x": "1" })
    const line = "A LIST BY HAND IS WRONG: tests/t.test.ts is green in vitest, and red where nothing but its declared list is as it is: its output names a/x, not on the list"
    writeFileSync(path.join(dir, "uses-b"), `test-reuse: ${line}\n  + test-reuse: ${line}`)
    const { out } = gate()
    expect(out.match(/^gate: .*A LIST BY HAND.*$/gm)).toEqual([`gate: b: ${line}`])
    expect(out).toMatch(/^gate: green {2}b/m)
  })

  it("says of a check with a list on trial what that list would have kept, and runs the check all the same (T-P6-853)", () => {
    const { dir, work, gate, ran, commit } = world({ "leads/x": "1" })
    const trial = () => {
      const { out } = gate()
      expect(started(ran())).toContain("leads")
      return out.match(/^gate: TRIAL.*$/gm)
    }
    expect(trial(), "the first run").toBeNull()
    const at = git(work, "rev-parse", "HEAD").slice(0, 9)
    const line = (since: string, is: string) => [`gate: TRIAL  leads: by the list of what it reads nothing changed since ${since}, so it would have been kept green; it is ${is}`]
    commit(work, { "b/x": "2" })
    expect(trial()).toEqual(line(at, "green"))
    for (const file of ["shared/x", "leads/x"]) {
      commit(work, { [file]: "2" })
      expect(trial(), file).toBeNull()
    }
    const last = git(work, "rev-parse", "HEAD").slice(0, 9)
    writeFileSync(path.join(dir, "red-leads"), "")
    commit(work, { "b/x": "3" })
    expect(trial(), "the list would have hidden this").toEqual(line(last, "RED"))
    commit(work, { "b/x": "4" })
    expect(trial(), "after a red run there is nothing to keep").toBeNull()
  })

  it("a run without a result takes the record of a check away, and not what its list on trial would have kept: with the list it would not have begun (T-P6-853)", async () => {
    const { dir, work, gate, start, ran, commit } = world({ "leads/x": "1" })
    expect(gate().status).toBe(0)
    const at = git(work, "rev-parse", "HEAD").slice(0, 9)
    commit(work, { "b/x": "2" })
    for (const file of ["hold-leads", "slow"]) writeFileSync(path.join(dir, file), "")
    ran()
    const child = start()
    const ended = new Promise((resolve) => child.on("exit", resolve))
    const notes = path.join(dir, "ran.txt")
    await until(() => existsSync(notes) && readFileSync(notes, "utf8").includes("start leads\n"))
    child.kill("SIGTERM")
    expect(await ended).toBe(143)
    for (const file of ["hold-leads", "slow"]) rmSync(path.join(dir, file))
    commit(work, { "b/x": "3" })
    expect(gate().out).toMatch(new RegExp(`^gate: TRIAL {2}leads: .* changed since ${at}, so it would have been kept green; it is green$`, "m"))
  })

  it("says the most memory of a check beside its time, green or red, and nothing where the check does not say it (T-P6-709)", () => {
    const { dir, gate } = world({ "a/x": "1", "b/x": "1", "shared/x": "1" })
    const use = (who: string, most: number, limit: number) => `${who}: ${describeUse({ peak: most, held: 1 }, limit)}`
    // The largest of several, and not what a test only quotes.
    writeFileSync(path.join(dir, "uses-a"), [use("heavy", 2.5, 16), use("run-check", 10.75, 40), use("heavy", 9.5, 16), `  + ${use("heavy", 26, 30)}`].join("\n"))
    writeFileSync(path.join(dir, "uses-b"), use("heavy", 3, 16))
    writeFileSync(path.join(dir, "red-b"), "")
    const { out } = gate()
    expect(out).toMatch(/^gate: green {2}a {2}\d+ s, \d+ s of processor time, at most 10\.8 of 40 GiB of memory$/m)
    expect(out).toMatch(/^gate: RED {2}b {2}\d+ s, \d+ s of processor time, at most 3 of 16 GiB of memory {2}\S+b\.log$/m)
    expect(out).toMatch(/^gate: green {2}shared {2}\d+ s, \d+ s of processor time$/m)
  })

  it("runs what judges the records of the others after all of them, and not when one is red (T-P6-494)", () => {
    const { dir, gate, ran } = world({ "a/x": "1", "last/x": "1" })
    writeFileSync(path.join(dir, "red-a"), "")
    expect(gate().status).toBe(1)
    expect(started(ran())).not.toContain("judges")
    rmSync(path.join(dir, "red-a"))
    expect(gate().status).toBe(0)
    const lines = ran()
    expect(lines.indexOf("start judges")).toBeGreaterThan(lines.indexOf("end a"))
    expect(lines).toContain("end a")
  })

  it("asks what judges the records after each suite: red there, it is asked no more, it is the red check, and the other suites go on (T-P6-595, T-P6-794)", () => {
    const { dir, gate, ran, after } = world({ "q/x": "1", "last/x": "1" })
    // One suite ends, and the others that run by then end only after the answer.
    writeFileSync(path.join(dir, "red-early"), "")
    writeFileSync(path.join(dir, "quick-queued-1"), "")
    for (const name of ["queued-4", "queued-3", "free"]) after(name, "end early")
    after("queued-1", "start queued-3", "start queued-4", "start free")
    const red = gate()
    expect(red.status).toBe(1)
    expect(red.out).toMatch(/RED {2}judges, asked early: the gate is red at its end, and the other checks go on and keep their results .*judges\.log\n {4}\$ node fake\.mjs early 0 --since 0\n {4}output of early/)
    const lines = started(ran())
    expect(lines).toEqual(expect.arrayContaining(["queued-1", "queued-2", "queued-3", "queued-4", "free"]))
    expect(lines.at(-1), "every record that is wrong is named at the end").toBe("judges")
    expect(lines.filter((name) => name === "early")).toEqual(["early"])
    expect(gate("--list").out).toMatch(/red +judges:/)
    rmSync(path.join(dir, "red-early"))
    expect(gate().status).toBe(0)
    expect(started(ran()), "what was green stays").toEqual(["judges"])
  })

  it("a green early answer is no result of that check; no answer leaves it to the run at the end, and after the last suite nobody asks (T-P6-595)", () => {
    const { dir, work, gate, ran, after, commit } = world({ "q/x": "1", "last/x": "1" })
    const last = (log: string) => /--since (\S+)/.exec(readFileSync(log, "utf8"))?.[1]
    const freeEndsLast = () => after("free", ...[1, 2, 3, 4].map((n) => `end queued-${n}`))
    // The gate stops for another reason after a green answer: the check was not judged.
    writeFileSync(path.join(dir, "red-queued-4"), "")
    freeEndsLast()
    expect(gate().status).toBe(1)
    expect(started(ran())).toContain("early")
    expect(gate("--list").out).toMatch(/missing +judges:/)
    rmSync(path.join(dir, "red-queued-4"))
    commit(work, { "q/x": "3" })
    // The check itself is red: only its own run may say so. A question comes after every suite has begun, since `free` ends last (T-P6-703).
    writeFileSync(path.join(dir, "red-judges"), "")
    freeEndsLast()
    expect(gate().status).toBe(1)
    const lines = started(ran())
    expect(lines.filter((name) => name === "early").length).toBeGreaterThan(0)
    expect(lines.at(-1)).toBe("judges")
    expect(lines.at(-2)).toMatch(/^early/)
    rmSync(path.join(dir, "red-judges"))
    writeFileSync(path.join(dir, "red-early"), "3")
    commit(work, { "q/x": "2" })
    const unanswered = gate()
    const logs = [...unanswered.out.matchAll(/no early answer of judges: exit code 3 +(.*judges\.early\.log)\n/g)].map(([, log = ""]) => log)
    expect(logs.length).toBeGreaterThan(1)
    // The later question was about the same records again.
    expect(logs.map(last)).toEqual(logs.map(() => "0"))
    expect(unanswered.status).toBe(0)
    expect(started(ran()).at(-1)).toBe("judges")
    rmSync(path.join(dir, "red-early"))
    // After an answer the next question is about what came since.
    after("queued-4", "end early")
    after("free", "end early-later")
    commit(work, { "q/x": "4", "a/x": "3", "last/x": "3" })
    // The gate takes the time from the files, whose clock a run for a record leaves as it is (T-P6-675).
    const from = timeOfFiles(dir)
    expect(gate().status).toBe(0)
    const since = Number(last(logs[0] ?? ""))
    expect(since).toBeGreaterThanOrEqual(from ?? Infinity)
    expect(since).toBeLessThanOrEqual(timeOfFiles(dir) ?? 0)
    expect(started(ran()).filter((name) => name.startsWith("early")).slice(0, 2)).toEqual(["early", "early-later"])
    // One suite alone is the last one.
    commit(work, { "a/x": "2", "last/x": "2" })
    expect(gate().status).toBe(0)
    expect(started(ran()).filter((name) => name === "a" || name === "judges" || name.startsWith("early"))).toEqual(["a", "judges"])
  })

  it.each<readonly [string, string, (dir: string, work: string) => void]>([
    ["with a full folder of temporary files", "the folder of temporary files is full", (dir) => writeFileSync(path.join(dir, "fills-early"), "1")],
    ["on files that changed meanwhile", "the worktree changed while it ran", (dir) => {
      writeFileSync(path.join(dir, "red-early"), "")
      writeFileSync(path.join(dir, "edits-early"), "last/x")
    }],
  ])("a red early answer %s is none, and leaves no red record (T-P6-595)", (_, why, plant) => {
    const { dir, work, gate, ran, after } = world({ "q/x": "1", "last/x": "1" })
    writeFileSync(path.join(dir, "quick-queued-1"), "")
    for (const name of ["queued-4", "queued-3", "free"]) after(name, "end early")
    plant(dir, work)
    const { out } = gate()
    expect(out).toContain(`no early answer of judges: ${why}`)
    expect(out).not.toContain("asked early")
    expect(started(ran())).toContain("early")
    rmSync(path.join(dir, "full"), { force: true })
    git(work, "checkout", "-q", "--", ".")
    expect(gate("--list").out).toMatch(/missing +judges:/)
  })

  it("stands in the queue with three checks at a time, the two longest and the shortest, and those that need no place there do not wait behind them (T-P6-703)", () => {
    const { gate, ran, after } = world({ "q/x": "1" })
    const together = ["queued-4", "queued-3", "queued-1", "free"]
    for (const name of together) after(name, ...together.map((other) => `start ${other}`))
    expect(gate().status).toBe(0)
    const lines = ran()
    const firstEnd = lines.findIndex((line) => line.startsWith("end queued"))
    expect(lines.indexOf("start queued-3")).toBeLessThan(firstEnd)
    expect(lines.indexOf("start free")).toBeLessThan(firstEnd)
    expect(lines.indexOf("start queued-2")).toBeGreaterThan(firstEnd)
  })

  it("a red quick check is a red gate, with its output; the next call runs it again, and nothing that was green by then", () => {
    const { dir, gate, ran, after, kept } = world()
    after("plan", kept("a"), kept("slow-quick"))
    writeFileSync(path.join(dir, "red-plan"), "")
    const { status, out } = gate()
    expect(status).toBe(1)
    expect(out).toContain("output of plan")
    expect(started(ran()).sort()).toEqual(["a", "lean-build", "plan", "slow-quick"])
    for (const file of ["red-plan", "after-plan"]) rmSync(path.join(dir, file))
    expect(gate().status).toBe(0)
    expect(started(ran())).toEqual(["plan"])
  })

  it("`--only` says what it did, and nothing that ran is no green (T-P6-558)", () => {
    const { gate, ran, work, commit } = world({ "a/x": "1" })
    const only = (check: string, ...more: string[]) => gate("--only", check, "--asked-by", "HEAD", "--front", "whole", ...more)
    expect(only("a").status).toBe(0)
    expect(started(ran())).toEqual(["a"])
    expect(only("a")).toMatchObject({ status: 0, out: expect.stringContaining("kept   a (green)") })
    expect(only("b")).toMatchObject({ status: 4, out: expect.stringContaining("NOTHING RAN: none of the 1 changed path(s) asks for b") })
    expect(only("no-such-check")).toMatchObject({ status: 2, out: expect.stringMatching(/there is no check no-such-check, so nothing ran; the checks are slow-quick, plan, /) })
    // A check that the change asks for can have no command: `a` has none without this file.
    git(work, "rm", "-q", "fake.mjs")
    commit(work, {})
    expect(only("a")).toMatchObject({ status: 4, out: expect.stringContaining("NOTHING RAN: a has no command on this tree") })
    expect(ran()).toEqual([])
  })

  it("`--only` never merges: with `--merge` and the other commands it is refused, and `main` stays (T-P6-558)", () => {
    const { gate, ran, primary, work, commit } = world({ "a/x": "1" })
    commit(work, DONE)
    const main = git(primary, "rev-parse", "main")
    for (const command of ["--merge", "--list", "--wait", "--stress"]) {
      expect(gate("--only", "a", "--asked-by", "HEAD", "--front", "whole", command)).toMatchObject({ status: 2, out: expect.stringContaining("--only runs one check and lands nothing") })
    }
    expect(ran()).toEqual([])
    expect(git(primary, "rev-parse", "main")).toBe(main)
  })

  it("a red later check is red, and stays the only one to run", () => {
    const { dir, gate, ran } = world({ "a/x": "1", "b/x": "1" })
    writeFileSync(path.join(dir, "red-b"), "")
    expect(gate().status).toBe(1)
    expect(started(ran())).toEqual(expect.arrayContaining(["a", "b"]))
    expect(gate().status).toBe(1)
    expect(started(ran())).toEqual(["b"])
  })

  it("after a change only what it can affect runs again, after a rebase too", () => {
    const { primary, work, gate, ran, commit } = world({ "a/x": "1", "b/x": "1" })
    gate()
    ran()
    commit(work, { "b/x": "2" })
    expect(gate().status).toBe(0)
    expect(started(ran()).sort()).toEqual(["b", "plan", "slow-quick"])
    commit(primary, { "shared/x": "1" })
    expect(gate("--stacked")).toEqual({ status: 3, out: expect.stringContaining("main has gained 1 file(s) outside the plan (shared/x): the branches have to be stacked on it again") })
    git(work, "rebase", "-q", "main")
    expect(gate().status).toBe(0)
    // `shared` itself is no check of this change: main has it.
    expect(started(ran()).sort()).toEqual(["a", "b", "plan", "slow-quick"])
  })

  it("a path no rule knows runs everything and is named; a row of a list in vitest.config.ts is known, another edit of it is not", () => {
    const { work, gate, ran, commit } = world({ "vitest.config.ts": 'export const SPAWNING_TESTS = [\n  "tests/a.test.ts",\n]\nexport default {}\n' })
    const listed = (): string[] => gate("--list").out.split("\n").flatMap((line) => /^\w+ +([\w-]+): asked for/.exec(line)?.[1] ?? [])
    expect(listed()).toEqual(["slow-quick", "plan"])
    commit(work, { "vitest.config.ts": "export const SPAWNING_TESTS = [\n]\nexport default { threads: 1 }\n" })
    expect(listed()).toEqual(["slow-quick", "plan", "quick-of-2", "quick-of-3", "quick-of-4", "lean-build", "a", "b", "shared", "queued-1", "queued-2", "queued-3", "queued-4", "compiles-1", "compiles-2", "compiles-3", "asks-lean", "variables", "partial", "judges", "free", "made", "late", "leads", "long", "compiles-for-130", "compiles-for-60", "makes-for-130", "makes-for-60", "front-suite", "front-first", "cli-suite"])
    expect(gate("--list").out).toContain("no rule knows vitest.config.ts: every check runs")
    expect(gate().status).toBe(0)
    expect(started(ran())).toContain("all-shared")
  })

  it("--list runs nothing and gives the reason and the state of each check", () => {
    const { gate, ran } = world()
    expect(gate("--list").out).toMatch(/missing +a: asked for by a\/x\n +the reason of a\n +never run here/)
    expect(ran()).toEqual([])
    gate()
    expect(gate("--list").out).toMatch(/green +a: asked for/)
  })

  it("gives a check no variable but TMPDIR, or the sentinel could not reuse its test files; a partial run that passed is green", () => {
    const { dir, gate } = world({ "variables/x": "1" })
    expect(gate().status).toBe(0)
    const given = JSON.parse(readFileSync(path.join(dir, "variables"), "utf8")) as Record<string, string>
    const mine: Record<string, string | undefined> = { ...process.env, GATE_NOTES: dir, TSL_SLOT_DIR: path.join(dir, "slots") }
    // The last one is of `runCommand`, which started the gate; no key holds it.
    expect(Object.keys(given).filter((name) => given[name] !== mine[name] && !["TMPDIR", "PWD", "OLDPWD", "SHLVL", "_", "TSL_TEST_COMMAND"].includes(name))).toEqual([])
    expect(given["TMPDIR"]).toMatch(/work\/\.tmp$/)
  })

  it("names what it leaves to the sentinel, in --list and after a green gate", () => {
    const { gate } = world({ "packages/tsir/src/x.ts": "1" })
    expect(gate("--list").out).toMatch(/NOT RUN HERE: the tests of [^\n]*packages\/drt/)
    expect(gate().out).toMatch(/GREEN[^\n]*\n[^\n]*NOT RUN HERE/)
  })

  it("says at the end what a check left to the check of main, also when that check is kept, and not after a red gate (T-P6-668)", () => {
    const { dir, gate } = world({ "a/x": "1", "b/x": "1" })
    writeFileSync(path.join(dir, "red-b"), "")
    const red = gate()
    expect(red.status).toBe(1)
    expect(red.out).not.toContain("LEFT TO THE CHECK OF MAIN")
    rmSync(path.join(dir, "red-b"))
    for (const _run of ["after the red one", "all kept"]) expect(gate().out).toMatch(/GREEN[^\n]*\n(?:gate: NOT RUN[^\n]*\n)?gate: LEFT TO THE CHECK OF MAIN, a\.test\.ts\n/)
  })

  it("runs from a folder of the worktree as from its root", () => {
    const { dir, work } = world()
    const there = runCommand("node", ["../scripts/gate.mjs"], { cwd: path.join(work, "a"), env: { ...process.env, GATE_NOTES: dir, TSL_SLOT_DIR: path.join(dir, "slots") } })
    expect(there.stdout).toContain("GREEN: 4 checks")
  })

  it("refuses a worktree with an edit, a branch without a change, and a branch that names no task", () => {
    const { work, gate, ran } = world()
    writeFileSync(path.join(work, "a/x"), "edit")
    expect(gate()).toEqual({ status: 3, out: expect.stringContaining("commit first") })
    git(work, "checkout", "-q", "a/x")
    git(work, "branch", "-m", "no-task")
    expect(gate()).toEqual({ status: 3, out: expect.stringContaining("--task") })
    expect(gate("--list", "--task", "T-P0-01").status).toBe(0)
    git(work, "reset", "-q", "--hard", "main")
    expect(gate("--task", "T-P0-01")).toEqual({ status: 3, out: expect.stringContaining("no change to main") })
    expect(gate("--merge", "--list").status).toBe(2)
    expect(gate("--unknown").status).toBe(2)
    expect(ran()).toEqual([])
  })

  it("a check whose files change while it runs has no result", async () => {
    const { dir, work, gate, start } = world()
    writeFileSync(path.join(dir, "hold-a"), "")
    const child = start()
    const ended = new Promise((resolve) => child.on("exit", resolve))
    const notes = path.join(dir, "ran.txt")
    await until(() => existsSync(notes) && readFileSync(notes, "utf8").includes("start a\n"))
    writeFileSync(path.join(work, "a/x"), "edit")
    rmSync(path.join(dir, "hold-a"))
    expect(await ended).toBe(1)
    git(work, "checkout", "-q", "a/x")
    expect(gate("--list").out).toMatch(/missing +a:/)
    expect(gate("--list").out).toMatch(/green +plan:/)
  })

  it("`--only` of a check whose files change while it runs ends with 3: no result, so no red either (T-P6-558)", async () => {
    const { dir, work, start, said } = world()
    writeFileSync(path.join(dir, "hold-a"), "")
    const child = start("--only", "a", "--asked-by", "HEAD", "--front", "whole")
    const ended = new Promise((resolve) => child.on("exit", resolve))
    await until(() => existsSync(path.join(dir, "ran.txt")) && readFileSync(path.join(dir, "ran.txt"), "utf8").includes("start a\n"))
    writeFileSync(path.join(work, "a/x"), "edit")
    rmSync(path.join(dir, "hold-a"))
    expect(await ended).toBe(3)
    await said("a has no result: the worktree changed while it ran")
  })

  it("a gate that is ended ends its checks, leaves no result, and a second one beside it is refused", async () => {
    const { dir, gate, start, ran } = world()
    writeFileSync(path.join(dir, "slow"), "")
    writeFileSync(path.join(dir, "hold-a"), "")
    const child = start()
    const notes = path.join(dir, "ran.txt")
    await until(() => existsSync(notes) && readFileSync(notes, "utf8").includes("start a\n"))
    expect(gate()).toEqual({ status: 3, out: expect.stringContaining("another gate runs in this worktree: a") })
    const ended = new Promise((resolve) => child.on("exit", resolve))
    child.kill("SIGTERM")
    expect(await ended).toBe(143)
    rmSync(path.join(dir, "hold-a")) // what is still there goes on now
    await new Promise((resolve) => setTimeout(resolve, 1500))
    const lines = ran()
    expect(lines).not.toContain("end a")
    expect(lines).not.toContain("child of a")
    expect(gate("--list").out).toMatch(/missing +a:[^\n]*\n[^\n]*\n +it was interrupted/)
  })

  it("the front suite: whole when `heavy.mjs --parts` says so, else its first part, and the merge does not wait for the stress part", async () => {
    const { dir, work, gate, ran, commit } = world({ "front/x": "1", ...DONE })
    expect(gate().status).toBe(0)
    expect(started(ran())).toContain("whole")
    writeFileSync(path.join(dir, "first-is-enough"), "")
    // A whole run that is still good answers for both parts.
    expect(gate().status).toBe(0)
    expect(ran()).toEqual([])
    commit(work, { "front/x": "2" })
    writeFileSync(path.join(dir, "hold-stress"), "")
    const parts = gate()
    expect(parts.status).toBe(0)
    expect(parts.out).toContain("--wait")
    await until(() => readFileSync(path.join(dir, "ran.txt"), "utf8").includes("start stress\n"))
    expect(started(ran())).toContain("first")
    const merged = gate("--merge")
    expect(merged.out).toContain("MERGED T-P0-01")
    rmSync(path.join(dir, "hold-stress"))
    expect(gate("--wait")).toEqual({ status: 0, out: expect.stringContaining("green front-stress") })
  })

  it("a gate that is ended takes the stress part with it that it started; one that ends leaves it running", async () => {
    const { dir, gate, start, ran, commit, work } = world({ "front/x": "1", "a/x": "1" })
    for (const file of ["first-is-enough", "hold-stress", "slow", "hold-a"]) writeFileSync(path.join(dir, file), "")
    const child = start()
    const notes = path.join(dir, "ran.txt")
    const has = (line: string) => existsSync(notes) && readFileSync(notes, "utf8").split("\n").includes(line)
    await until(() => has("start stress") && has("start a"))
    const ended = new Promise((resolve) => child.on("exit", resolve))
    child.kill("SIGTERM")
    expect(await ended).toBe(143)
    await until(() => /missing +front-stress [^\n]*\n[^\n]*\n +it was interrupted/.test(gate("--list").out))
    for (const file of ["hold-stress", "slow", "hold-a"]) rmSync(path.join(dir, file))
    await new Promise((resolve) => setTimeout(resolve, 1500))
    expect(ran()).not.toContain("end stress")
    writeFileSync(path.join(dir, "hold-stress"), "")
    commit(work, { "front/x": "2" })
    expect(gate().status).toBe(0)
    expect(gate("--list").out).toMatch(/running +front-stress/)
    rmSync(path.join(dir, "hold-stress"))
    expect(gate("--wait").status).toBe(0)
  })

  it("a red stress part refuses the merge when it is known, and --wait says that main is red; --whole-front asks nobody", () => {
    const { dir, gate, ran } = world({ "front/x": "1", ...DONE })
    writeFileSync(path.join(dir, "first-is-enough"), "")
    writeFileSync(path.join(dir, "red-stress"), "")
    expect(gate().status).toBe(0)
    expect(gate("--wait")).toEqual({ status: 1, out: expect.stringContaining("RED, and so is main") })
    expect(gate("--merge")).toEqual({ status: 3, out: expect.stringContaining("red front-stress") })
    ran()
    expect(gate("--whole-front").status).toBe(0)
    expect(started(ran())).toEqual(["whole"])
    expect(gate("--merge").out).toContain("MERGED")
  })

  it("`--suite` adds a whole suite, also for a later gate of the task that does not name it; --list says who asked (T-P6-789)", () => {
    const { gate, ran, commit, work } = world({ "a/x": "1" })
    expect(gate("--list", "--suite", "cli").out).toMatch(/missing +cli-suite: asked for by --suite\n/)
    expect(gate("--list").out, "a list keeps nothing").not.toContain("cli-suite")
    expect(gate().status).toBe(0)
    expect(started(ran())).not.toContain("cli-suite")
    expect(gate("--suite", "cli")).toEqual({ status: 0, out: expect.stringContaining("asked for with --suite, now or by an earlier gate of the task here: cli\n") })
    expect(started(ran()), "the others are kept").toEqual(["cli-suite"])
    commit(work, { "a/x": "2" })
    expect(gate("--suite", "front").status).toBe(0)
    expect(started(ran())).toEqual(expect.arrayContaining(["a", "cli-suite", "whole"]))
    expect(gate("--task", "T-P0-02", "--list").out, "another task in this worktree").not.toContain("cli-suite")
    expect(gate("--task", "T-P0-02", "--task", "T-P0-03", "--suite", "cli").status).toBe(0)
    expect(gate("--task", "T-P0-03", "--list").out, "each task of a slice").toContain("cli-suite")
    expect(gate("--list").out, "the first task, after others were asked for").toMatch(/cli-suite: asked for by --suite\n/)
  })

  it("`--suite front` is the whole suite, also when the merge could go without its stress part (T-P6-789)", () => {
    const { dir, gate, ran } = world({ "front/x": "1" })
    writeFileSync(path.join(dir, "first-is-enough"), "")
    expect(gate("--suite", "front").status).toBe(0)
    expect(started(ran())).toEqual(expect.arrayContaining(["whole"]))
    expect(gate("--list").out).not.toContain("front-stress")
  })

  it("`--suite` with a name that is no suite runs nothing (T-P6-789)", () => {
    const { gate, ran } = world({ "a/x": "1" })
    expect(gate("--suite", "cli", "--suite", "a")).toEqual({ status: 2, out: expect.stringContaining("--suite takes front, translate, cli, drt, not a;") })
    expect(ran()).toEqual([])
  })
})
