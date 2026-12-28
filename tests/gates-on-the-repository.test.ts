import { execFileSync, spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { testFiles } from "../scripts/lib/test-record.mjs"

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
    expect(files.get("tests/test-record.test.ts")).toMatchObject({ isolate: false, pool: "threads", testTimeout: 30_000, hookTimeout: 30_000 })
    expect(files.get("tests/test-record.test.ts")).not.toHaveProperty("tags")
    expect(files.get("features/authorization.steps.test.ts")).toHaveProperty("tags")
    expect([...files.keys()].filter((file) => file.includes("node_modules"))).toEqual([])
  })
})
