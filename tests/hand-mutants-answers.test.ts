import { spawnSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { a, answers, FILES, HELD, isAlive, later, type Mutant, repository, run, RUNNER, SOURCE, source, until, useRepositories } from "./support/hand-mutants-repository.ts"

/** scripts/hand-mutants.mjs (T-P6-392): what it says and does beside the answer for one mutant. */
useRepositories()

describe.concurrent("hand-mutants: the answers", { timeout: 120_000 }, () => {
  it.each(["threads", "forks", "vmThreads", "vmForks"])("a worker of the pool %s that dies is an error, also beside green tests", async (pool) => {
    const root = repository()
    writeFileSync(path.join(root, "vitest.config.ts"), FILES["vitest.config.ts"].replace("threads", pool))
    await answers(root, [[{ ...later("gone", "(process as any).reallyExit(4)"), tests: ["test/a.test.ts", "test/data.test.ts"] }, "ERROR", "a worker of the tests died: "]])
  })

  it("a new snapshot is not written", async () => {
    await answers(repository(), [[a("snapshot", 'nobodyAsks = "a"', 'nobodyAsks = "b"', "test/snapshot.test.ts"), "KILLED", "Snapshot"]])
  })

  it("gives a mutant ten times the processor time of the run without one, child processes counted", async () => {
    const root = repository()
    const output = await answers(root, [[{ id: "comment", file: "src/one.ts", old: "1", new: "1 // one", tests: ["test/child.test.ts"] }, "SURVIVED", "1 test passed"]])
    const [, used, bound] = /, (\d+) s of processor time; a mutant gets (\d+) s/.exec(output) ?? []
    expect(Number(used)).toBeGreaterThanOrEqual(2)
    expect(Number(bound)).toBeGreaterThanOrEqual(20)
    expect(Math.abs(Number(bound) - 10 * Number(used))).toBeLessThanOrEqual(5)
  })

  it("ends what the tests left running", async () => {
    const root = repository()
    await answers(root, [[later("leaves a process", 'const child = spawn("sleep", ["600"], { stdio: "ignore" }); child.unref(); writeFileSync("child.scratch", String(child.pid))'), "SURVIVED", "3 tests passed"]])
    const child = Number(readFileSync(path.join(root, "child.scratch"), "utf8"))
    expect(child).toBeGreaterThan(1)
    await until("the process is gone", () => !isAlive(child))
  })

  it("stops at once when a mutant left an ignored file that fails the tests", async () => {
    const root = repository()
    const { code, output } = await run(root, [
      { id: "before", file: "src/data.json", old: "1", new: "2", tests: ["test/data.test.ts"] },
      { ...HELD, id: "leaves", tests: ["test/leaves.test.ts"] },
      { ...a("harmless", 'nobodyAsks = "a"', 'nobodyAsks = "b"'), tests: ["test/leaves.test.ts"] },
    ])
    expect(output).toContain("the tests are not green any more without a mutant: test/leaves.test.ts > finds nothing: ")
    expect(output).toContain("The run of leaves changed files git ignores: left.scratch. These kills do not count, their tests were not green again after them: before, leaves\n")
    expect(output).not.toContain("harmless")
    expect(code).toBe(2)
    expect(source(root)).toBe(SOURCE)
  })

  it("names the kills that do not count when the tests are red at the end", async () => {
    const root = repository()
    // A place that neither of the two looks at the files sees.
    writeFileSync(path.join(root, "src/place.json"), '{ "left": ".git/left" }\n')
    const { code, output } = await run(root, [
      { id: "survivor", file: "src/place.json", old: "{ ", new: "{", tests: ["test/leaves.test.ts"] },
      { ...HELD, id: "leaves", tests: ["test/leaves.test.ts"] },
      { ...a("harmless", 'nobodyAsks = "a"', 'nobodyAsks = "b"'), tests: ["test/leaves.test.ts"] },
      { id: "other tests", file: "src/data.json", old: "1", new: "2", tests: ["test/data.test.ts"] },
    ])
    expect(output).toMatch(/^KILLED {2}harmless /m)
    expect(output).toContain("the tests are not green any more without a mutant: test/leaves.test.ts > finds nothing: ")
    expect(output).toContain("These kills do not count, their tests were not green again after them: leaves, harmless\n")
    expect(code).toBe(2)
  })

  it("reports ignored files the tests left, when the tests stay green", async () => {
    const root = repository()
    const output = await answers(root, [[later("writes", 'writeFileSync("more.scratch", ""); throw new Error("x")'), "KILLED", "x"]])
    expect(output).toContain("hand-mutants: the tests created or changed files git ignores: more.scratch\n")
  })

  it("exits 1 for a survivor and 0 when every mutant is killed; `name` chooses the tests", async () => {
    const root = repository()
    const killed: Mutant = { id: "x", file: "src/a.ts", old: "a < b", new: "a > b" }
    const both = await run(root, [killed, { ...killed, id: "y", name: "ends" }])
    expect(both.output).toMatch(/^KILLED {2}x .*\nSURVIVED {2}y .* 1 test passed\n/m)
    expect(both.code).toBe(1)
    expect((await run(root, [killed])).code).toBe(0)
  })

  it("does not start with tests that are red, that do not exist or of which none runs", async () => {
    const root = repository()
    const mutant: Mutant = { file: "src/a.ts", old: "a < b", new: "a > b" }
    for (const [more, why] of [
      [{ tests: ["test/red.test.ts"] }, "the tests are not green without a mutant: test/red.test.ts > is red: always"],
      [{ name: "no such test" }, "the tests are not green without a mutant: no test ran"],
      [{ tests: ["test/a.test.ts", "test/none.test.ts"] }, "not a test file of vitest: test/none.test.ts"],
    ] as const) {
      const { code, output } = await run(root, [{ ...mutant, ...more }])
      expect(output).toContain(why)
      expect(output).not.toContain("KILLED")
      expect(code).toBe(2)
    }
    expect(source(root)).toBe(SOURCE)
  })

  it("says with --help what the list holds", () => {
    const { status, stdout } = spawnSync(process.execPath, [RUNNER, "--help"], { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" })
    expect(status).toBe(0)
    for (const text of ['"mutants": [', '"old": "a < b"', "SURVIVED: ", "Two limits: ", "Exit 0: "]) expect(stdout).toContain(text)
    expect(stdout).not.toContain("import ")
  })

  it("refuses a list it does not understand", async () => {
    const root = repository()
    for (const [mutants, why] of [
      [[], "the list has no mutants"],
      [[{ file: "src/a.ts", old: "a < b", replacement: "a > b" }], 'unknown field "replacement"'],
      [[{ file: "src/a.ts", old: "", new: "a" }], '"old" is empty'],
    ] as ReadonlyArray<readonly [readonly Mutant[], string]>) {
      const { code, output } = await run(root, mutants)
      expect(output).toContain(why)
      expect(code).toBe(2)
    }
  })

  it("does not call the tree unchanged when a test wrote into it", async () => {
    const root = repository()
    const { code, output } = await run(root, [{ file: "src/a.ts", old: "later = (): void => {}", new: 'later = (): void => { writeFileSync("left.txt", "") }' }])
    expect(output).toContain("the worktree is not what it was at the start, by a test or by somebody else: left.txt")
    expect(code).toBe(2)
  })
})
