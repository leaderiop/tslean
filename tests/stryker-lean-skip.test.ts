import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { LEAN_PROBE_ENV, REPO, lean, leanBuild } from "../packages/translate/test/support/lean-probe.ts"
import { configDefaults } from "vitest/config"
import { LEAN_PROBE, LEAN_PROBE_ONLY_TESTS, configOf, isLeanProbeOnly, mutationRunOf } from "../stryker.config.vitest.mjs"
import { SPAWNING_TESTS } from "../vitest.config.ts"

/**
 * T-P2-68: the Stryker run of @ts-lean/translate keeps the spawning test files whose only process start is the Lean
 * probe, with TSL_LEAN_PROBE=skip. Unset, the probe runs Lean; set, the test that would run it is reported skipped (never
 * passed); and the kept set is derived from the imports, so a file that also starts something else stays out.
 */

/** Run with and without the switch (the child run below sets it); a Lean failure each, so a pass proves Lean ran. */
describe("lean probe targets", () => {
  it("lean(): a fixture known to fail Lean fails", { timeout: 400_000 }, async () => {
    const out = await lean("example : (1 : Nat) = 2 := rfl\n", { name: "StrykerLeanSkipProbe" })
    expect(out.status).not.toBe(0)
    expect(out.output).toContain("error")
  })

  it("leanBuild(): a target that does not exist fails", { timeout: 400_000 }, () => {
    const out = leanBuild(REPO, ["StrykerLeanSkipNoSuchTarget"])
    expect(out.status).not.toBe(0)
  })
})

interface JsonAssertion {
  readonly fullName: string
  readonly status: string
}

describe("TSL_LEAN_PROBE switch", () => {
  it("set to skip, the same probe tests are reported skipped, not passed (a child vitest run)", { timeout: 400_000 }, () => {
    const dir = mkdtempSync(path.join(tmpdir(), "stryker-lean-skip-"))
    try {
      const report = path.join(dir, "report.json")
      const run = spawnSync(
        process.execPath,
        [path.join(REPO, "node_modules/vitest/vitest.mjs"), "run", "tests/stryker-lean-skip.test.ts", "-t", "lean probe targets", "--reporter=json", `--outputFile=${report}`],
        { cwd: REPO, encoding: "utf8", env: { ...process.env, [LEAN_PROBE_ENV]: "skip" }, timeout: 380_000 },
      )
      expect(run.status, `${run.stdout}\n${run.stderr}`).toBe(0)
      const json = JSON.parse(readFileSync(report, "utf8")) as { testResults: Array<{ assertionResults: JsonAssertion[] }> }
      const targets = json.testResults.flatMap((file) => file.assertionResults).filter((test) => test.fullName.startsWith("lean probe targets"))
      expect(targets.map((test) => test.fullName).sort()).toEqual([
        "lean probe targets lean(): a fixture known to fail Lean fails",
        "lean probe targets leanBuild(): a target that does not exist fails",
      ])
      expect(targets.map((test) => test.status)).toEqual(["skipped", "skipped"])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("an empty value is unset: the probe runs Lean", { timeout: 400_000 }, () => {
    const saved = process.env[LEAN_PROBE_ENV]
    process.env[LEAN_PROBE_ENV] = ""
    try {
      expect(leanBuild(REPO, ["StrykerLeanSkipNoSuchTarget"]).status).not.toBe(0)
    } finally {
      if (saved === undefined) delete process.env[LEAN_PROBE_ENV]
      else process.env[LEAN_PROBE_ENV] = saved
    }
  })

  it("any other value is an error, before Lean starts", () => {
    const saved = process.env[LEAN_PROBE_ENV]
    process.env[LEAN_PROBE_ENV] = "skp"
    try {
      expect(() => leanBuild(REPO, ["StrykerLeanSkipNoSuchTarget"])).toThrow(`${LEAN_PROBE_ENV} must be "skip" or unset, got "skp"`)
    } finally {
      if (saved === undefined) delete process.env[LEAN_PROBE_ENV]
      else process.env[LEAN_PROBE_ENV] = saved
    }
  })

  describe("outside a running test", () => {
    // In a hook there is no test to skip, so a wrong value cannot hide behind a skip either.
    const outcomes = new Map<string, unknown>()
    beforeAll(() => {
      const saved = process.env[LEAN_PROBE_ENV]
      for (const value of ["skip", "skp"]) {
        process.env[LEAN_PROBE_ENV] = value
        try {
          outcomes.set(value, leanBuild(REPO, ["StrykerLeanSkipNoSuchTarget"]))
        } catch (error) {
          outcomes.set(value, error)
        }
      }
      if (saved === undefined) delete process.env[LEAN_PROBE_ENV]
      else process.env[LEAN_PROBE_ENV] = saved
    }, 400_000)

    it("set to skip, a probe in a hook is an error (there is no test to report skipped), and starts no Lean", () => {
      expect(outcomes.get("skip")).toBeInstanceOf(Error)
      expect((outcomes.get("skip") as Error).message).toBe(`${LEAN_PROBE_ENV}=skip: lake build StrykerLeanSkipNoSuchTarget called outside a running test`)
    })

    it("any other value is an error there too", () => {
      expect(outcomes.get("skp")).toBeInstanceOf(Error)
      expect((outcomes.get("skp") as Error).message).toBe(`${LEAN_PROBE_ENV} must be "skip" or unset, got "skp"`)
    })
  })
})

describe("the derived set of Lean-probe-only test files", () => {
  // Synthetic test files in a temporary directory; they reach the repository through relative paths.
  let dir = ""
  const file = (name: string, text: string): string => {
    writeFileSync(path.join(dir, name), text)
    return path.join(dir, name)
  }
  const fromDir = (repoPath: string): string => path.relative(dir, path.join(REPO, repoPath))
  let PROBE = ""
  let CLI_LEAN = ""
  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), "stryker-lean-skip-"))
    PROBE = fromDir(LEAN_PROBE)
    CLI_LEAN = fromDir("packages/cli/src/lean/index.ts")
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it("keeps a file that imports only the probe, directly or through a helper", () => {
    expect(isLeanProbeOnly(file("direct.test.ts", `import { lean } from "${PROBE}"\n`))).toBe(true)
    file("helper.ts", `export { lean } from "${PROBE}"\n`)
    expect(isLeanProbeOnly(file("indirect.test.ts", `import { lean } from "./helper.ts"\n`))).toBe(true)
    file("pure-helper.ts", `export const x = 1\n`)
    expect(isLeanProbeOnly(file("then-pure.test.ts", `import { lean } from "${PROBE}"\nimport { x } from "./pure-helper.ts"\n`))).toBe(true)
  })

  it("terminates on an import cycle", () => {
    file("cycle-a.ts", `import { b } from "./cycle-b.ts"\nexport const a = 1\n`)
    file("cycle-b.ts", `import { a } from "./cycle-a.ts"\nexport const b = 2\n`)
    expect(isLeanProbeOnly(file("cycle.test.ts", `import { a } from "./cycle-a.ts"\nimport { lean } from "${PROBE}"\n`))).toBe(true)
  })

  it("excludes a file that also starts a process itself, through a relative import, or through a workspace package", () => {
    expect(isLeanProbeOnly(file("own.test.ts", `import { lean } from "${PROBE}"\nimport { spawnSync } from "node:child_process"\n`))).toBe(false)
    expect(isLeanProbeOnly(file("relative.test.ts", `import { lean } from "${PROBE}"\nimport { processToolchain } from "${CLI_LEAN}"\n`))).toBe(false)
    expect(isLeanProbeOnly(file("workspace.test.ts", `import { lean } from "${PROBE}"\nimport { runDrt } from "@ts-lean/drt"\n`))).toBe(false)
  })

  it("a type-only import starts nothing; a file that never reaches the probe is not kept", () => {
    expect(isLeanProbeOnly(file("typed.test.ts", `import type { LeanRun } from "${CLI_LEAN}"\nimport { lean } from "${PROBE}"\n`))).toBe(true)
    expect(isLeanProbeOnly(file("pure.test.ts", `import { describe } from "vitest"\n`))).toBe(false)
  })

  it("on the repository: a probe-only translate file is kept, one that also spawns is not, and every kept file is a spawning one", () => {
    expect(LEAN_PROBE_ONLY_TESTS).toContain("packages/translate/test/recursive.test.ts")
    expect(LEAN_PROBE_ONLY_TESTS).not.toContain("packages/translate/test/oracle.test.ts")
    expect(LEAN_PROBE_ONLY_TESTS).not.toContain("packages/translate/test/lean-reserved-names.test.ts")
    for (const kept of LEAN_PROBE_ONLY_TESTS) expect(SPAWNING_TESTS).toContain(kept)
    expect(LEAN_PROBE_ONLY_TESTS.filter((kept) => kept.startsWith("packages/translate/")).length).toBeGreaterThan(50)
  })

  it("only the translate run changes: it keeps those files, sets the switch and isolates files; the other packages' runs are as before", () => {
    const translate = mutationRunOf("translate")
    expect(translate.env).toEqual({ [LEAN_PROBE_ENV]: "skip" })
    expect(translate.isolate, "one worker per file: a shared worker holds a copy of the growing coverage map per file").toBe(true)
    expect(translate.exclude).toContain("packages/translate/test/oracle.test.ts")
    expect(translate.exclude).not.toContain("packages/translate/test/recursive.test.ts")
    expect(translate.exclude).toEqual(SPAWNING_TESTS.filter((spawning) => !(spawning.startsWith("packages/translate/") && LEAN_PROBE_ONLY_TESTS.includes(spawning))))
    for (const other of ["tsir", "front"]) expect(mutationRunOf(other)).toEqual({ exclude: SPAWNING_TESTS, env: {}, isolate: false })
  })

  it("the vitest config of a run applies it: translate keeps the probe files with the switch, front is as before", () => {
    const translate = configOf("translate").test
    expect(translate?.exclude).toEqual([...configDefaults.exclude, ...mutationRunOf("translate").exclude])
    expect(translate?.exclude).not.toContain("packages/translate/test/recursive.test.ts")
    expect(translate?.env).toEqual({ [LEAN_PROBE_ENV]: "skip" })
    expect(translate?.isolate).toBe(true)
    const front = configOf("front").test
    expect(front?.exclude).toEqual([...configDefaults.exclude, ...SPAWNING_TESTS])
    expect(front?.env).toEqual({})
    expect(front?.isolate).toBe(false)
  })
})
