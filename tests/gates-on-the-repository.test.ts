import { execFileSync, spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { settingsOf, testFiles, worktree } from "../scripts/lib/test-record.mjs"
import { wronglyLeftOut } from "./support/settings-left-out.ts"

/** The gates and the scripts that ask git which files the repository has, run on it. Such a result depends on every file and on the index, so it can never
 * be reused; these rows stand alone so that the tests of the gates themselves can (T-P6-404). */
const REPO = path.resolve(import.meta.dirname, "..")

describe("the repository passes", () => {
  it.each(["check-lean-seam", "check-extract-callers", "check-translate-imports"])("%s", (gate) => {
    expect(execFileSync(process.execPath, [`scripts/${gate}.mjs`], { cwd: REPO, encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" })).toContain(`${gate}: ok (`)
  })
})

describe("the edits for a proof (scripts/test-record.mjs)", () => {
  it("are one changed line each, in files of every kind, and the same ones each time", () => {
    const make = () => spawnSync(process.execPath, ["scripts/test-record.mjs", "edits", "40"], { cwd: REPO, encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL", env: { ...process.env, GITHUB_ACTIONS: "", TSL_CHECK_PROFILE: "ci" } }).stdout
    const edits = JSON.parse(make()) as ReadonlyArray<{ readonly file: string; readonly from: string; readonly to: string }>
    expect(JSON.parse(make())).toEqual(edits)
    expect(new Set(edits.map(({ file }) => file)).size).toBe(40)
    expect(edits.filter(({ file }) => /^(?:lean|proof)\//.test(file))).toHaveLength(8)
    expect(edits.filter(({ file }) => /\/fixtures\//.test(`/${file}`)).length).toBeGreaterThanOrEqual(10)
    for (const { file, from, to } of edits) {
      expect(to, file).not.toBe(from)
      expect(`${from}${to}`, file).not.toContain("\n")
      expect(readFileSync(path.join(REPO, file), "utf8").split(from), file).toHaveLength(2)
    }
  })
})

describe("the test files", () => {
  it("are those of vitest.config.ts, each with the settings of its project", async () => {
    const files = await testFiles(REPO)
    expect(files.size).toBeGreaterThan(700)
    expect(files.get("tests/test-record.test.ts")).toMatchObject({ isolate: false, pool: "forks", testTimeout: 120_000, hookTimeout: 120_000 })
    expect(files.get("tests/test-record.test.ts")).not.toHaveProperty("tags")
    expect(files.get("features/authorization.steps.test.ts")).toHaveProperty("tags")
    expect([...files.keys()].filter((file) => file.includes("node_modules"))).toEqual([])
  })
  // It stands here since a declared file (scripts/lib/declared-inputs.mjs) sees only its own line of the settings.
  it("of our own settings only names of other test files are left out, and those say nothing but which project a file is in", async () => {
    const { dropped, wrong } = await wronglyLeftOut(settingsOf(worktree(REPO)).map(([, text]: [string, string | null]) => text ?? ""), path.join(REPO, "vitest.config.ts"))
    expect(dropped).toBeGreaterThan(100)
    expect(wrong).toEqual([])
  })
})

/** The line names the directory `.plan` or `.tasks` in code. A property is not the directory: `x.plan`, `f().plan`, `x!.plan`, `x?.plan`. */
const namesPlan = (line: string): boolean => /(?<![\w$)\]}.?]|[\w$)\]}]!)\.(?:plan|tasks)(?![\w(])/.test(line) && !/^\s*(?:\*|\/\/|\/\*)/.test(line)

describe("the key of a package suite (scripts/lib/suite-record.mjs)", () => {
  it("a property called plan is not the directory .plan", () => {
    for (const line of ["expect(short!.plan).toEqual(1)", "x.plan", "f().plan", "xs[0]!.tasks", "x?.plan", "// see .plan/", "x.plan()"]) expect(namesPlan(line), line).toBe(false)
    for (const line of ['readFileSync(".plan/a.md")', '"../../.tasks/a"', '"!.plan/**"', "`${root}/.plan`", ".plan/x", "path.join(root, '.tasks')", 'ok ? ".plan" : ""']) expect(namesPlan(line), line).toBe(true)
  })
  it("no source, test or fixture of a package names .plan/ or .tasks/ outside a comment: the key leaves both out", () => {
    const files = spawnSync("git", ["ls-files", "-z", "packages"], { cwd: REPO, encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" }).stdout.split("\0").filter((file) => /\.(?:[cm]?[jt]s|json|toml|sh)$/.test(file))
    expect(files.length).toBeGreaterThan(100)
    const naming = files.flatMap((file) =>
      readFileSync(path.join(REPO, file), "utf8").split("\n").flatMap((line, index) => (namesPlan(line) ? [`${file}:${index + 1}: ${line.trim()}`] : [])))
    expect(naming).toEqual([])
  })
})
