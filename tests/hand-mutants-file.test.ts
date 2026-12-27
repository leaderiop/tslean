import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { describe, expect, it } from "vitest"
import { a, answers, guardOf, HELD, held, isAlive, MUTATED, records, repository, run, SOURCE, source, start, until, useRepositories } from "./support/hand-mutants-repository.ts"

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
