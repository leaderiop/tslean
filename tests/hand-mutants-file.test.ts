import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs"
import { hostname, tmpdir } from "node:os"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { describe, expect, it } from "vitest"
import { processStart } from "../scripts/lib/check-slots.mjs"
import { a, answers, guardOf, HELD, held, isAlive, MUTATED, queueOf, records, repository, run, SOURCE, source, start, startOn, until, useRepositories } from "./support/hand-mutants-repository.ts"

/** scripts/hand-mutants.mjs (T-P6-392): the file comes back on every end. */
useRepositories()

describe.concurrent("hand-mutants: the file comes back", { timeout: 120_000 }, () => {
  it.each([
    ["the runner", 1],
    ["its whole process group", -1],
  ] as const)("after SIGKILL to %s in the middle of a run, and the tests are stopped", async (_, group) => {
    const root = repository()
    const { pid, tests, ended } = await held(root)
    process.kill(group * pid, "SIGKILL")
    await ended
    await until("the file is back", () => source(root) === SOURCE && records(root).length === 0)
    await until("the tests are stopped", () => !isAlive(tests))
  })

  it.each(["SIGTERM", "SIGINT", "SIGHUP"] as const)("after %s, before the runner itself is gone", async (signal) => {
    const root = repository()
    const { pid, tests, ended } = await held(root)
    process.kill(guardOf(pid), "SIGKILL")
    process.kill(pid, signal)
    await ended
    expect(source(root)).toBe(SOURCE)
    expect(records(root)).toEqual([])
    await until("the tests are stopped", () => !isAlive(tests))
  })

  it("at the next run, when the runner and its guard were both killed", async () => {
    const root = repository()
    const { pid, tests, ended } = await held(root)
    process.kill(guardOf(pid), "SIGKILL")
    process.kill(pid, "SIGKILL")
    process.kill(-tests, "SIGKILL")
    await ended
    expect(source(root)).toBe(MUTATED)
    const { code, output } = await run(root, [{ file: "src/a.ts", old: "a < b", new: "a > b" }])
    expect(output).toContain("1 killed")
    expect(code).toBe(0)
    expect(source(root)).toBe(SOURCE)
    expect(records(root)).toEqual([])
  })

  it("also when the process id of the killed runner belongs to another process now", async () => {
    const root = repository()
    const record = path.join(root, ".git/hand-mutants", `${process.pid} at another time`)
    mkdirSync(record, { recursive: true })
    writeFileSync(path.join(record, "original"), SOURCE)
    for (const file of [path.join(record, "mutant"), path.join(root, "src/a.ts")]) writeFileSync(file, MUTATED)
    writeFileSync(path.join(record, "target"), path.join(root, "src/a.ts"))
    await answers(root, [[{ id: "x", file: "src/data.json", old: "1", new: "2", tests: ["test/data.test.ts"] }, "KILLED", "has a size"]])
  })

  it("not while its folder cannot be written: the record keeps the start version until the file is back (T-P6-798)", async () => {
    const root = repository()
    const { pid, tests, ended } = await held(root)
    for (const each of [guardOf(pid), pid, -tests]) process.kill(each, "SIGKILL")
    await ended
    const mutants = [{ file: "src/a.ts", old: "a < b", new: "a > b" }]
    chmodSync(path.join(root, "src"), 0o555)
    try {
      const { code, output } = await run(root, mutants)
      expect(output).toContain("EACCES")
      expect(code).not.toBe(0)
      expect(source(root)).toBe(MUTATED)
      // That run left an empty record of its own beside the one of the killed run.
      const starts = records(root).map((name) => path.join(root, ".git/hand-mutants", name, "original")).filter((file) => existsSync(file))
      expect(starts.map((file) => readFileSync(file, "utf8"))).toEqual([SOURCE])
    } finally {
      chmodSync(path.join(root, "src"), 0o755)
    }
    expect((await run(root, mutants)).code).toBe(0)
    expect(source(root)).toBe(SOURCE)
    expect(records(root)).toEqual([])
  })

  // As in a worktree that is a subvolume of its own: no rename and no hard link goes from one device to the other.
  it.runIf(existsSync("/dev/shm") && statSync("/dev/shm").dev !== statSync(tmpdir()).dev)("also when its record is on another device, and what a killed run left beside it goes (T-P6-797)", async () => {
    const root = repository()
    const away = mkdtempSync("/dev/shm/hand-mutants-")
    try {
      symlinkSync(away, path.join(root, ".git/hand-mutants"))
      await answers(root, [[{ id: "x", file: "src/a.ts", old: "a < b", new: "a > b" }, "KILLED", "compares: expected false to be true"]])
      expect(source(root)).toBe(SOURCE)
      const record = path.join(away, `${process.pid} at another time`)
      const beside = path.join(root, "src/.a.ts.4194305.hand-mutant")
      mkdirSync(record)
      writeFileSync(beside, "half")
      writeFileSync(path.join(record, "beside-4194305"), beside) // no process has this number
      await answers(root, [[{ id: "x", file: "src/a.ts", old: "a < b", new: "a > b" }, "KILLED", "compares: expected false to be true"]])
      expect(existsSync(beside)).toBe(false)
      expect(records(root)).toEqual([])
    } finally {
      rmSync(away, { recursive: true, force: true })
    }
  })

  it("newer than the mutant, whose mode is that of the file", async () => {
    const root = repository()
    const file = path.join(root, "src/a.ts")
    chmodSync(file, 0o755)
    utimesSync(file, 1, 1)
    const { ended } = await held(root)
    const mutant = statSync(file)
    expect(mutant.mode & 0o777).toBe(0o755)
    writeFileSync(path.join(root, "go.scratch"), "")
    await ended
    expect(source(root)).toBe(SOURCE)
    expect(statSync(file).mode & 0o777).toBe(0o755)
    expect(statSync(file).mtimeMs).toBeGreaterThanOrEqual(mutant.mtimeMs)
  })

  it("or never went away when the mutant cannot be written, as on a full disk", async () => {
    const root = repository()
    const text = `1${"x".repeat(12 << 20)}`
    writeFileSync(path.join(root, "src/large.txt"), text)
    // The shell bounds the size of a file: the write fails in the middle.
    const limited = 'trap "" XFSZ; ulimit -f 16384; exec "$@"'
    const { code, output } = await run(root, [{ id: "large", file: "src/large.txt", old: "1", new: "2".repeat(6 << 20) }], undefined, ["bash", "-c", limited, "bash"])
    expect(output).toContain("large was not put in place, src/large.txt is as it was: EFBIG")
    expect(code).toBe(2)
    expect(readFileSync(path.join(root, "src/large.txt"), "utf8") === text).toBe(true)
    expect(records(root)).toEqual([])
  })

  it("refuses a second run in the same worktree, which leaves the first alone", async () => {
    const root = repository()
    const { pid, ended } = await held(root)
    const second = await run(root, [{ file: "src/data.json", old: "1", new: "2", tests: ["test/data.test.ts"] }])
    expect(second.output).toContain(`another run (pid ${pid}) is changing files in this worktree`)
    expect(second.code).toBe(2)
    expect(source(root)).toBe(MUTATED)
    writeFileSync(path.join(root, "go.scratch"), "")
    expect((await ended).code).toBe(0)
    expect(source(root)).toBe(SOURCE)
  })

  it.each(["edited", "deleted"] as const)("but not over a file that somebody %s meanwhile: it says so and keeps both", async (how) => {
    const root = repository()
    const edit = `${MUTATED}// somebody's work\n`
    const { ended } = await held(root)
    if (how === "edited") writeFileSync(path.join(root, "src/a.ts"), edit)
    else rmSync(path.join(root, "src/a.ts"))
    writeFileSync(path.join(root, "go.scratch"), "")
    const { code, output } = await ended
    expect(code).toBe(2)
    expect(output).not.toContain("KILLED")
    const [, kept] = /src\/a\.ts was changed by somebody else during the run and is left as it is; its start version is (.*): put that back/.exec(output) ?? []
    expect(readFileSync(kept as string, "utf8")).toBe(SOURCE)
    expect(existsSync(path.join(root, "src/a.ts")) ? source(root) : null).toBe(how === "edited" ? edit : null)
    // The next run does not go over it either.
    const next = await run(root, [HELD])
    expect(next.output).toContain("was changed by somebody else")
    expect(next.code).toBe(2)
    expect(existsSync(kept as string)).toBe(true)
  })

  it("stops when the file of a later mutant was edited meanwhile", async () => {
    const root = repository()
    const { ended } = await held(root, [{ file: "src/data.json", old: "1", new: "2", tests: ["test/data.test.ts"] }])
    writeFileSync(path.join(root, "src/data.json"), '{ "size": 1, "more": 1 }\n')
    writeFileSync(path.join(root, "go.scratch"), "")
    const { code, output } = await ended
    expect(output).toContain("src/data.json was changed by somebody else during the run")
    expect(output).toMatch(/^KILLED {2}held .*\nhand-mutants: /m)
    expect(code).toBe(2)
    expect(source(root)).toBe(SOURCE)
    expect(readFileSync(path.join(root, "src/data.json"), "utf8")).toBe('{ "size": 1, "more": 1 }\n')
  })

  it("and not over an edit either when the runner is killed: the guard keeps both", async () => {
    const root = repository()
    const edit = `${MUTATED}// somebody's work\n`
    const { pid, tests, ended } = await held(root)
    writeFileSync(path.join(root, "src/a.ts"), edit)
    process.kill(pid, "SIGKILL")
    await ended
    await until("the guard has stopped the tests", () => !isAlive(tests))
    await sleep(500)
    expect(source(root)).toBe(edit)
    const [record] = records(root)
    expect(readFileSync(path.join(root, ".git/hand-mutants", record as string, "original"), "utf8")).toBe(SOURCE)
  })
})

describe.concurrent("hand-mutants: a landing that waits (T-P6-447)", { timeout: 180_000 }, () => {
  /** A run that waits in the queue of `root` since `seconds`; this process is its owner. */
  const waiting = (root: string, train: boolean, { seconds = 61, procStart = processStart(process.pid) } = {}) => {
    const ticket = path.join(queueOf(root), `wait-${process.pid}-${train}-${seconds}`)
    mkdirSync(ticket, { recursive: true })
    writeFileSync(path.join(ticket, "owner.json"), JSON.stringify({ host: hostname(), pid: process.pid, procStart, kind: "suite", train, token: "a", startedAt: Date.now() - seconds * 1000 }))
  }
  const restOf = (output: string) => /GIVES WAY to a landing after \d+ mutants, no result yet.*: node scripts\/hand-mutants\.mjs (\S+)\n$/.exec(output)?.[1]
  const less = a("less", "a < b", "a > b")
  const equal = a("equal", "a < b", "a <= b")
  const size = { id: "size", file: "src/data.json", old: "1", new: "2", tests: ["test/data.test.ts"] }

  it("ends the run after each step, with the worktree as it was, and the parts together say what one run says", async () => {
    const root = repository()
    waiting(root, true)
    const parts = [await run(root, [less, equal, size])]
    for (let rest = restOf(parts[0]!.output); rest !== undefined && parts.length < 9; rest = restOf(parts.at(-1)!.output)) {
      expect(parts.at(-1)!.code).toBe(3)
      expect(source(root)).toBe(SOURCE)
      expect(records(root)).toEqual([])
      parts.push(await startOn(root, rest).ended)
    }
    // Two runs without a mutant, each made once, and three mutants.
    expect(parts.map(({ output }) => output.split("\n").filter((line) => line.startsWith("GREEN")).length)).toEqual([1, 1, 0, 0, 0])
    const { code, output } = parts.at(-1)!
    expect(output.split("\n").filter((line) => /^(?:KILLED|SURVIVED) /.test(line)).map((line) => line.split("  ").slice(0, 2))).toEqual([["KILLED", "less"], ["SURVIVED", "equal"], ["KILLED", "size"]])
    expect(output).toContain("3 mutants, 2 killed, 1 survived, 0 errors")
    expect(code).toBe(1)
  })

  it("not for a run that no landing waits for, nor for one that only measures the processor, nor for one whose process is gone", async () => {
    const root = repository()
    waiting(root, false)
    waiting(root, true, { procStart: "another time" })
    // From later on, so that it is young to the end of a slow run too.
    waiting(root, true, { seconds: -600 })
    await answers(root, [[less, "KILLED", "compares"], [equal, "SURVIVED", "3 tests passed"]])
  })

  it("nothing of an earlier part counts when a file has changed since", async () => {
    const root = repository()
    waiting(root, true)
    const first = await run(root, [less])
    writeFileSync(path.join(root, "src/one.ts"), "export const size = 1 // edited\n")
    rmSync(queueOf(root), { recursive: true })
    const { code, output } = await startOn(root, restOf(first.output)!).ended
    expect(output).toContain("the worktree is not that of the earlier part")
    expect(output).toMatch(/^GREEN /m)
    expect(output).toContain("1 mutants, 1 killed")
    expect(code).toBe(0)
  })

  it("a kill of an earlier part whose tests are red afterwards does not count", async () => {
    const root = repository()
    const left = path.join(tmpdir(), `${path.basename(root)}-left`)
    writeFileSync(path.join(root, "src/place.json"), JSON.stringify({ left }))
    waiting(root, true)
    const leaves = { ...less, id: "leaves", tests: ["test/leaves.test.ts"] }
    try {
      let part = await run(root, [leaves, size])
      for (let count = 0; part.code === 3 && count < 9; count++) part = await startOn(root, restOf(part.output)!).ended
      expect(part.output).toContain("These kills do not count, their tests were not green again after them: leaves")
      expect(part.code).toBe(2)
    } finally {
      rmSync(left, { force: true })
    }
  })

  it("a part whose tests changed a file is an error, and leaves nothing to go on from", async () => {
    const root = repository()
    writeFileSync(path.join(root, "src/place.json"), '{ "left": "left.txt" }\n')
    waiting(root, true)
    const first = await run(root, [{ ...less, id: "leaves", tests: ["test/leaves.test.ts"] }, size])
    expect(first.code).toBe(3)
    // The run without a mutant for the second one, and then the first mutant.
    const second = await startOn(root, restOf(first.output)!).ended
    expect(second.code).toBe(3)
    const { code, output } = await startOn(root, restOf(second.output)!).ended
    expect(output).toContain("the worktree is not what it was at the start, by a test or by somebody else: left.txt")
    expect(code).toBe(2)
  })
})
