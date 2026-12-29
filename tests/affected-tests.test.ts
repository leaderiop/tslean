import { execFileSync } from "node:child_process"
import { existsSync, globSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { answer, readersOf, run } from "../scripts/affected-tests.mjs"
import { REASONS, whyNoTest } from "../scripts/lib/gate-rules.mjs"

/** The tests that the author of a changed script runs (T-P6-551). It asks this repository, as tests/gate-table.test.ts does. */
describe("scripts/affected-tests.mjs", () => {
  /** What T-P6-532 changed when nobody ran the test that copies the runner of a mutant. */
  const CHANGED = ["scripts/hand-mutants.mjs", "scripts/lib/output-baseline.mjs", "scripts/lib/drt-mutant-run.mjs", "scripts/lib/last-words.mjs"]

  it("names the test of each script T-P6-532 changed, also with the files in the change that make vitest name every test", () => {
    const { files, lines } = answer([...CHANGED, "package.json", "vitest.config.ts"])
    expect(files).toEqual(expect.arrayContaining(["tests/drt-mutation-key.test.ts", "tests/last-words.test.ts", "tests/compare-outputs.test.ts", "tests/hand-mutants.test.ts"]))
    expect(files.length).toBeLessThan(30)
    expect(lines).toContain("not answered here (the suites of the packages, PROTOCOL §7, and the gate): package.json vitest.config.ts")
  })

  it("a test that reaches a script only through another one is told apart, counted, and run with `--all` alone", () => {
    const file = "scripts/lib/drt-mutant-run.mjs"
    const { near, far } = readersOf(file)
    expect(near).toContain("tests/drt-mutation-key.test.ts")
    expect(far).toContain("tests/drt-mutation-fresh.test.ts")
    expect(near.filter((test: string) => far.includes(test))).toEqual([])
    expect(answer([file]).files).not.toContain("tests/drt-mutation-fresh.test.ts")
    expect(answer([file]).lines.at(-1)).toMatch(new RegExp(`; ${far.length} more through another script are left to the gate`))
    expect(answer([file], true).files).toContain("tests/drt-mutation-fresh.test.ts")
  })

  it("a script that no test names, but some reach, has these run: green means that something looked at it", () => {
    // The names in two halves, or this file would be one that names them.
    const { files, lines } = answer([`scripts/maintenance-${"dash"}board.mjs`])
    expect(files).toContain("tests/pipe-12-lean-scripts.test.ts")
    expect(lines[1]).toMatch(/^ {2}\d+ reach it through another script, and none names it, so these are run: /)
    // One of the four files that read the whole folder names this script as well.
    expect(readersOf(`scripts/lib/lean-${"ru"}n.mjs`).near).toEqual(["tests/pipe-11-lean-run.test.ts"])
  })

  it("a script that no test names is said to have none, and a changed test is run", () => {
    // In two halves, or this file would name it.
    const { files, lines } = answer([`scripts/${"nob"}ody.mjs`, "tests/last-words.test.ts", "tests/gone.test.ts"])
    expect(lines[1]).toMatch(/^ {2}NO TEST NAMES IT/)
    expect(files).toContain("tests/last-words.test.ts")
    expect(lines).toContain("left out, gone or not run by this profile (D-21): tests/gone.test.ts")
  })

  it("each script has a test that names or reaches it, or a reason why it needs none, and no reason is left over (T-P6-566)", { timeout: 120_000 }, () => {
    const scripts = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "scripts"], { encoding: "utf8" }).split("\0").filter((file) => file !== "" && existsSync(file))
    // `readersOf` takes a fifth of a second, so it is asked only for those whose name stands in the code of no test.
    const texts = globSync(["tests/**/*.test.ts", "packages/*/test/**/*.test.ts"]).map((file) => readFileSync(file, "utf8").replace(/^\s*(?:\/\/|\/?\*).*$/gm, ""))
    const unnamed = scripts.filter((file) => !texts.some((text) => text.includes(path.basename(file)))).filter((file) => {
      const { near, far } = readersOf(file)
      return near.length + far.length === 0
    })
    expect(unnamed.filter((file) => whyNoTest(file) === null)).toEqual([])
    expect(new Set(unnamed.map(whyNoTest)).size).toBe(REASONS)
    expect(answer([`scripts/grids/${"nu"}m.mjs`]).lines[1]).toMatch(/^ {2}no test names it, and none has to: a wrong or lost line/)
  })

  it("a changed test or script has the list of the tests that can start a process looked at (T-P6-558)", () => {
    const list = `tests/vitest-${"pro"}jects.test.ts`
    expect(answer(["packages/cli/test/drt.test.ts"]).files).toEqual(["packages/cli/test/drt.test.ts", list])
    expect(answer(["scripts/lib/last-words.mjs"]).files).toContain(list)
  })

  it("a run gives the exit code of the tests, and one with nothing to run is not green (T-P6-558)", () => {
    const asked: string[][] = []
    const start = (code: number) => (args: string[]): number => (asked.push(args), code)
    expect(run([], start(0))).toBe(4)
    expect(asked).toEqual([])
    expect([run(["tests/last-words.test.ts"], start(0)), run(["tests/last-words.test.ts"], start(1))]).toEqual([0, 1])
    expect(asked[0]!.slice(0, 3)).toEqual(["scripts/run-check.mjs", "--tests-only", "tests/last-words.test.ts"])
  })

  it("a change of the plan or of a package's source asks for nothing here", () => {
    expect(answer([".plan/TRACKER.md", "packages/cli/src/main.ts"])).toMatchObject({ files: [], lines: ["not answered here (the suites of the packages, PROTOCOL §7, and the gate): packages/cli/src/main.ts", expect.stringMatching(/^affected-tests: 0 /)] })
  })
})
